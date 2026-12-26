function formatINR(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function formatMs(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  if (n < 0.01) return "<0.01";
  return n.toLocaleString("en-IN", { maximumFractionDigits: 3, minimumFractionDigits: 2 });
}

function formatKB(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

function AlgoBadge({ algorithm }) {
  const isTP = algorithm === "two_pointer" || algorithm === "two-pointer" || algorithm === "Two-Pointer";
  const label = isTP ? "Two-Pointer O(n)" : "Naive Brute Force O(n²)";
  return (
    <span className={`algo-badge ${isTP ? "algo-badge-emerald" : "algo-badge-rose"}`}>
      <span className={`algo-badge-dot ${isTP ? "dot-emerald" : "dot-rose"}`} aria-hidden="true" />
      {label}
    </span>
  );
}

function MetricCard({ label, value, unit, accent }) {
  return (
    <div className="metric-card">
      <div className="metric-label">
        <span className={`metric-accent metric-accent-${accent}`} aria-hidden="true" />
        {label}
      </div>
      <div className="metric-value mono">
        {value}
        <span className="metric-unit">{unit}</span>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="result-empty">
      <div className="result-empty-icon" aria-hidden="true">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <path d="M20 7 10.5 16.5 6 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M7 7.5V6a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-1.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
          <path d="M3 13.5V18a2 2 0 0 0 2 2h4.5a2 2 0 0 0 2-2v-4.5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2Z" stroke="currentColor" strokeWidth="1.8"/>
        </svg>
      </div>
      <h3 className="result-empty-title">Ready to find a bundle</h3>
      <p className="result-empty-text">
        Enter a voucher target and pick an algorithm. We’ll search the catalog for two items that add up to the exact amount and show you the match, runtime, and memory used.
      </p>
      <div className="result-empty-points">
        <span className="empty-point"><span className="empty-point-dot dot-emerald" />Exact pair match</span>
        <span className="empty-point"><span className="empty-point-dot dot-indigo" />Live latency</span>
        <span className="empty-point"><span className="empty-point-dot dot-slate" />Peak memory</span>
      </div>
    </div>
  );
}

function normalizePair(result) {
  // Supports a few plausible backend shapes.
  const pair =
    result?.pair ||
    result?.items ||
    result?.bundle ||
    result?.match ||
    (result?.item1 && result?.item2 ? [result.item1, result.item2] : null);

  if (!Array.isArray(pair) || pair.length < 2) return null;

  return pair.slice(0, 2).map((item, idx) => {
    if (item && typeof item === "object") {
      const price = item.price ?? item.amount ?? item.value ?? item.cost;
      return {
        name: item.name || item.title || item.product_name || `Catalog item ${idx + 1}`,
        category: item.category || item.brand || item.type || item.sku || item.id || null,
        price: price,
      };
    }
    // primitive number
    return {
      name: `Catalog item ${idx + 1}`,
      category: null,
      price: item,
    };
  });
}

function getTotal(result, pair) {
  const explicit = result?.total ?? result?.sum ?? result?.bundle_total ?? result?.target_matched;
  if (explicit != null && Number.isFinite(Number(explicit))) return Number(explicit);
  if (pair && pair.length === 2) {
    const a = Number(pair[0].price);
    const b = Number(pair[1].price);
    if (Number.isFinite(a) && Number.isFinite(b)) return a + b;
  }
  return null;
}

export default function MatchResult({ result, error, loading, searchedTarget }) {
  return (
    <div className="card result-card">
      <div className="card-header card-header-row">
        <div>
          <p className="eyebrow">Match result</p>
          <h2 className="card-title">Bundle details</h2>
          <p className="card-subtitle">The exact pair found for your voucher target, with performance metrics.</p>
        </div>
        {result?.algorithm && <AlgoBadge algorithm={result.algorithm} />}
      </div>

      <div className="result-body">
        {error && (
          <div className="error-banner" role="alert">
            <div className="error-banner-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 8v5m0 3h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </div>
            <div>
              <p className="error-banner-title">Couldn't complete the search</p>
              <p className="error-banner-msg">{error}</p>
            </div>
          </div>
        )}

        {loading && (
          <div className="result-loading" aria-live="polite">
            <div className="result-loading-top">
              <span className="spinner spinner-indigo" aria-hidden="true" />
              <div>
                <p className="result-loading-title">Searching for an exact bundle…</p>
                <p className="result-loading-text">Comparing catalog items against your target. Large naive runs can take a moment.</p>
              </div>
            </div>
            <div className="skeleton-rows" aria-hidden="true">
              <div className="skeleton skeleton-row" />
              <div className="skeleton skeleton-row" />
              <div className="skeleton skeleton-row skeleton-row-short" />
            </div>
          </div>
        )}

        {!loading && !error && !result && <EmptyState />}

        {!loading && !error && result && (() => {
          const pair = normalizePair(result);
          const found = result.found === true || (result.found !== false && !!pair);
          const total = getTotal(result, pair);
          const target = result.target ?? searchedTarget;
          const execMs = result.execution_time_ms ?? result.time_ms ?? result.execution_time ?? result.latency_ms;
          const memKb = result.memory_kb ?? result.peak_memory_kb ?? result.memory_usage_kb ?? result.peak_memory;

          return (
            <div className="result-content">
              <div className={`status-banner ${found ? "status-banner-success" : "status-banner-neutral"}`}>
                <div className={`status-icon ${found ? "status-icon-success" : "status-icon-neutral"}`} aria-hidden="true">
                  {found ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M20 7 9 18l-5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M5 12h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
                  )}
                </div>
                <div className="status-banner-text">
                  <p className="status-title">{found ? "Exact Bundle Match Found" : "No Exact Pair Found"}</p>
                  <p className="status-sub">
                    {found
                      ? `Two items sum to exactly ${formatINR(target)}.`
                      : `No two items in this catalog sum to exactly ${formatINR(target)}.`}
                  </p>
                </div>
                {found && <span className="status-pill status-pill-success">Match</span>}
              </div>

              {found && pair && (
                <div className="receipt">
                  <div className="receipt-head">
                    <span>Item</span>
                    <span className="receipt-head-right">Price</span>
                  </div>
                  <ul className="receipt-items">
                    {pair.map((item, i) => (
                      <li className="receipt-item" key={i}>
                        <div className="receipt-item-left">
                          <div className="receipt-item-icon" aria-hidden="true">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M20 7 10.5 16.5 6 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
                          </div>
                          <div className="receipt-item-meta">
                            <span className="receipt-item-name">{item.name}</span>
                            {item.category && <span className="receipt-item-tag">{String(item.category)}</span>}
                          </div>
                        </div>
                        <span className="receipt-item-price mono">{formatINR(item.price)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="receipt-total">
                    <div className="receipt-total-left">
                      <span className="receipt-total-label">Bundle total</span>
                      <span className="receipt-total-note">Exact match to target</span>
                    </div>
                    <span className="receipt-total-value mono">{formatINR(total ?? target)}</span>
                  </div>
                </div>
              )}

              {!found && (
                <div className="no-match-hint">
                  <p className="no-match-hint-title">Try a different target</p>
                  <p className="no-match-hint-text">
                    Exact matching means the two prices must add up to <span className="mono">{formatINR(target)}</span> with no remainder. Try a nearby preset or a different catalog size.
                  </p>
                </div>
              )}

              <div className="metrics-grid">
                <MetricCard label="Execution time" value={formatMs(execMs)} unit="ms" accent="indigo" />
                <MetricCard label="Peak memory" value={formatKB(memKb)} unit="KB" accent="slate" />
              </div>

              <div className="result-meta">
                <span className="result-meta-item">
                  <span className="result-meta-label">Target</span>
                  <span className="mono">{formatINR(target)}</span>
                </span>
                {result.catalog_size != null && (
                  <span className="result-meta-item">
                    <span className="result-meta-label">Catalog</span>
                    <span className="mono">{Number(result.catalog_size).toLocaleString("en-IN")} items</span>
                  </span>
                )}
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
