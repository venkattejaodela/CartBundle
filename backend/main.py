import json
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

try:
    from backend.generator import generate_products
    from backend.matcher import naive_match, two_pointer_match
except ImportError:
    from generator import generate_products
    from matcher import naive_match, two_pointer_match

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
PRODUCTS_PATH = DATA_DIR / "products.json"
SAMPLE_REPORT_PATH = DATA_DIR / "sample_report.json"

app = FastAPI(title="CartBundle API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class MatchResponse(BaseModel):
    target: int
    mode: Literal["demo", "generated"]
    catalog_size: int
    agreed: bool
    naive: dict[str, Any]
    two_pointer: dict[str, Any]


def _load_json_file(path: Path, missing_detail: str) -> Any:
    """Load and parse a JSON file or raise HTTP 404 if it does not exist."""
    if not path.is_file():
        raise HTTPException(status_code=404, detail=missing_detail)
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def _extract_price(item: Any) -> float | None:
    """Extract numeric price from a product dict or numeric value."""
    if isinstance(item, dict) and "price" in item:
        return float(item["price"])
    if isinstance(item, (int, float)) and not isinstance(item, bool):
        return float(item)
    return None


def _are_distinct_items(first: Any, second: Any) -> bool:
    """Check that two matched items represent distinct products."""
    if isinstance(first, dict) and isinstance(second, dict):
        if "id" in first and "id" in second:
            return first["id"] != second["id"]
        return first is not second
    return first is not second


def _is_valid_pair(pair: Any, target: int) -> bool:
    """Validate that pair has two distinct items whose prices sum to target."""
    if not isinstance(pair, (list, tuple)) or len(pair) != 2:
        return False
    first, second = pair
    if not _are_distinct_items(first, second):
        return False
    p1 = _extract_price(first)
    p2 = _extract_price(second)
    if p1 is None or p2 is None:
        return False
    return abs((p1 + p2) - target) < 1e-9


@app.get("/products")
def get_products() -> Any:
    """Return the demo product catalog from backend/data/products.json."""
    return _load_json_file(PRODUCTS_PATH, "products.json not found")


@app.get("/match", response_model=MatchResponse)
def match_products(
    target: int = Query(1500, gt=0),
    mode: Literal["demo", "generated"] = Query("demo"),
    n: int = Query(1000, ge=2),
) -> MatchResponse:
    """Run naive and two-pointer bundle matching and return locked comparison schema."""
    if n > 10000:
        raise HTTPException(
            status_code=400,
            detail="Catalog size n must be <= 10000 for live /match requests to prevent O(N^2) naive search timeouts.",
        )

    if mode == "demo":
        products = _load_json_file(PRODUCTS_PATH, "products.json not found")
    else:
        products = generate_products(n)

    naive_result = naive_match(products, target)
    two_pointer_result = two_pointer_match(products, target, record_trace=True)

    naive_found = bool(naive_result.get("found"))
    tp_found = bool(two_pointer_result.get("found"))
    if naive_found != tp_found:
        agreed = False
    elif not naive_found:
        agreed = True
    else:
        agreed = _is_valid_pair(naive_result.get("pair"), target) and _is_valid_pair(
            two_pointer_result.get("pair"), target
        )

    return MatchResponse(
        target=target,
        mode=mode,
        catalog_size=len(products),
        agreed=agreed,
        naive=naive_result,
        two_pointer=two_pointer_result,
    )


@app.get("/benchmark/sample")
def get_benchmark_sample() -> Any:
    """Return the pre-generated benchmark report from backend/data/sample_report.json."""
    return _load_json_file(SAMPLE_REPORT_PATH, "sample_report.json not found")
