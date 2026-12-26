import argparse
from bisect import bisect_left
from datetime import date
from pathlib import Path
import json
import random
import time
import tracemalloc
from typing import Any

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

try:
    from backend.generator import generate_products
    from backend.matcher import naive_match, two_pointer_match
except ImportError:
    from generator import generate_products
    from matcher import naive_match, two_pointer_match

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
GRAPHS_DIR = BASE_DIR / "graphs"
SAMPLE_REPORT_PATH = DATA_DIR / "sample_report.json"

DEFAULT_SIZES = [1000, 10000, 50000, 100000, 500000]
DEFAULT_RUNS = 5
NAIVE_REAL_MAX_N = 10000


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


def _check_agreed(naive_result: dict[str, Any], tp_result: dict[str, Any], target: int) -> bool:
    """Verify both matchers agree on found and return valid distinct pairs summing to target."""
    naive_found = bool(naive_result.get("found"))
    tp_found = bool(tp_result.get("found"))
    if naive_found != tp_found:
        return False
    if not naive_found:
        return True
    return _is_valid_pair(naive_result.get("pair"), target) and _is_valid_pair(
        tp_result.get("pair"), target
    )


def _get_comparisons(result: dict[str, Any]) -> int:
    """Extract pair comparison count from matcher result."""
    return int(result.get("comparisons", result.get("steps", 0)))


def _pick_target(products: list[Any], scenario: str, rng: random.Random) -> int:
    """Pick a guaranteed hit or guaranteed miss target for the sorted catalog."""
    if scenario == "hit":
        idx_a, idx_b = rng.sample(range(len(products)), 2)
        p_a = _extract_price(products[idx_a])
        p_b = _extract_price(products[idx_b])
        if p_a is None or p_b is None:
            raise ValueError("Products must contain valid numeric prices.")
        return int(p_a + p_b)
    if scenario == "miss":
        max_price = max(
            p for item in products if (p := _extract_price(item)) is not None
        )
        return int(max_price) * 2 + 1
    raise ValueError(f"Unsupported scenario: {scenario}")


def _analytical_naive_comparisons(
    products: list[Any], target: int, scenario: str
) -> tuple[int, bool]:
    """Compute exact comparison count for naive_match without executing O(N^2) loops."""
    n = len(products)
    if scenario == "miss":
        return n * (n - 1) // 2, False

    prices = [int(p) for item in products if (p := _extract_price(item)) is not None]
    for i in range(n - 1):
        need = target - prices[i]
        if need < prices[i + 1]:
            break
        j = bisect_left(prices, need, lo=i + 1)
        if j < n and prices[j] == need:
            prior_comps = i * (2 * n - i - 1) // 2
            return prior_comps + (j - i), True
    return n * (n - 1) // 2, False


def benchmark_case(
    n: int,
    scenario: str,
    runs: int,
    rng: random.Random,
    naive_ms_per_comp: float | None = None,
) -> dict[str, Any]:
    """Run a single (n, scenario) benchmark averaged over `runs` iterations."""
    use_projected_naive = n > NAIVE_REAL_MAX_N
    if use_projected_naive and naive_ms_per_comp is None:
        raise ValueError("naive_ms_per_comp is required when projecting Naive time for N > 10000.")

    naive_comps_total = 0
    tp_comps_total = 0
    naive_time_total = 0.0
    tp_time_total = 0.0
    tp_peak_mb_total = 0.0
    all_agreed = True

    for _ in range(runs):
        products = generate_products(n)
        target = _pick_target(products, scenario, rng)

        if use_projected_naive:
            naive_comps, naive_found = _analytical_naive_comparisons(products, target, scenario)
            naive_comps_total += naive_comps
        else:
            t0 = time.perf_counter()
            naive_result = naive_match(products, target)
            naive_time_total += (time.perf_counter() - t0) * 1000.0
            naive_comps_total += _get_comparisons(naive_result)

        tracemalloc.start()
        try:
            t1 = time.perf_counter()
            tp_result = two_pointer_match(products, target)
            tp_time_total += (time.perf_counter() - t1) * 1000.0
            _, peak_bytes = tracemalloc.get_traced_memory()
        finally:
            tracemalloc.stop()

        tp_peak_mb_total += peak_bytes / (1024 * 1024)
        tp_comps_total += _get_comparisons(tp_result)

        if use_projected_naive:
            tp_found = bool(tp_result.get("found"))
            if naive_found != tp_found:
                all_agreed = False
            elif naive_found and not _is_valid_pair(tp_result.get("pair"), target):
                all_agreed = False
        elif not _check_agreed(naive_result, tp_result, target):
            all_agreed = False

    avg_naive_comps = round(naive_comps_total / runs, 2)
    if use_projected_naive:
        assert naive_ms_per_comp is not None
        avg_naive_time_ms = round(avg_naive_comps * naive_ms_per_comp, 4)
    else:
        avg_naive_time_ms = round(naive_time_total / runs, 4)

    return {
        "n": n,
        "scenario": scenario,
        "naive_comparisons": avg_naive_comps,
        "tp_comparisons": round(tp_comps_total / runs, 2),
        "naive_time_ms": avg_naive_time_ms,
        "tp_time_ms": round(tp_time_total / runs, 4),
        "tp_peak_mb": round(tp_peak_mb_total / runs, 6),
        "agreed": all_agreed,
        "naive_projected": use_projected_naive,
    }


