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
import fallbackReport from "../data/sample-report.json";

function formatCatalogSize(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return v;
  if (n >= 1000000) return (n / 1000000).toFixed(n % 1000000 === 0 ? 0 : 1) + "M";
  if (n >= 1000) return (n / 1000).toFixed(n % 1000 === 0 ? 0 : 1) + "K";
  return String(n);
}

function formatMs(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "-";
  if (n >= 1000) return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
  if (n >= 10) return n.toLocaleString("en-IN", { maximumFractionDigits: 1 });
  return n.toLocaleString("en-IN", { maximumFractionDigits: 3 });
}

function formatComparisons(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "-";
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

function formatAxisComparisons(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "-";
  if (n >= 1000) return n.toLocaleString("en-IN", { notation: "compact", maximumFractionDigits: 1 });
  return formatComparisons(n);
}

function toNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function formatExact(v, maximumFractionDigits) {
  const n = toNum(v);
  if (n == null) return "-";
  return n.toLocaleString("en-IN", { maximumFractionDigits });
}

function reductionPercent(naive, tp) {
  const n = toNum(naive);
  const t = toNum(tp);
  if (n == null || t == null || n <= 0) return null;
  return ((n - t) / n) * 100;
}

function speedupRatio(naiveTime, tpTime) {
  const n = toNum(naiveTime);
  const t = toNum(tpTime);
  if (n == null || t == null || n <= 0 || t <= 0) return null;
  return n / t;
}

function formatCompactSpeedup(ratio) {
  if (ratio == null) return "-";
  return (
    ratio.toLocaleString("en-IN", { maximumFractionDigits: ratio >= 10 ? 0 : 1 }) + "x faster"
  );
}

function normalizeBenchmarks(raw) {
  const list = Array.isArray(raw?.results) ? raw.results : [];
  return list
    .filter((r) => r && (r.scenario === "hit" || r.scenario === "miss"))
    .map((r) => ({
      catalog_size: toNum(r.n),
      scenario: r.scenario,
      two_pointer_ms: toNum(r.tp_time_ms),
      naive_ms: toNum(r.naive_time_ms),
      two_pointer_comparisons: toNum(r.tp_comparisons),
      naive_comparisons: toNum(r.naive_comparisons),
      tp_peak_mb: toNum(r.tp_peak_mb),
      naive_projected: Boolean(r.naive_projected),
    }))
    .filter((r) => r.catalog_size != null)
    .sort((a, b) => a.catalog_size - b.catalog_size || (a.scenario === "hit" ? -1 : 1));
}

async function loadBenchmarkReport() {
  const fallbackRows = normalizeBenchmarks(fallbackReport);
  const fallbackRuns = Number(fallbackReport?.runs_per_case) || 5;
  try {
    const raw = await fetchBenchmarks();
    const rows = normalizeBenchmarks(raw);
    if (rows.length > 0) {
      return {
        rows,
        runsPerCase: Number(raw?.runs_per_case) || fallbackRuns,
        fallback: false,
        error: null,
      };
    }
    return {
      rows: fallbackRows,
      runsPerCase: fallbackRuns,
      fallback: true,
      error: "Benchmark API returned no results — showing the bundled sample report.",
    };
  } catch (err) {
    return {
      rows: fallbackRows,
      runsPerCase: fallbackRuns,
      fallback: true,
      error: err.message || "Could not load benchmarks.",
    };
  }
}

function CustomTooltip({ active, payload, label, metric, scenario }) {
  if (!active || !payload || payload.length === 0) return null;
  const isRuntime = metric === "runtime";
  const tpKey = isRuntime ? "two_pointer_ms" : "two_pointer_comparisons";
  const nvKey = isRuntime ? "naive_ms" : "naive_comparisons";
  const row = payload[0]?.payload || {};
  const tp = payload.find((p) => p.dataKey === tpKey);
  const nv = payload.find((p) => p.dataKey === nvKey);
  const tpVal = tp?.value ?? row[tpKey];
  const nvVal = nv?.value ?? row[nvKey];
  const unit = isRuntime ? " ms" : "";
  const fmt = isRuntime ? formatMs : formatComparisons;
  const metricReduction = reductionPercent(nvVal, tpVal);
  const speedup = speedupRatio(row.naive_ms, row.two_pointer_ms);

  return (
    <div className="chart-tooltip" style={{ minWidth: 320 }}>
      <p className="chart-tooltip-title">
        Catalog Size (N): <span className="mono">{Number(label).toLocaleString("en-IN")}</span>
        {(scenario === "hit" || scenario === "miss") && (
          <span style={{ marginLeft: 8, color: "#64748B", fontWeight: 500 }}>
            ({scenario === "hit" ? "Hit" : "Miss"})
          </span>
        )}
      </p>
      <div className="chart-tooltip-rows">
        <div className="chart-tooltip-row">
          <span className="chart-tooltip-name">
            <span className="tooltip-dot dot-rose" />Naive Brute Force
          </span>
          <span className="chart-tooltip-value mono">{nvVal == null ? "-" : `${fmt(nvVal)}${unit}`}</span>
        </div>
        <div className="chart-tooltip-row">
          <span className="chart-tooltip-name">
            <span className="tooltip-dot dot-emerald" />Two-Pointer
          </span>
          <span className="chart-tooltip-value mono">{tpVal == null ? "-" : `${fmt(tpVal)}${unit}`}</span>
        </div>
      </div>
      {metricReduction != null && (
        <div className="chart-tooltip-ratio">
          <span className="chart-tooltip-ratio-label">Difference / Reduction</span>
          <span className="chart-tooltip-ratio-value mono" style={{ whiteSpace: "nowrap" }}>
            {metricReduction.toFixed(2)}% fewer {isRuntime ? "time" : "comparisons"}
          </span>
        </div>
      )}
      {speedup != null && (
        <div className="chart-tooltip-ratio" style={{ marginTop: 6, paddingTop: 8 }}>
          <span className="chart-tooltip-ratio-label">Speedup</span>
          <span className="chart-tooltip-ratio-value mono" style={{ whiteSpace: "nowrap" }}>
            {formatCompactSpeedup(speedup)}
          </span>
        </div>
      )}
    </div>
  );
}

const thStyle = {
  padding: "11px 12px",
  textAlign: "left",
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  color: "#64748B",
  background: "#F8FAFC",
  borderBottom: "1px solid #E2E8F0",
  whiteSpace: "nowrap",
};
const numThStyle = { ...thStyle, textAlign: "right" };
const tdStyle = {
  padding: "11px 12px",
  borderBottom: "1px solid #EDF2F7",
  color: "#334155",
  whiteSpace: "nowrap",
};
const numTdStyle = { ...tdStyle, textAlign: "right" };

function BenchmarkSummaryTable({ rows, runsPerCase }) {
  return (
    <div className="chart-summary" style={{ marginTop: 28, paddingTop: 24, borderTop: "1px solid #EDF2F7" }}>
      <h3 className="card-title" style={{ fontSize: 16, marginBottom: 8 }}>
        Exact benchmark numbers
      </h3>
      <p style={{ fontSize: 12.5, lineHeight: 1.65, color: "#64748B", marginBottom: 14 }}>
        All results are {runsPerCase}-run averages. For N &gt; 10,000, Naive comparisons are computed
        analytically while Naive time is projected from measured N = 10,000 throughput (
        <span className="mono">naive_projected: true</span>). Two-Pointer runtime and peak memory are
        measured at every size.
      </p>
      <div style={{ overflowX: "auto", border: "1px solid #E2E8F0", borderRadius: 10, background: "#FFFFFF" }}>
        <table style={{ width: "100%", minWidth: 1120, borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr>
              <th style={thStyle}>Catalog Size (N)</th>
              <th style={thStyle}>Scenario</th>
              <th style={numThStyle}>Naive Comparisons</th>
              <th style={numThStyle}>Two-Pointer Comparisons</th>
              <th style={numThStyle}>Comparison Reduction</th>
              <th style={numThStyle}>Naive Time (ms)</th>
              <th style={numThStyle}>Two-Pointer Time (ms)</th>
              <th style={numThStyle}>Speedup</th>
              <th style={numThStyle}>TP Peak Memory (MB)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const reduction = reductionPercent(row.naive_comparisons, row.two_pointer_comparisons);
              const speedup = speedupRatio(row.naive_ms, row.two_pointer_ms);
              return (
                <tr key={`${row.catalog_size}-${row.scenario}`}>
                  <td style={{ ...tdStyle, color: "#0F172A", fontWeight: 600 }} className="mono">
                    {formatComparisons(row.catalog_size)}
                  </td>
                  <td style={tdStyle}>
                    <span
                      style={{
                        display: "inline-block",
                        padding: "2px 8px",
                        borderRadius: 999,
                        fontSize: 11,
                        fontWeight: 600,
                        background: row.scenario === "hit" ? "#ECFDF5" : "#F1F5F9",
                        color: row.scenario === "hit" ? "#047857" : "#475569",
                      }}
                    >
                      {row.scenario === "hit" ? "Hit" : "Miss"}
                    </span>
                  </td>
                  <td style={{ ...numTdStyle, color: "#BE123C" }} className="mono">
                    {formatComparisons(row.naive_comparisons)}
                  </td>
                  <td style={{ ...numTdStyle, color: "#047857" }} className="mono">
                    {formatComparisons(row.two_pointer_comparisons)}
                  </td>
                  <td style={{ ...numTdStyle, color: "#047857", fontWeight: 600 }} className="mono">
                    {reduction == null ? "-" : `${reduction.toFixed(4)}%`}
                  </td>
                  <td style={{ ...numTdStyle, color: "#BE123C" }} className="mono">
                    {formatExact(row.naive_ms, 4)}
                  </td>
                  <td style={{ ...numTdStyle, color: "#047857" }} className="mono">
                    {formatExact(row.two_pointer_ms, 4)}
                  </td>
                  <td style={{ ...numTdStyle, color: "#047857", fontWeight: 600 }} className="mono">
                    {speedup == null ? "-" : `${speedup.toFixed(1)}x`}
                  </td>
                  <td style={{ ...numTdStyle, color: "#475569" }} className="mono">
                    {formatExact(row.tp_peak_mb, 6)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function BenchmarkChart() {
  const [metric, setMetric] = useState("runtime"); // runtime | comparisons
  const [scenario, setScenario] = useState("hit"); // hit | miss | all
  const [allRows, setAllRows] = useState([]);
  const [runsPerCase, setRunsPerCase] = useState(Number(fallbackReport?.runs_per_case) || 5);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [usingFallback, setUsingFallback] = useState(false);

  const applyReport = (report) => {
    setAllRows(report.rows);
    setRunsPerCase(report.runsPerCase);
    setUsingFallback(report.fallback);
    setError(report.error);
  };

  const load = async () => {
    setLoading(true);
    applyReport(await loadBenchmarkReport());
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    loadBenchmarkReport().then((report) => {
      if (active) {
        applyReport(report);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const data = useMemo(
    () => (scenario === "all" ? allRows : allRows.filter((r) => r.scenario === scenario)),
    [allRows, scenario],
  );

  const chartConfig = useMemo(() => {
    if (metric === "runtime") {
      return {
        tpKey: "two_pointer_ms",
        nvKey: "naive_ms",
        yLabel: "Execution time (ms)",
        formatter: formatMs,
      };
    }
    return {
      tpKey: "two_pointer_comparisons",
      nvKey: "naive_comparisons",
      yLabel: "Pair comparisons",
      formatter: formatAxisComparisons,
    };
  }, [metric]);

  const hasData = data.length > 0 && data.some((d) => d[chartConfig.tpKey] != null || d[chartConfig.nvKey] != null);

  return (
    <section className="card chart-card">
      <div className="card-header chart-header">
        <div>
          <p className="eyebrow">Performance benchmarks</p>
          <h2 className="card-title">How the algorithms scale</h2>
          <p className="card-subtitle">
            Compare runtime and comparisons as catalog size grows. Two-Pointer stays linear while naive brute force grows quadratically.
          </p>
        </div>
        <div className="chart-controls">
          <div className="segmented segmented-small" role="radiogroup" aria-label="Benchmark metric">
            <button
              type="button"
              role="radio"
              aria-checked={metric === "runtime"}
              className={`segment segment-small ${metric === "runtime" ? "segment-active segment-indigo" : ""}`}
              onClick={() => setMetric("runtime")}
            >
              <span className="segment-name">Runtime</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={metric === "comparisons"}
              className={`segment segment-small ${metric === "comparisons" ? "segment-active segment-indigo" : ""}`}
              onClick={() => setMetric("comparisons")}
            >
              <span className="segment-name">Comparisons</span>
            </button>
          </div>
        </div>
      </div>

      <div className="chart-body">
        <div className="chart-legend-note">
          <span className="legend-item"><span className="legend-swatch legend-swatch-emerald" />Two-Pointer <span className="mono legend-complexity">O(n)</span></span>
          <span className="legend-item"><span className="legend-swatch legend-swatch-rose" />Naive Brute Force <span className="mono legend-complexity">O(n²)</span></span>
          <div className="chip-row" role="radiogroup" aria-label="Benchmark scenario" style={{ marginLeft: "auto" }}>
            {["hit", "miss", "all"].map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={scenario === s}
                className={`chip ${scenario === s ? "chip-active" : ""}`}
                onClick={() => setScenario(s)}
              >
                {s === "all" ? "All" : s === "hit" ? "Hit" : "Miss"}
              </button>
            ))}
          </div>
        </div>

        {usingFallback && hasData && (
          <p style={{ fontSize: 12.5, color: "#B45309", background: "#FFFBEB", border: "1px solid #FEF3C7", borderRadius: 8, padding: "8px 12px", marginBottom: 14 }}>
            Live benchmark API unavailable — showing the bundled sample report. {error}
          </p>
        )}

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

        {!loading && !hasData && (
          <div className="chart-empty">
            <div className="chart-empty-icon" aria-hidden="true">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                <path d="M4 19h16M7 16V9m5 7V5m5 11v-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <h3 className="chart-empty-title">{error ? "Benchmarks unavailable" : "No benchmark data yet"}</h3>
            <p className="chart-empty-text">
              {error
                ? error
                : "Run the backend benchmark endpoint to populate this chart. Once data is available, you'll see how each algorithm scales."}
            </p>
            <button type="button" className="btn-secondary" onClick={load}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              Retry
            </button>
          </div>
        )}

        {!loading && hasData && (
          <>
            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height={320}>
                <LineChart data={data} margin={{ top: 10, right: 24, left: 20, bottom: 28 }}>
                  <CartesianGrid strokeDasharray="4 4" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="catalog_size"
                    tickFormatter={formatCatalogSize}
                    tick={{ fontSize: 12, fill: "#64748B", fontFamily: "Inter, sans-serif", dy: 10 }}
                    axisLine={{ stroke: "#E2E8F0" }}
                    tickLine={false}
                    label={{ value: "Catalog size (items)", position: "insideBottom", offset: -18, fill: "#64748B", fontSize: 12 }}
                  />
                  <YAxis
                    tickFormatter={chartConfig.formatter}
                    tick={{ fontSize: 12, fill: "#64748B", fontFamily: "JetBrains Mono, monospace" }}
                    axisLine={false}
                    tickLine={false}
                    width={72}
                    label={{ value: chartConfig.yLabel, angle: -90, position: "insideLeft", offset: 10, fill: "#64748B", fontSize: 12, style: { textAnchor: "middle" } }}
                  />
                  <Tooltip
                    content={<CustomTooltip metric={metric} scenario={scenario} />}
                    cursor={{ stroke: "#CBD5E1", strokeDasharray: "4 4" }}
                  />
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
            <BenchmarkSummaryTable rows={data} runsPerCase={runsPerCase} />
          </>
        )}
      </div>
    </section>
  );
}
