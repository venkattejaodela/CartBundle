# CartBundle — Checkout Voucher Bundle Matcher

**CartBundle** solves the classic e-commerce checkout voucher matching problem (similar to Amazon / Flipkart *"Add items worth Rs. X to unlock a Rs. Y discount"*): given a catalog of `N` products with integer rupee prices and a voucher target `T`, find two distinct products `(i != j)` whose prices sum to `T`.

---

## Live Demo
* **Frontend (Vercel):** https://cart-bundle.vercel.app
* **Backend API & Docs (Render):** https://cartbundle.onrender.com/docs

## Application Preview
### Demo Catalog — Two-Pointer $O(N)$ (16 comparisons)
![CartBundle Demo - Two-Pointer](docs/ui_screenshot1.png)

### Demo Catalog — Naive Brute Force $O(N^2)$ (128 comparisons)
![CartBundle Demo - Naive Brute Force](docs/ui_screenshot2.png)

### Generated Catalog (10,000 items) — Two-Pointer $O(N)$
![CartBundle 10k Generated Catalog](docs/ui_screenshot3.png)
---

## Problem Statement & Why Two-Pointer

At checkout, an e-commerce platform often needs to recommend a pair of distinct products whose combined price matches a promotional voucher threshold `T`.

- **Naive Approach (`naive_match`):** Checks every unique pair `(i, j)` with `0 <= i < j < N` using nested loops. While simple, it performs up to $N(N - 1)/2$ comparisons—which explodes quadratically as the catalog grows.
- **Two-Pointer Approach (`two_pointer_match`):** On a price-sorted catalog, we place `left = 0` at the cheapest item and `right = N - 1` at the most expensive item. At each step:
  - If `price[left] + price[right] == T`, we return the matched pair.
  - If the sum is `< T`, we increment `left` to increase the sum.
  - If the sum is `> T`, we decrement `right` to decrease the sum.
  - Enforcing `left < right` guarantees no product is ever paired with itself.

Because each step eliminates at least one index from consideration, Two-Pointer converges in at most `N - 1` comparisons using `O(1)` auxiliary memory.

---

## Time & Space Complexity

| Algorithm | Preprocessing (Sorting) | Search Time | Auxiliary Space (Search) | Notes |
| --- | --- | --- | --- | --- |
| **Naive Nested Loop** | None (`O(1)`) | `O(N^2)` | `O(1)` | Up to `N(N - 1)/2` comparisons; unusable above ~10k items in pure Python |
| **Two-Pointer (Sorted Catalog)** | `O(N log N)` TimSort (one-time) | `O(N)` | `O(1)` | At most `N - 1` comparisons; `~0.0004 MB` peak traced memory |

---

## Trade-offs & Scaling Analysis

- **Sorting Preprocessing vs. Repeated `O(N)` Queries:** If a catalog is unsorted, `two_pointer_match` pays a one-time `O(N log N)` TimSort cost (`sort_products`). In production e-commerce catalogs (which are maintained in price-sorted order or indexed once), every subsequent voucher query runs in pure `O(N)` time and `O(1)` auxiliary space.
- **Why Pure-Python Naive Breaks Down Above `N = 10,000`:** In CPython, loop overhead per pair comparison is roughly `0.15 us` (`~7.43 s` for `49,995,000` comparisons at `N = 10,000` miss). At `N = 500,000` (5 lakh products), a worst-case miss requires `124,999,750,000` comparisons—over **5.16 hours** in pure Python—whereas Two-Pointer finishes in **1.05 seconds** (`499,999` comparisons).
- **Live API Guardrail:** `GET /match` caps `n <= 10000` (returning `HTTP 400` if exceeded) so live comparison requests on free-tier hosting never time out due to `O(N^2)` Naive execution.

---

## Benchmark Results (1,000 to 5,00,000 Products)

