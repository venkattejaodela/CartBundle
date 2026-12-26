"""Unit tests for CartBundle core matching algorithms and generator."""

from __future__ import annotations

import json
from pathlib import Path
import random
import unittest

try:
    from backend.generator import (
        DEFAULT_MAX_PRICE,
        DEFAULT_MIN_PRICE,
        GUARANTEED_MISS_TARGET,
        generate_products,
        get_guaranteed_miss_target,
        pick_guaranteed_hit_target,
    )
    from backend.matcher import naive_match, sort_products, two_pointer_match
except ImportError:
    from generator import (
        DEFAULT_MAX_PRICE,
        DEFAULT_MIN_PRICE,
        GUARANTEED_MISS_TARGET,
        generate_products,
        get_guaranteed_miss_target,
        pick_guaranteed_hit_target,
    )
    from matcher import naive_match, sort_products, two_pointer_match

BASE_DIR = Path(__file__).resolve().parent
PRODUCTS_PATH = BASE_DIR / "data" / "products.json"

REQUIRED_RESULT_KEYS = {
    "algorithm",
    "found",
    "pair",
    "total",
    "comparisons",
    "time_ms",
    "message",
}

REQUIRED_TRACE_KEYS = {
    "step",
    "left_index",
    "right_index",
    "left_id",
    "left_price",
    "right_id",
    "right_price",
    "sum",
    "action",
}


