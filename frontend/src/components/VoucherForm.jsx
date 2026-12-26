export default function VoucherForm({
  target,
  setTarget,
  algorithm,
  setAlgorithm,
  catalogSize,
  setCatalogSize,
  onSubmit,
  loading,
}) {
  const presets = [500, 1500, 2500, 5000];
  const catalogOptions = [1000, 10000, 50000, 100000, 500000];
  const showNaiveWarning = algorithm === "naive" && Number(catalogSize) >= 100000;

  return (
    <form
      className="card form-card"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <div className="card-header">
        <div>
          <p className="eyebrow">Bundle configuration</p>
          <h2 className="card-title">Find a voucher match</h2>
          <p className="card-subtitle">
            Pick a target, choose an algorithm, and search the catalog for an exact two-item bundle.
          </p>
        </div>
      </div>

      <div className="form-body">
        <div className="field">
          <div className="field-label-row">
            <label className="field-label" htmlFor="target-input">
              Voucher target
            </label>
            <span className="field-hint">Exact pair sum</span>
          </div>
          <div className="input-affix-wrap">
            <span className="input-affix" aria-hidden="true">₹</span>
            <input
              id="target-input"
              className="input input-with-affix mono"
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              placeholder="2500"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              required
            />
          </div>
          <div className="chip-row" aria-label="Target presets">
            {presets.map((p) => (
              <button
                key={p}
                type="button"
                className={`chip ${Number(target) === p ? "chip-active" : ""}`}
                onClick={() => setTarget(String(p))}
              >
                ₹{p.toLocaleString("en-IN")}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <div className="field-label-row">
            <span className="field-label" id="algo-label">Algorithm</span>
            <span className="field-hint">Comparison strategy</span>
          </div>
          <div className="segmented" role="radiogroup" aria-labelledby="algo-label">
            <button
              type="button"
              role="radio"
              aria-checked={algorithm === "two_pointer"}
              className={`segment ${algorithm === "two_pointer" ? "segment-active segment-emerald" : ""}`}
              onClick={() => setAlgorithm("two_pointer")}
            >
              <span className="segment-indicator segment-indicator-emerald" aria-hidden="true" />
              <span className="segment-text">
                <span className="segment-name">Two-Pointer</span>
                <span className="segment-complexity mono">O(n)</span>
              </span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={algorithm === "naive"}
              className={`segment ${algorithm === "naive" ? "segment-active segment-rose" : ""}`}
              onClick={() => setAlgorithm("naive")}
            >
              <span className="segment-indicator segment-indicator-rose" aria-hidden="true" />
              <span className="segment-text">
                <span className="segment-name">Naive Brute Force</span>
                <span className="segment-complexity mono">O(n²)</span>
              </span>
            </button>
          </div>
          <p className="field-note">
            {algorithm === "two_pointer"
              ? "Scans the sorted catalog from both ends. Ideal for large catalogs."
              : "Checks every possible pair. Useful as a correctness baseline, but costly at scale."}
          </p>
        </div>

        <div className="field">
          <div className="field-label-row">
            <label className="field-label" htmlFor="catalog-size">Catalog size</label>
            <span className="field-hint">Items to search</span>
          </div>
          <div className="select-wrap">
            <select
              id="catalog-size"
              className="input select mono"
              value={catalogSize}
              onChange={(e) => setCatalogSize(Number(e.target.value))}
            >
              {catalogOptions.map((n) => (
                <option key={n} value={n}>
                  {n.toLocaleString("en-IN")} items
                </option>
              ))}
            </select>
            <span className="select-caret" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </span>
          </div>
          {showNaiveWarning && (
            <div className="inline-warning" role="status">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{flexShrink:0}}>
                <path d="M12 8v5m0 3h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <span>
                Naive brute force on <strong className="mono">{Number(catalogSize).toLocaleString("en-IN")}</strong> items may take a long time or time out. Use Two-Pointer for large catalogs.
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="form-footer">
        <button type="submit" className="btn-primary" disabled={loading || !target}>
          {loading ? (
            <>
              <span className="spinner" aria-hidden="true" />
              <span>Searching catalog…</span>
            </>
          ) : (
            <>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
              </svg>
              <span>Find Bundle Match</span>
            </>
          )}
        </button>
        <p className="form-footer-note">
          Searches for two items whose prices sum to exactly <span className="mono">₹{Number(target || 0).toLocaleString("en-IN")}</span>.
        </p>
      </div>
    </form>
  );
}
