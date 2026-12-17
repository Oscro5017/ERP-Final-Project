from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import DEFAULT_TABLE_CAPACITY, Batch, CropCycle, CropType, CycleStatus, Product, Table, utc_now
from ..query_helpers import one_at_a_time
from ..schemas import (
    BatchResponse, CropTypeProductMappingUpdate, CropTypeResponse, CropTypeUpdate, TableBoardResponse, TableCycleResponse,
    TableCreate, TableResponse, TableUpdate,
)
from ..security import get_current_user
from ..services.crop_cycle_stock import sync_crop_cycle_harvest_stock
from ..services.activities import today_bangkok
from ..services.crop_production import refresh_expected
from ..services.table_space import table_spaces
from ..services.task_generator import sync_crop_cycle_tasks
from ..services.sales_orders import replan_open_orders

router = APIRouter(tags=["reference"])


@router.get("/tables", response_model=list[TableResponse])
def list_tables(include_retired: bool = False, db: Session = Depends(get_db), _=Depends(get_current_user)):
    query = select(Table).order_by(Table.table_number)
    if not include_retired:
        query = query.where(Table.retired_at.is_(None))
    return db.scalars(query).all()


@router.post("/tables", response_model=TableResponse, status_code=201)
def create_table(payload: TableCreate, db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Add a table. Numbers count retired tables too, so a new table never takes an old table's number."""
    number = payload.table_number or (db.scalar(select(func.max(Table.table_number))) or 0) + 1
    if db.scalar(select(Table.id).where(Table.table_number == number)):
        raise HTTPException(status_code=409, detail=f"Table {number} already exists")
    table = Table(table_number=number, capacity_plants=payload.capacity_plants or DEFAULT_TABLE_CAPACITY)
    db.add(table)
    replan_open_orders(db)  # more room for open orders
    db.commit()
    return table


def _table(db: Session, table_id: int) -> Table:
    table = db.get(Table, table_id)
    if table is None:
        raise HTTPException(status_code=404, detail="Table not found")
    return table


@router.post("/tables/{table_id}/retire", response_model=TableResponse)
def retire_table(table_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Take a table out of use. Refused while anything grows on it or it still waits to be cleaned."""
    table = _table(db, table_id)
    if table.retired_at is None:
        space = next((space for space in table_spaces(db) if space.table.id == table.id), None)
        if space is not None and space.cycles:
            raise HTTPException(status_code=409, detail="Table still has a crop or waits for cleaning")
        table.retired_at = utc_now()
        replan_open_orders(db)  # order plans may have counted on this table's room
        db.commit()
    return table


@router.post("/tables/{table_id}/restore", response_model=TableResponse)
def restore_table(table_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    table = _table(db, table_id)
    if table.retired_at is not None:
        table.retired_at = None
        replan_open_orders(db)
        db.commit()
    return table


@router.get("/tables/board", response_model=list[TableBoardResponse])
@one_at_a_time
def table_board(db: Session = Depends(get_db), _=Depends(get_current_user)):
    """Every table: what grows on it, how many plants, its stage, and the room left."""
    today = today_bangkok()
    board = []
    for space in table_spaces(db):
        board.append(TableBoardResponse(
            id=space.table.id,
            table_number=space.table.table_number,
            capacity_plants=space.capacity,
            used_plants=space.used,
            free_plants=space.free,
            state=space.state,
            cycles=[
                TableCycleResponse(
                    id=item.cycle.id,
                    cycle_code=item.cycle.cycle_code,
                    crop_type_id=item.cycle.crop_type_id,
                    crop_name=item.cycle.crop_type.name if item.cycle.crop_type else "",
                    status=item.cycle.status.value if hasattr(item.cycle.status, "value") else item.cycle.status,
                    plants=item.plants,
                    plant_count=item.cycle.plant_count,
                    nursery_start=item.cycle.nursery_start,
                    days_since_sowing=(today - item.cycle.nursery_start).days,
                    expected_ready_on=item.cycle.expected_ready_on,
                    awaiting_cleanup=item.awaiting_cleanup,
                )
                for item in space.cycles
            ],
        ))
    return board


@router.patch("/tables/{table_id}", response_model=TableResponse)
def update_table(table_id: int, payload: TableUpdate, db: Session = Depends(get_db), _=Depends(get_current_user)):
    table = _table(db, table_id)
    table.capacity_plants = payload.capacity_plants
    db.commit()
    return table


@router.get("/batches", response_model=list[BatchResponse])
def list_batches(db: Session = Depends(get_db), _=Depends(get_current_user)):
    return db.scalars(select(Batch).order_by(Batch.batch_number)).all()


@router.get("/crop-types", response_model=list[CropTypeResponse])
def list_crop_types(db: Session = Depends(get_db), _=Depends(get_current_user)):
    return db.scalars(select(CropType).order_by(CropType.id)).all()


@router.patch("/crop-types/{crop_type_id}/product-mapping", response_model=CropTypeResponse)
def update_crop_type_product_mapping(
    crop_type_id: int,
    payload: CropTypeProductMappingUpdate,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    crop_type = db.get(CropType, crop_type_id)
    if crop_type is None:
        raise HTTPException(status_code=404, detail="Crop type not found")
    if payload.product_id is not None:
        product = db.get(Product, payload.product_id)
        if product is None or product.deleted_at is not None or not product.is_active:
            raise HTTPException(status_code=422, detail="Product is not available")
        duplicate = db.scalar(select(CropType.id).where(
            CropType.product_id == payload.product_id,
            CropType.id != crop_type_id,
        ))
        if duplicate is not None:
            raise HTTPException(status_code=409, detail="Product is already mapped to another crop type")
    crop_type.product_id = payload.product_id
    db.flush()
    warnings: set[str] = set()
    cycles = db.scalars(select(CropCycle).where(
        CropCycle.crop_type_id == crop_type_id,
        CropCycle.deleted_at.is_(None),
    ).order_by(CropCycle.id)).all()
    for cycle in cycles:
        warnings.update(sync_crop_cycle_harvest_stock(db, cycle))
    replan_open_orders(db)
    db.commit()
    response = CropTypeResponse.model_validate(crop_type)
    response.warnings = sorted(warnings)
    return response


@router.patch("/crop-types/{crop_type_id}", response_model=CropTypeResponse)
def update_crop_type(
    crop_type_id: int,
    payload: CropTypeUpdate,
    db: Session = Depends(get_db),
    _=Depends(get_current_user),
):
    """Stage lengths and the seed item; cycles still growing follow the new lengths."""
    crop_type = db.get(CropType, crop_type_id)
    if crop_type is None:
        raise HTTPException(status_code=404, detail="Crop type not found")
    changes = payload.model_dump(exclude_unset=True)
    if changes.get("seed_product_id") is not None:
        product = db.get(Product, changes["seed_product_id"])
        if product is None or product.deleted_at is not None or not product.is_active:
            raise HTTPException(status_code=422, detail="Product is not available")
    for field, value in changes.items():
        if field in {"nursery_days", "growth_days"} and value is None:
            continue
        setattr(crop_type, field, value)
    db.flush()
    if {"nursery_days", "growth_days"} & set(changes):
        growing = db.scalars(select(CropCycle).where(
            CropCycle.crop_type_id == crop_type_id,
            CropCycle.deleted_at.is_(None),
            CropCycle.status.in_((CycleStatus.nursery, CycleStatus.bushed)),
        )).all()
        for cycle in growing:
            refresh_expected(db, cycle, {"crop_type_id"})
            sync_crop_cycle_tasks(db, cycle)
        replan_open_orders(db)
    db.commit()
    return CropTypeResponse.model_validate(crop_type)
