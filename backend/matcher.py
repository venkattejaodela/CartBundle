"""Core voucher bundle matching algorithms for CartBundle.

Implements:
- sort_products(products): TimSort ascending by integer rupee price (deterministic tie-break by id).
- naive_match(products, target): O(N^2) nested-loop search with strict i < j.
- two_pointer_match(products, target, record_trace=False, max_trace_steps=50):
  O(N) two-pointer search on a price-sorted catalog (O(N log N) if sorting is required)
  with strict left < right so no product is ever paired with itself.
"""

from __future__ import annotations

import time
from typing import Any

Product = dict[str, Any]
TraceStep = dict[str, Any]
MatchResult = dict[str, Any]


def _validate_int_price(value: Any, label: str = "price") -> int:
    """Validate that a rupee amount is a true integer (excluding bool)."""
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f"{label} must be an integer rupee amount, got {value!r}")
    return value


def _is_sorted_by_price(products: list[Product]) -> bool:
    """Check in O(N) time and O(1) auxiliary space whether products are sorted ascending."""
    for i in range(len(products) - 1):
        if products[i]["price"] > products[i + 1]["price"]:
            return False
    return True


def sort_products(products: list[Product]) -> list[Product]:
    """Return a new list of products sorted ascending by integer price using TimSort.

    Validates that every product has a unique non-empty id and an integer price.
    Breaks price ties deterministically by stringified product id.
    """
    seen_ids: set[Any] = set()
    for product in products:
        if "id" not in product or "price" not in product:
            raise ValueError("Each product must contain 'id' and 'price' keys.")
        product_id = product["id"]
        if product_id is None or str(product_id).strip() == "":
            raise ValueError(f"Product id must be non-empty, got {product_id!r}")
        if product_id in seen_ids:
            raise ValueError(f"Duplicate product id detected: {product_id!r}")
        seen_ids.add(product_id)
        _validate_int_price(product["price"], label=f"price for product {product_id!r}")

    return sorted(products, key=lambda item: (item["price"], str(item["id"])))


def naive_match(products: list[Product], target: int) -> MatchResult:
    """Find two distinct products whose prices sum to target using O(N^2) nested loops.

    Enforces strict i < j so a product never pairs with itself.
    Returns the deterministic first valid pair found.
    """
    _validate_int_price(target, label="target")

    start = time.perf_counter()
    n = len(products)
    comparisons = 0

    for i in range(n):
        first = products[i]
        first_price = first["price"]
        for j in range(i + 1, n):
            second = products[j]
            comparisons += 1
            if first_price + second["price"] == target:
                elapsed_ms = round((time.perf_counter() - start) * 1000.0, 4)
                return {
                    "algorithm": "naive",
                    "found": True,
                    "pair": [first, second],
                    "total": target,
                    "comparisons": comparisons,
                    "time_ms": elapsed_ms,
                    "message": (
                        f"Matched {first['id']} (Rs.{first_price}) + "
                        f"{second['id']} (Rs.{second['price']}) = Rs.{target}"
                    ),
                }

    elapsed_ms = round((time.perf_counter() - start) * 1000.0, 4)
    return {
        "algorithm": "naive",
        "found": False,
        "pair": [],
        "total": None,
        "comparisons": comparisons,
        "time_ms": elapsed_ms,
        "message": f"No valid pair found for voucher target Rs.{target}.",
    }


def two_pointer_match(
    products: list[Product],
    target: int,
    record_trace: bool = False,
    max_trace_steps: int = 50,
) -> MatchResult:
    """Find two distinct products whose prices sum to target using Two-Pointer search.

    Uses O(1) auxiliary space when products are already sorted ascending by price.
    Automatically calls sort_products() (TimSort, O(N log N)) if input is unsorted.
    Enforces strict left < right so a product never pairs with itself.
    """
    _validate_int_price(target, label="target")
    if max_trace_steps < 0:
        raise ValueError("max_trace_steps must be non-negative.")

    start = time.perf_counter()
    ordered = products if _is_sorted_by_price(products) else sort_products(products)

    left = 0
    right = len(ordered) - 1
    comparisons = 0
    trace: list[TraceStep] = []

    while left < right:
        first = ordered[left]
        second = ordered[right]
        current_sum = first["price"] + second["price"]
        comparisons += 1

        if current_sum == target:
            action = "match"
        elif current_sum < target:
            action = "move_left"
        else:
            action = "move_right"

        if record_trace and len(trace) < max_trace_steps:
            trace.append(
                {
                    "step": comparisons,
                    "left_index": left,
                    "right_index": right,
                    "left_id": first["id"],
                    "left_price": first["price"],
                    "right_id": second["id"],
                    "right_price": second["price"],
                    "sum": current_sum,
                    "action": action,
                }
            )

        if action == "match":
            elapsed_ms = round((time.perf_counter() - start) * 1000.0, 4)
            result: MatchResult = {
                "algorithm": "two_pointer",
                "found": True,
                "pair": [first, second],
                "total": target,
                "comparisons": comparisons,
                "time_ms": elapsed_ms,
                "message": (
                    f"Matched {first['id']} (Rs.{first['price']}) + "
                    f"{second['id']} (Rs.{second['price']}) = Rs.{target}"
                ),
            }
            if record_trace:
                result["trace"] = trace
            return result

        if action == "move_left":
            left += 1
        else:
            right -= 1

    elapsed_ms = round((time.perf_counter() - start) * 1000.0, 4)
    result = {
        "algorithm": "two_pointer",
        "found": False,
        "pair": [],
        "total": None,
        "comparisons": comparisons,
        "time_ms": elapsed_ms,
        "message": f"No valid pair found for voucher target Rs.{target}.",
    }
    if record_trace:
        result["trace"] = trace
    return result