class TestCartBundleMatcher(unittest.TestCase):
    """Test suite covering algorithm invariants, edge cases, demo catalog, and generator."""

    @classmethod
    def setUpClass(cls) -> None:
        with PRODUCTS_PATH.open("r", encoding="utf-8") as handle:
            cls.demo_products = json.load(handle)

    def _assert_result_schema(self, result: dict, algorithm: str, expect_trace: bool = False) -> None:
        expected_keys = REQUIRED_RESULT_KEYS | ({"trace"} if expect_trace else set())
        self.assertEqual(set(result.keys()), expected_keys)
        self.assertEqual(result["algorithm"], algorithm)
        self.assertIsInstance(result["found"], bool)
        self.assertIsInstance(result["pair"], list)
        self.assertIsInstance(result["comparisons"], int)
        self.assertIsInstance(result["time_ms"], float)
        self.assertIsInstance(result["message"], str)

    def _assert_valid_pair(self, result: dict, target: int) -> None:
        self.assertTrue(result["found"])
        self.assertEqual(result["total"], target)
        pair = result["pair"]
        self.assertEqual(len(pair), 2)
        first, second = pair
        self.assertNotEqual(first["id"], second["id"])
        self.assertEqual(first["price"] + second["price"], target)

    def _assert_agreement(self, products: list[dict], target: int, record_trace: bool = False) -> tuple[dict, dict]:
        naive_res = naive_match(products, target)
        tp_res = two_pointer_match(products, target, record_trace=record_trace)
        self._assert_result_schema(naive_res, "naive", expect_trace=False)
        self._assert_result_schema(tp_res, "two_pointer", expect_trace=record_trace)
        self.assertEqual(naive_res["found"], tp_res["found"])
        if naive_res["found"]:
            self._assert_valid_pair(naive_res, target)
            self._assert_valid_pair(tp_res, target)
        else:
            self.assertEqual(naive_res["pair"], [])
            self.assertEqual(tp_res["pair"], [])
            self.assertIsNone(naive_res["total"])
            self.assertIsNone(tp_res["total"])
        return naive_res, tp_res

    def test_example_1_sorted_hit(self) -> None:
        catalog = [
            {"id": "A1", "name": "Cable", "price": 100},
            {"id": "A2", "name": "Case", "price": 250},
            {"id": "A3", "name": "Stand", "price": 450},
            {"id": "A4", "name": "Adapter", "price": 750},
            {"id": "A5", "name": "Speaker", "price": 1100},
        ]
        naive_res, tp_res = self._assert_agreement(catalog, target=1000, record_trace=True)
        self.assertEqual([item["id"] for item in naive_res["pair"]], ["A2", "A4"])
        self.assertEqual([item["id"] for item in tp_res["pair"]], ["A2", "A4"])
        self.assertEqual(tp_res["trace"][-1]["action"], "match")

    def test_example_2_no_valid_pair(self) -> None:
        catalog = [
            {"id": "B1", "name": "Item 1", "price": 120},
            {"id": "B2", "name": "Item 2", "price": 340},
            {"id": "B3", "name": "Item 3", "price": 560},
            {"id": "B4", "name": "Item 4", "price": 890},
        ]
        naive_res, tp_res = self._assert_agreement(catalog, target=1500, record_trace=True)
        self.assertFalse(naive_res["found"])
        self.assertFalse(tp_res["found"])
        self.assertTrue(len(tp_res["trace"]) > 0)
        self.assertTrue(all(step["action"] in {"move_left", "move_right"} for step in tp_res["trace"]))

    def test_warmup_exercise_unsorted_input_and_pointer_trace(self) -> None:
        unsorted_catalog = [
            {"id": "W4", "name": "Keyboard", "price": 1200},
            {"id": "W2", "name": "Mouse", "price": 300},
            {"id": "W1", "name": "Pad", "price": 100},
            {"id": "W3", "name": "Hub", "price": 700},
        ]
        original_ids = [item["id"] for item in unsorted_catalog]
        naive_res, tp_res = self._assert_agreement(unsorted_catalog, target=1000, record_trace=True)
        self.assertEqual([item["id"] for item in unsorted_catalog], original_ids)
        self.assertEqual({item["id"] for item in naive_res["pair"]}, {"W2", "W3"})
        self.assertEqual({item["id"] for item in tp_res["pair"]}, {"W2", "W3"})

        for step in tp_res["trace"]:
            self.assertEqual(set(step.keys()), REQUIRED_TRACE_KEYS)
            self.assertLess(step["left_index"], step["right_index"])
            self.assertEqual(step["sum"], step["left_price"] + step["right_price"])
            self.assertIn(step["action"], {"match", "move_left", "move_right"})

    def test_duplicate_prices_distinct_match(self) -> None:
        catalog = [
            {"id": "D1", "name": "Earphones", "price": 299},
            {"id": "D2", "name": "Bottle", "price": 299},
            {"id": "D3", "name": "Lamp", "price": 799},
        ]
        naive_res, tp_res = self._assert_agreement(catalog, target=598, record_trace=True)
        self.assertEqual([item["id"] for item in naive_res["pair"]], ["D1", "D2"])
        self.assertEqual([item["id"] for item in tp_res["pair"]], ["D1", "D2"])

    def test_single_half_price_rejected(self) -> None:
        single_item = [{"id": "S1", "name": "Mobile Stand", "price": 499}]
        self._assert_agreement(single_item, target=998)

        mixed_catalog = [
            {"id": "M1", "name": "Cloth", "price": 89},
            {"id": "M2", "name": "Mobile Stand", "price": 499},
            {"id": "M3", "name": "Power Bank", "price": 1499},
        ]
        naive_res, tp_res = self._assert_agreement(mixed_catalog, target=998)
        self.assertFalse(naive_res["found"])
        self.assertFalse(tp_res["found"])

    def test_empty_and_single_product(self) -> None:
        self._assert_agreement([], target=500, record_trace=True)
        self._assert_agreement([{"id": "ONLY", "name": "Solo", "price": 250}], target=500, record_trace=True)

    def test_demo_catalog_structure_and_presets(self) -> None:
        self.assertEqual(len(self.demo_products), 20)
        ids = [item["id"] for item in self.demo_products]
        self.assertEqual(len(ids), len(set(ids)))
        prices = [item["price"] for item in self.demo_products]
        self.assertTrue(all(isinstance(price, int) and not isinstance(price, bool) for price in prices))
        self.assertEqual(prices, sorted(prices))
        self.assertEqual(prices.count(299), 2)
        self.assertEqual(prices.count(499), 1)

        # Preset 1: Hit Rs.1,500
        naive_hit, tp_hit = self._assert_agreement(self.demo_products, target=1500, record_trace=True)
        self.assertTrue(naive_hit["found"])
        self.assertEqual([p["id"] for p in naive_hit["pair"]], [p["id"] for p in tp_hit["pair"]])

        # Preset 2: Duplicate Rs.598 (must pick both distinct Rs.299 products)
        naive_dup, tp_dup = self._assert_agreement(self.demo_products, target=598, record_trace=True)
        self.assertEqual([p["price"] for p in naive_dup["pair"]], [299, 299])
        self.assertEqual([p["price"] for p in tp_dup["pair"]], [299, 299])
        self.assertNotEqual(tp_dup["pair"][0]["id"], tp_dup["pair"][1]["id"])

        # Preset 3: Single Half Rs.998 (must reject self-pairing the lone Rs.499 item)
        naive_half, tp_half = self._assert_agreement(self.demo_products, target=998, record_trace=True)
        self.assertFalse(naive_half["found"])
        self.assertFalse(tp_half["found"])

        # Preset 4: No Pair Rs.25,000
        naive_miss, tp_miss = self._assert_agreement(self.demo_products, target=25000, record_trace=True)
        self.assertFalse(naive_miss["found"])
        self.assertFalse(tp_miss["found"])

    def test_trace_respects_max_trace_steps(self) -> None:
        catalog = generate_products(100, seed=7)
        target = get_guaranteed_miss_target(catalog)
        result = two_pointer_match(catalog, target, record_trace=True, max_trace_steps=10)
        self._assert_result_schema(result, "two_pointer", expect_trace=True)
        self.assertEqual(len(result["trace"]), 10)
        self.assertGreater(result["comparisons"], 10)

    def test_sort_products_validation(self) -> None:
        unsorted = [
            {"id": "P2", "name": "B", "price": 500},
            {"id": "P1", "name": "A", "price": 200},
        ]
        sorted_out = sort_products(unsorted)
        self.assertEqual([item["id"] for item in sorted_out], ["P1", "P2"])
        self.assertEqual([item["id"] for item in unsorted], ["P2", "P1"])

        with self.assertRaises(ValueError):
            sort_products(
                [
                    {"id": "DUP", "name": "A", "price": 100},
                    {"id": "DUP", "name": "B", "price": 200},
                ]
            )

        with self.assertRaises(ValueError):
            sort_products([{"id": "P1", "name": "A", "price": 99.5}])

    def test_generator_and_helpers(self) -> None:
        catalog_a = generate_products(100, seed=42)
        catalog_b = generate_products(100, seed=42)
        self.assertEqual(catalog_a, catalog_b)
        self.assertEqual(len(catalog_a), 100)

        ids = [item["id"] for item in catalog_a]
        self.assertEqual(len(ids), len(set(ids)))
        prices = [item["price"] for item in catalog_a]
        self.assertEqual(prices, sorted(prices))
        self.assertTrue(all(DEFAULT_MIN_PRICE <= p <= DEFAULT_MAX_PRICE for p in prices))

        hit_target = pick_guaranteed_hit_target(catalog_a, seed=99)
        naive_hit, tp_hit = self._assert_agreement(catalog_a, target=hit_target)
        self.assertTrue(naive_hit["found"])
        self.assertTrue(tp_hit["found"])

        miss_target = get_guaranteed_miss_target(catalog_a)
        self.assertEqual(miss_target, GUARANTEED_MISS_TARGET)
        naive_miss, tp_miss = self._assert_agreement(catalog_a, target=miss_target)
        self.assertFalse(naive_miss["found"])
        self.assertFalse(tp_miss["found"])

    def test_naive_and_two_pointer_agreement_randomized(self) -> None:
        rng = random.Random(2026)
        for size in (20, 50, 100, 150):
            catalog = generate_products(size, seed=size)
            targets = [
                pick_guaranteed_hit_target(catalog, seed=size + 1),
                get_guaranteed_miss_target(catalog),
                catalog[0]["price"] * 2 - 1,
                rng.randint(DEFAULT_MIN_PRICE * 2, DEFAULT_MAX_PRICE * 2),
            ]
            for target in targets:
                naive_res, tp_res = self._assert_agreement(catalog, target=target)
                self.assertLessEqual(tp_res["comparisons"], max(naive_res["comparisons"], size))


if __name__ == "__main__":
    unittest.main()