All results are 5-run averages from [`backend/data/sample_report.json`](backend/data/sample_report.json) (`tracemalloc` wraps `two_pointer_match` only). For `N > 10,000`, Naive comparison counts are computed analytically and Naive execution times are projected from measured `N = 10,000` miss throughput (`naive_projected: true`).

| Catalog Size (`N`) | Scenario | Naive Comparisons | Two-Pointer Comparisons | Comparison Reduction | Naive Time (ms) | Two-Pointer Time (ms) | Speedup | TP Peak Memory (MB) | Naive Projected |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1,000 | hit | 20,891.6 | 368.4 | 98.24% | 5.2355 | 0.8502 | 6.16x | 0.000449 | No |
| 1,000 | miss | 499,500.0 | 999.0 | 99.80% | 114.8474 | 1.1659 | 98.51x | 0.000416 | No |
| 10,000 | hit | 13,382,711.2 | 4,575.6 | 99.97% | 4,794.2867 | 7.4735 | 641.50x | 0.000433 | No |
| 10,000 | miss | 49,995,000.0 | 9,999.0 | 99.98% | 7,429.7251 | 8.6585 | 858.08x | 0.000416 | No |
| 50,000 | hit | 455,634,084.8 | 17,669.4 | 99.996% | 67,711.4911 | 41.0228 | 1,650.58x | 0.000427 | Yes |
| 50,000 | miss | 1,249,975,000.0 | 49,999.0 | 99.996% | 185,757.9884 | 88.1758 | 2,106.68x | 0.000428 | Yes |
| 100,000 | hit | 1,682,744,547.8 | 37,125.4 | 99.998% | 250,071.5952 | 89.1978 | 2,803.56x | 0.000429 | Yes |
| 100,000 | miss | 4,999,950,000.0 | 99,999.0 | 99.998% | 743,039.3842 | 210.0027 | 3,538.24x | 0.000428 | Yes |
| 500,000 | hit | 18,574,962,599.4 | 232,360.8 | 99.999% | 2,760,413.3585 | 668.8472 | 4,127.12x | 0.000428 | Yes |
| 500,000 | miss | 124,999,750,000.0 | 499,999.0 | 99.9996% | 18,576,133.2147 | 1,047.5121 | 17,733.57x | 0.000428 | Yes |

### Benchmark Visualizations

![Pair Comparisons vs Catalog Size](backend/graphs/comparisons_vs_n.png)

![Execution Time vs Catalog Size](backend/graphs/time_vs_n.png)

---

## Local Setup Instructions

### 1. Backend (FastAPI + Benchmark Suite)

```bash
cd backend
python -m venv venv
# Windows PowerShell:
.\venv\Scripts\Activate.ps1
# macOS / Linux:
# source venv/bin/activate

pip install -r requirements.txt

# Run unit tests
pytest test_matcher.py

# Run FastAPI server
uvicorn main:app --reload --port 8000
```

To regenerate the benchmark report and PNG charts from the repository root:

```bash
./backend/venv/Scripts/python.exe backend/benchmark.py
```

Key API endpoints:
- `GET /products` — Returns the demo catalog from `backend/data/products.json`
- `GET /match?target=1500&mode=demo&n=1000` — Runs Naive vs Two-Pointer matching (`n` capped at `<= 10000`, returns HTTP 400 if `n > 10000`)
- `GET /benchmark/sample` — Returns the pre-generated benchmark report from `backend/data/sample_report.json`

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
```

---

## Credits & Resume Bullet

**Team 11** — CartBundle

**Resume Bullet:**
> Engineered **CartBundle**, a FastAPI & React checkout voucher-matching engine using a sorted Two-Pointer algorithm (`O(N)` search, `O(1)` auxiliary space), reducing worst-case pair comparisons by **99.9996%** (`124.99B` to `499,999`) and cutting projected execution time from **5.16 hours** to **1.05 seconds** (`17,733.57x` speedup) on a **5,00,000-product** catalog benchmark.
