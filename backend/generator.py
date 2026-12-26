"""Seeded synthetic product catalog generator for CartBundle."""

from __future__ import annotations

import random
from typing import Any

DEFAULT_SEED = 42
DEFAULT_MIN_PRICE = 10
DEFAULT_MAX_PRICE = 10000
GUARANTEED_MISS_TARGET = 25000


def generate_products(
    n: int,
    seed: int = DEFAULT_SEED,
    min_price: int = DEFAULT_MIN_PRICE,
    max_price: int = DEFAULT_MAX_PRICE,
) -> list[dict[str, Any]]:
    """Generate n seeded products with integer rupee prices sorted ascending.

    Duplicate prices are allowed to mirror realistic e-commerce catalogs.
    """
    if isinstance(n, bool) or not isinstance(n, int) or n < 0:
        raise ValueError(f"Catalog size n must be a non-negative integer, got {n!r}")
    if isinstance(min_price, bool) or not isinstance(min_price, int) or min_price <= 0:
        raise ValueError(f"min_price must be a positive integer, got {min_price!r}")
    if isinstance(max_price, bool) or not isinstance(max_price, int) or max_price < min_price:
        raise ValueError(
            f"max_price ({max_price!r}) must be an integer >= min_price ({min_price!r})"
        )

    rng = random.Random(seed)
    prices = [rng.randint(min_price, max_price) for _ in range(n)]
    prices.sort()

    return [
        {"id": f"P{index + 1}", "name": f"Product {index + 1}", "price": price}
        for index, price in enumerate(prices)
    ]


def pick_guaranteed_hit_target(
    products: list[dict[str, Any]],
    seed: int = DEFAULT_SEED,
) -> int:
    """Return a target equal to the sum of two distinct products in the catalog."""
    if len(products) < 2:
        raise ValueError("Need at least 2 products to pick a guaranteed-hit target.")
    rng = random.Random(seed)
    idx_a, idx_b = rng.sample(range(len(products)), 2)
    return int(products[idx_a]["price"] + products[idx_b]["price"])


def get_guaranteed_miss_target(
    products: list[dict[str, Any]] | None = None,
) -> int:
    """Return a target strictly greater than the sum of any two products.

    Uses 25000 by default (which is strictly above 10000 + 10000 for default catalogs).
    If a custom catalog has a max price high enough that 25000 could match, returns
    max_price * 2 + 1 instead.
    """
    if not products:
        return GUARANTEED_MISS_TARGET
    max_price = max(item["price"] for item in products)
    min_unreachable = max_price * 2 + 1
    return max(GUARANTEED_MISS_TARGET, min_unreachable)
