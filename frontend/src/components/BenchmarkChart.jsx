import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from "recharts";
import { fetchBenchmarks } from "../api";

function formatCatalogSize(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return v;
  if (n >= 1000000) return (n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1) + "M";
  if (n >= 1000) return (n / 1000).toFixed(n % 1000 === 0 ? 0 : 1) + "K";
  return String(n);
}

function formatMs(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  if (n >= 1000) return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
  if (n >= 10) return n.toLocaleString("en-IN", { maximumFractionDigits: 1 });
  return n.toLocaleString("en-IN", { maximumFractionDigits: 3 });
}

function formatKB(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  if (n >= 1000) return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
  return n.toLocaleString("en-IN", { maximumFractionDigits: 1 });
}

function normalizeBenchmarks(raw) {
  // Accepts either:
  // 1) [{ catalog_size, two_pointer_ms, naive_ms, two_pointer_kb, naive_kb }, ...]
  // 2) [{ catalog_size, algorithm, execution_time_ms, memory_kb }, ...]
  // 3) { results: [...] } / { benchmarks: [...] }
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.results)
    ? raw.results
    : Array.isArray(raw?.benchmarks)
    ? raw.benchmarks
    : Array.isArray(raw?.data)
    ? raw.data
    : [];

  if (list.length === 0) return [];

  const hasWideShape = list.some(
    (r) => r && ("two_pointer_ms" in r || "naive_ms" in r || "two_pointer_kb" in r || "naive_kb" in r)
  );

  if (hasWideShape) {
    return list
      .map((r) => ({
        catalog_size: Number(r.catalog_size ?? r.size ?? r.n ?? r.items),
        two_pointer_ms: toNum(r.two_pointer_ms ?? r.twoPointerMs ?? r.two_pointer_time_ms ?? r.tp_ms),
        naive_ms: toNum(r.naive_ms ?? r.naiveMs ?? r.naive_time_ms ?? r.bruteforce_ms),
        two_pointer_kb: toNum(r.two_pointer_kb ?? r.twoPointerKb ?? r.two_pointer_memory_kb ?? r.tp_kb),
        naive_kb: toNum(r.naive_kb ?? r.naiveKb ?? r.naive_memory_kb ?? r.bruteforce_kb),
      }))
      .filter((r) => Number.isFinite(r.catalog_size))
      .sort((a, b) => a.catalog_size - b.catalog_size);
  }

  // Long shape: group by catalog_size
  const map = new Map();
  for (const r of list) {
    const size = Number(r.catalog_size ?? r.size ?? r.n ?? r.items);
    if (!Number.isFinite(size)) continue;
    if (!map.has(size)) map.set(size, { catalog_size: size });
    const row = map.get(size);
    const algo = String(r.algorithm || r.algo || "").toLowerCase();
    const ms = toNum(r.execution_time_ms ?? r.time_ms ?? r.latency_ms ?? r.ms);
    const kb = toNum(r.memory_kb ?? r.peak_memory_kb ?? r.memory_usage_kb ?? r.kb);
    if (algo.includes("two")) {
      if (ms != null) row.two_pointer_ms = ms;
      if (kb != null) row.two_pointer_kb = kb;
    } else if (algo.includes("naive") || algo.includes("brute")) {
      if (ms != null) row.naive_ms = ms;
      if (kb != null) row.naive_kb = kb;
    } else {
      // unknown algo label: try to place into empty slots
      if (ms != null) {
        if (row.two_pointer_ms == null) row.two_pointer_ms = ms;
        else if (row.naive_ms == null) row.naive_ms = ms;
      }
      if (kb != null) {
        if (row.two_pointer_kb == null) row.two_pointer_kb = kb;
        else if (row.naive_kb == null) row.naive_kb = kb;
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => a.catalog_size - b.catalog_size);
}

function toNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function CustomTooltip({ active, payload, label, mode }) {
  if (!active || !payload || payload.length === 0) return null;
  const tp = payload.find((p) => p.dataKey === (mode === "runtime" ? "two_pointer_ms" : "two_pointer_kb"));
  const nv = payload.find((p) => p.dataKey === (mode === "runtime" ? "naive_ms" : "naive_kb"));
  const tpVal = tp?.value;
  const nvVal = nv?.value;
  const unit = mode === "runtime" ? "ms" : "KB";
  const fmt = mode === "runtime" ? formatMs : formatKB;
  let ratio = null;
  if (Number.isFinite(Number(tpVal)) && Number(tpVal) > 0 && Number.isFinite(Number(nvVal))) {
    ratio = Number(nvVal) / Number(tpVal);
  }

  return (
    <div className="chart-tooltip">
      <p className="chart-tooltip-title">{Number(label).toLocaleString("en-IN")} items</p>
      <div className="chart-tooltip-rows">
        <div className="chart-tooltip-row">
          <span className="chart-tooltip-name"><span className="tooltip-dot dot-emerald" />Two-Pointer</span>
          <span className="chart-tooltip-value mono">{tpVal == null ? "—" : `${fmt(tpVal)} ${unit}`}</span>
        </div>
        <div className="chart-tooltip-row">
          <span className="chart-tooltip-name"><span className="tooltip-dot dot-rose" />Naive Brute Force</span>
          <span className="chart-tooltip-value mono">{nvVal == null ? "—" : `${fmt(nvVal)} ${unit}`}</span>
        </div>
      </div>
      {ratio != null && (
        <div className="chart-tooltip-ratio">
          <span className="chart-tooltip-ratio-label">Speedup</span>
          <span className="chart-tooltip-ratio-value mono">
            {ratio >= 10 ? ratio.toLocaleString("en-IN", { maximumFractionDigits: 0 }) : ratio.toLocaleString("en-IN", { maximumFractionDigits: 1 })}x faster
          </span>
        </div>
      )}
    </div>
  );
}

export default function BenchmarkChart() {
  const [mode, setMode] = useState("runtime"); // runtime | memory
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const raw = await fetchBenchmarks();
      const normalized = normalizeBenchmarks(raw);
      setData(normalized);
    } catch (err) {
      setError(err.message || "Could not load benchmarks.");
      setData([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const raw = await fetchBenchmarks();
        const normalized = normalizeBenchmarks(raw);
        if (active) {
          setData(normalized);
          setLoading(false);
        }
      } catch (err) {
        if (active) {
          setError(err.message || "Could not load benchmarks.");
          setData([]);
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const chartConfig = useMemo(() => {
    if (mode === "runtime") {
      return {
        tpKey: "two_pointer_ms",
        nvKey: "naive_ms",
        yLabel: "Execution time (ms)",
        unit: "ms",
        formatter: formatMs,
      };
    }
    return {
      tpKey: "two_pointer_kb",
      nvKey: "naive_kb",
      yLabel: "Peak memory (KB)",
      unit: "KB",
      formatter: formatKB,
    };
  }, [mode]);

  const hasData = data.length > 0 && data.some((d) => d[chartConfig.tpKey] != null || d[chartConfig.nvKey] != null);

  return (
    <section className="card chart-card">
      <div className="card-header chart-header">
        <div>
          <p className="eyebrow">Performance benchmarks</p>
          <h2 className="card-title">How the algorithms scale</h2>
          <p className="card-subtitle">
            Compare runtime and memory as catalog size grows. Two-Pointer stays linear while naive brute force grows quadratically.
          </p>
        </div>
        <div className="chart-controls">
          <div className="segmented segmented-small" role="radiogroup" aria-label="Benchmark metric">
            <button
              type="button"
              role="radio"
              aria-checked={mode === "runtime"}
              className={`segment segment-small ${mode === "runtime" ? "segment-active segment-indigo" : ""}`}
              onClick={() => setMode("runtime")}
            >
              <span className="segment-name">Runtime</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={mode === "memory"}
              className={`segment segment-small ${mode === "memory" ? "segment-active segment-indigo" : ""}`}
              onClick={() => setMode("memory")}
            >
              <span className="segment-name">Memory</span>
            </button>
          </div>
        </div>
      </div>

      <div className="chart-body">
        <div className="chart-legend-note">
          <span className="legend-item"><span className="legend-swatch legend-swatch-emerald" />Two-Pointer <span className="mono legend-complexity">O(n)</span></span>
          <span className="legend-item"><span className="legend-swatch legend-swatch-rose" />Naive Brute Force <span className="mono legend-complexity">O(n²)</span></span>
        </div>

        {loading && (
          <div className="chart-skeleton" aria-label="Loading benchmarks">
            <div className="skeleton chart-skeleton-area" />
            <div className="chart-skeleton-axis">
              <span className="skeleton skeleton-tick" />
              <span className="skeleton skeleton-tick" />
              <span className="skeleton skeleton-tick" />
              <span className="skeleton skeleton-tick" />
              <span className="skeleton skeleton-tick" />
            </div>
          </div>
        )}

        {!loading && (error || !hasData) && (
          <div className="chart-empty">
            <div className="chart-empty-icon" aria-hidden="true">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                <path d="M4 19h16M7 16V9m5 7V5m5 11v-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
              </svg>
            </div>
            <h3 className="chart-empty-title">{error ? "Benchmarks unavailable" : "No benchmark data yet"}</h3>
            <p className="chart-empty-text">
              {error
                ? error
                : "Run the backend benchmark endpoint to populate this chart. Once data is available, you’ll see how each algorithm scales."}
            </p>
            <button type="button" className="btn-secondary" onClick={load}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              Retry
            </button>
          </div>
        )}

        {!loading && !error && hasData && (
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={data} margin={{ top: 10, right: 20, left: 8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="4 4" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="catalog_size"
                  tickFormatter={formatCatalogSize}
                  tick={{ fontSize: 12, fill: "#64748B", fontFamily: "Inter, sans-serif" }}
                  axisLine={{ stroke: "#E2E8F0" }}
                  tickLine={false}
                  label={{ value: "Catalog size (items)", position: "insideBottom", offset: -2, fill: "#64748B", fontSize: 12 }}
                />
                <YAxis
                  tickFormatter={chartConfig.formatter}
                  tick={{ fontSize: 12, fill: "#64748B", fontFamily: "JetBrains Mono, monospace" }}
                  axisLine={false}
                  tickLine={false}
                  width={72}
                  label={{ value: chartConfig.yLabel, angle: -90, position: "insideLeft", offset: 10, fill: "#64748B", fontSize: 12, style: { textAnchor: "middle" } }}
                />
                <Tooltip content={<CustomTooltip mode={mode} />} cursor={{ stroke: "#CBD5E1", strokeDasharray: "4 4" }} />
                <Legend content={() => null} />
                <Line
                  type="monotone"
                  dataKey={chartConfig.tpKey}
                  name="Two-Pointer"
                  stroke="#059669"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: "#059669", strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: "#059669", stroke: "#ECFDF5", strokeWidth: 3 }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey={chartConfig.nvKey}
                  name="Naive Brute Force"
                  stroke="#E11D48"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: "#E11D48", strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: "#E11D48", stroke: "#FFF1F2", strokeWidth: 3 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
}
