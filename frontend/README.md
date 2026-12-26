# CartBundle — Frontend

The web interface for **CartBundle**, a checkout voucher bundle matcher that finds two distinct products whose prices sum exactly to a target voucher value. Built with **React**, **Vite**, and **Recharts**, it talks to the FastAPI backend to run live voucher matches and visualize algorithm benchmark comparisons (Two-Pointer `O(n)` vs. Naive Brute Force `O(n²)`).

## Features

- **Voucher Bundle Matcher** — Enter a target voucher amount, pick an algorithm, and choose a catalog source (20-item demo catalog or generated catalog of 100–10,000 items). Results show the matched pair, exact total, execution time, and number of pair comparisons.
- **Benchmark Dashboard** — Interactive Recharts line chart comparing runtime and pair comparisons across catalog sizes up to 500,000 items, with Hit / Miss / All scenario filters, hover tooltips showing reduction and speedup, and an exact-numbers summary table.
- **Sample Benchmark Fallback** — `src/data/sample-report.json` ships with the app so the charts and table remain usable when the benchmark API is unavailable (e.g. during a cold backend start).
- **API Status Indicator** — Periodically probes the backend and displays `Checking API`, `API online`, or `API offline` in the top bar.

## Tech Stack

- **Framework:** React 19 + Vite 8
- **Charts:** Recharts 3
- **API Client:** Native `fetch` wrapper in `src/api.js`
- **Linting:** Oxlint
- **Fonts:** Inter and JetBrains Mono (loaded via Google Fonts in `index.html`)
- **Backend API:** FastAPI, hosted at `https://cartbundle.onrender.com`

## Getting Started

Requires Node.js and npm. From the `frontend/` directory:

```bash
npm install
```

Create a `.env` file to point at the backend (`.env` is gitignored):

```env
VITE_API_URL=https://cartbundle.onrender.com
```

If `VITE_API_URL` is omitted, the client defaults to `http://localhost:8000` for local FastAPI development.

```bash
npm run dev      # Start the Vite dev server
npm run build    # Production build into dist/
npm run preview  # Preview the production build
npm run lint     # Run Oxlint
```

## Project Structure

```text
frontend/
├── public/
│   ├── favicon.svg
│   └── icons.svg
├── src/
│   ├── components/
│   │   ├── BenchmarkChart.jsx   # Recharts comparison chart + exact-numbers table
│   │   ├── MatchResult.jsx      # Matched product pair, status, and performance metrics
│   │   └── VoucherForm.jsx      # Target, algorithm, catalog source, and size controls
│   ├── data/
│   │   └── sample-report.json   # Bundled sample benchmark dataset
│   ├── api.js                   # Backend client (GET /match, GET /benchmark/sample)
│   ├── App.jsx                  # Main layout and search state
│   ├── index.css                # Design system and global styles
│   └── main.jsx                 # React entry point
├── index.html
├── package.json
└── vite.config.js
```

## API Contract

`src/api.js` reads `import.meta.env.VITE_API_URL` (trailing slash stripped) and uses two endpoints:

### `GET /match?target=<amount>&mode=<demo|generated>&n=<catalog_size>`

Runs both algorithms on the catalog and checks whether they agree. The UI selects the chosen algorithm (`two_pointer` or `naive`) from the response:

```json
{
  "target": 2500,
  "catalog_size": 1000,
  "mode": "generated",
  "agreed": true,
  "two_pointer": {
    "found": true,
    "pair": [{ "name": "Item A", "price": 1000 }, { "name": "Item B", "price": 1500 }],
    "total": 2500,
    "comparisons": 368,
    "time_ms": 0.85,
    "message": "Match found"
  },
  "naive": { "...": "same shape" }
}
```

### `GET /benchmark/sample`

Returns averaged benchmark runs used by the dashboard; also used as the health probe:

```json
{
  "generated_at": "2026-12-26",
  "runs_per_case": 5,
  "results": [
    {
      "n": 1000,
      "scenario": "hit",
      "naive_comparisons": 20891.6,
      "tp_comparisons": 368.4,
      "naive_time_ms": 5.2355,
      "tp_time_ms": 0.8502,
      "tp_peak_mb": 0.000449,
      "agreed": true,
      "naive_projected": false
    }
  ]
}
```

For catalog sizes above 10,000, the backend projects Naive runtime and computes Naive comparisons analytically (`naive_projected: true`), while Two-Pointer runtime and peak memory are measured at every size. If this endpoint fails or returns no rows, the dashboard automatically falls back to `src/data/sample-report.json` and shows a notice.
