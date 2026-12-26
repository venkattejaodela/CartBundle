import { useEffect, useState } from "react";
import "./index.css";
import VoucherForm from "./components/VoucherForm";
import MatchResult from "./components/MatchResult";
import BenchmarkChart from "./components/BenchmarkChart";
import { findMatch, checkHealth, API_BASE } from "./api";

function LogoMark() {
  return (
    <div className="logo-mark" aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path d="M6 7.5V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-1.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
        <path d="M4 13.5V18a2 2 0 0 0 2 2h4.5a2 2 0 0 0 2-2v-4.5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2Z" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.7"/>
        <path d="m7 15.25 1.6 1.6L11.5 14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </div>
  );
}

export default function App() {
  const [target, setTarget] = useState("2500");
  const [algorithm, setAlgorithm] = useState("two_pointer");
  const [mode, setMode] = useState("generated");
  const [catalogSize, setCatalogSize] = useState(1000);

  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [searchedTarget, setSearchedTarget] = useState(null);

  const [apiStatus, setApiStatus] = useState("checking"); // checking | online | offline

  useEffect(() => {
    let mounted = true;
    const probe = async () => {
      const ok = await checkHealth();
      if (mounted) setApiStatus(ok ? "online" : "offline");
    };
    probe();
    const id = setInterval(probe, 30000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  const handleSubmit = async () => {
    const numericTarget = Number(target);
    if (!Number.isFinite(numericTarget) || numericTarget <= 0) {
      setError("Enter a valid voucher target amount greater than zero.");
      setResult(null);
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    setSearchedTarget(numericTarget);
    try {
      const data = await findMatch({
        target: numericTarget,
        algorithm,
        catalogSize: mode === "demo" ? 20 : catalogSize,
        mode,
      });
      setResult(data);
      setApiStatus("online");
    } catch (err) {
      setError(err.message || "Something went wrong.");
      // If it's a network error, mark offline
      if (/Can't reach/i.test(err.message || "")) setApiStatus("offline");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="container topbar-inner">
          <div className="brand">
            <LogoMark />
            <div className="brand-name-wrap">
              <span className="brand-name">CartBundle</span>
              <span className="brand-badge">Voucher Engine</span>
            </div>
          </div>

          <div className="topbar-right">
            <div className="topbar-subtitle">
              <span className="topbar-subtitle-pill mono">Two-Pointer</span>
              <span className="topbar-subtitle-vs">vs</span>
              <span className="topbar-subtitle-pill mono">Naive</span>
            </div>
            <div className="api-status" title={`API base: ${API_BASE}`}>
              <span className={`status-dot status-dot-${apiStatus}`} aria-hidden="true" />
              <span className="api-status-label">
                {apiStatus === "checking" ? "Checking API" : apiStatus === "online" ? "API online" : "API offline"}
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="main">
        <div className="container">
          <section className="hero">
            <div className="hero-copy">
              <p className="eyebrow hero-eyebrow">
                <span className="eyebrow-dot" aria-hidden="true" />
                Algorithm-aware bundle matching
              </p>
              <h1 className="hero-title">
                Exact voucher bundle matching <span className="hero-title-accent">at scale.</span>
              </h1>
              <p className="hero-lead">
                Find two catalog items that hit a voucher target exactly. Compare a linear Two-Pointer scan against a naive brute-force baseline on catalogs up to 500,000 items.
              </p>
            </div>
            <div className="hero-pills" aria-label="Key capabilities">
              <div className="kpi-pill">
                <span className="kpi-pill-icon kpi-pill-icon-indigo" aria-hidden="true">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M4 7h16M4 12h16M4 17h10" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>
                </span>
                <span className="kpi-pill-text">
                  <span className="kpi-pill-label">Catalog scale</span>
                  <span className="kpi-pill-value">Up to <span className="mono">500K</span> items</span>
                </span>
              </div>
              <div className="kpi-pill">
                <span className="kpi-pill-icon kpi-pill-icon-emerald" aria-hidden="true">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M13 10V3L4 14h7v7l9-11h-7Z" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
                </span>
                <span className="kpi-pill-text">
                  <span className="kpi-pill-label">Complexity</span>
                  <span className="kpi-pill-value"><span className="mono">O(n)</span> vs <span className="mono">O(n²)</span></span>
                </span>
              </div>
              <div className="kpi-pill">
                <span className="kpi-pill-icon kpi-pill-icon-slate" aria-hidden="true">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 6v6l4 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
                </span>
                <span className="kpi-pill-text">
                  <span className="kpi-pill-label">Measured live</span>
                  <span className="kpi-pill-value">Latency &amp; memory</span>
                </span>
              </div>
            </div>
          </section>

          <section className="workspace-grid">
            <VoucherForm
              target={target}
              setTarget={setTarget}
              algorithm={algorithm}
              setAlgorithm={setAlgorithm}
              mode={mode}
              setMode={setMode}
              catalogSize={catalogSize}
              setCatalogSize={setCatalogSize}
              onSubmit={handleSubmit}
              loading={loading}
            />
            <MatchResult
              result={result}
              error={error}
              loading={loading}
              searchedTarget={searchedTarget}
            />
          </section>

          <BenchmarkChart />
        </div>
      </main>
    </div>
  );
}
