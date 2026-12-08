# Activity kinds Implementation Plan

> Executed natively in one session (owner said "อนุมัติ เริ่มเลย").

**Goal:** One activity form records farm work, purchases, sales and waste, planned or done, and the
system derives stock, trade documents and finance from it.

**Architecture:** Activities stay the source of truth. `sync_activity` already turns a done activity into
stock movements and labor expenses; it gains a trade step that issues/voids a `StockDocument` (+ auto
finance) for `purchase`/`sale`, and a waste step that writes `adjustment` movements. The status endpoint
accepts actual figures so "planned → done" can confirm real numbers.

**Spec:** `docs/superpowers/specs/2026-12-08-activity-kinds-design.md`

## Global constraints
- No parallel ledger: documents via `create_stock_document` / `void_stock_document`, finance via
  `create_auto_finance_for_document` / `void_auto_finance_for_document`.
- Unit prices encrypted like `stock_document_lines.unit_price_encrypted`; masked for developer.
- UI: tokens from `web/src/styles/tokens.css`, existing `ui` components; Thai copy; units ต้น / เมล็ด.

## Review focus
1. Trade activity edited after done → exactly one posted document and one posted finance entry.
2. Document voided from the trade page → activity sync does not re-issue it unless trade fields change.
3. Trade/waste item without a stock link → 422, not a silent no-op.
4. Confirm-on-done with no figures → planned values kept, movements equal to plan.
5. Developer role sees masked unit prices.

## Tasks
1. **Backend model + migration** — `ActivityKind` gains `water, purchase, sale, waste`; `activities` gains
   `supplier_id, customer_id, stock_document_id, waste_reason`; `activity_items` gains
   `unit_price_encrypted`. Migration in `migrate_activities`. Test: schema upgrade adds columns idempotently.
2. **Backend trade + waste sync** (`services/activity_trade.py`, `services/activities.py`) —
   `sync_activity_trade(db, activity, user_id) -> list[str]`; waste movements `adjustment`; validation
   (stock link required, counterparty per kind, no labor on trade/waste). Tests in
   `tests/test_activity_kinds.py`: purchase done → IN doc + expense; sale → OUT doc + income;
   pending → nothing; edit → reissue; back to pending / delete → void; external void respected; waste.
3. **Backend confirm actuals** — `ActivityStatusChange` gains `items, labor_cost, worker_count, extra_cost`;
   applied only for `done`. Tests: actuals override plan; omitted keeps plan.
4. **Backend presentation** — response gains `supplier_id, customer_id, waste_reason, stock_document`
   (id, doc_no, status) and item `unit_price`; preview covers trade (stock in/out, income/expense).
5. **Web activity form** — kind-driven sections (`activityFormSections(kind)` pure helper, Vitest), supplier /
   customer pickers, prices, waste reason; confirm-actuals dialog used wherever an activity is marked done.
6. **Web crop cycles** — new-cycle form and table StartForm ask seed count, plant count, "ตัดเมล็ดจากคลัง";
   cycle edit can fix counts. (`table_space.py` already falls back to seed count — no backend change.)
7. **Verify** — full pytest, `npm test`, `npm run build`.