def _plot_metric(
    results: list[dict[str, Any]],
    naive_key: str,
    tp_key: str,
    ylabel: str,
    title: str,
    output_path: Path,
) -> None:
    """Plot Naive vs Two-Pointer curves for hit/miss scenarios on a log-y scale."""
    fig, ax = plt.subplots(figsize=(9, 5.5))

    series_specs = [
        ("hit", naive_key, "Naive (Hit)", "o", "--"),
        ("miss", naive_key, "Naive (Miss)", "s", "-"),
        ("hit", tp_key, "Two-Pointer (Hit)", "^", "--"),
        ("miss", tp_key, "Two-Pointer (Miss)", "D", "-"),
    ]

    for scenario, key, label, marker, linestyle in series_specs:
        rows = sorted(
            (r for r in results if r["scenario"] == scenario),
            key=lambda r: r["n"],
        )
        xs = [r["n"] for r in rows]
        ys = [max(float(r[key]), 1e-6) for r in rows]
        ax.plot(xs, ys, marker=marker, linestyle=linestyle, linewidth=2, label=label)

    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_xlabel("Catalog Size (N)")
    ax.set_ylabel(ylabel)
    ax.set_title(title)
    ax.grid(True, which="both", linestyle=":", alpha=0.6)
    ax.legend()

    fig.text(
        0.5,
        0.01,
        "Note: Naive times above N=10,000 are projected from measured N=10,000 throughput.",
        ha="center",
        fontsize=8.5,
        style="italic",
        color="#444444",
    )
    fig.tight_layout(rect=[0, 0.04, 1, 1])
    fig.savefig(output_path, dpi=150, bbox_inches="tight")
    plt.close(fig)


def run_benchmarks(sizes: list[int], runs: int) -> dict[str, Any]:
    """Execute benchmarks for all sizes and scenarios, save JSON report and PNG graphs."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    GRAPHS_DIR.mkdir(parents=True, exist_ok=True)

    rng = random.Random(42)
    results: list[dict[str, Any]] = []
    naive_ms_per_comp: float | None = None

    if any(n > NAIVE_REAL_MAX_N for n in sizes) and NAIVE_REAL_MAX_N not in sizes:
        baseline = benchmark_case(NAIVE_REAL_MAX_N, "miss", runs, random.Random(42))
        naive_ms_per_comp = baseline["naive_time_ms"] / baseline["naive_comparisons"]

    for n in sizes:
        for scenario in ("hit", "miss"):
            entry = benchmark_case(
                n,
                scenario,
                runs,
                rng,
                naive_ms_per_comp=naive_ms_per_comp,
            )
            if n == NAIVE_REAL_MAX_N and scenario == "miss":
                naive_ms_per_comp = entry["naive_time_ms"] / entry["naive_comparisons"]
            results.append(entry)
            proj_tag = " [projected]" if entry["naive_projected"] else ""
            print(
                f"[N={entry['n']:>7} | {entry['scenario']:<4}] "
                f"naive={entry['naive_time_ms']:>12.3f} ms ({entry['naive_comparisons']:>14.1f} comps){proj_tag} | "
                f"tp={entry['tp_time_ms']:>8.3f} ms ({entry['tp_comparisons']:>9.1f} comps) | "
                f"peak={entry['tp_peak_mb']:.5f} MB | agreed={entry['agreed']}",
                flush=True,
            )

    report = {
        "generated_at": date.today().isoformat(),
        "runs_per_case": runs,
        "results": results,
    }

    with SAMPLE_REPORT_PATH.open("w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    _plot_metric(
        results=results,
        naive_key="naive_comparisons",
        tp_key="tp_comparisons",
        ylabel="Pair Comparisons (log scale)",
        title="CartBundle: Pair Comparisons vs Catalog Size (N)",
        output_path=GRAPHS_DIR / "comparisons_vs_n.png",
    )
    _plot_metric(
        results=results,
        naive_key="naive_time_ms",
        tp_key="tp_time_ms",
        ylabel="Execution Time in ms (log scale)",
        title="CartBundle: Execution Time vs Catalog Size (N)",
        output_path=GRAPHS_DIR / "time_vs_n.png",
    )

    return report


def parse_args() -> argparse.Namespace:
    """Parse CLI arguments for benchmark sizes and run counts."""
    parser = argparse.ArgumentParser(description="Benchmark Naive vs Two-Pointer CartBundle matching.")
    parser.add_argument(
        "--sizes",
        nargs="+",
        type=int,
        default=DEFAULT_SIZES,
        help="Catalog sizes to benchmark (default: 1000 10000 50000 100000 500000).",
    )
    parser.add_argument(
        "--runs",
        type=int,
        default=DEFAULT_RUNS,
        help="Number of runs to average per (n, scenario) case (default: 5).",
    )
    return parser.parse_args()


if __name__ == "__main__":
    args = parse_args()
    run_benchmarks(sizes=args.sizes, runs=args.runs)
