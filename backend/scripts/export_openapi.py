"""Export the FastAPI schema without starting the application server."""
import sys
from pathlib import Path

import yaml  # installed with uvicorn[standard]

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.main import app


destination = Path(__file__).resolve().parents[2] / "docs" / "design" / "openapi.yaml"
destination.parent.mkdir(parents=True, exist_ok=True)
destination.write_text(
    yaml.safe_dump(app.openapi(), allow_unicode=True, sort_keys=False, width=120),
    encoding="utf-8",
)
print(f"Wrote {destination}")
