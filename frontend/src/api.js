const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

function friendlyError(err) {
  if (err instanceof TypeError && /fetch/i.test(err.message)) {
    return "Can't reach the CartBundle API. Make sure the FastAPI backend is running at " + API_BASE + ".";
  }
  return err?.message || "Something went wrong. Please try again.";
}

async function parseResponse(res) {
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const detail =
      (data && typeof data === "object" && (data.detail || data.message || data.error)) ||
      (typeof data === "string" && data) ||
      `Request failed (${res.status})`;
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  return data;
}

export async function findMatch({ target, algorithm, catalogSize, mode = "generated" }) {
  try {
    const res = await fetch(
      `${API_BASE}/match?target=${encodeURIComponent(target)}&mode=${encodeURIComponent(mode)}&n=${encodeURIComponent(catalogSize)}`,
    );
    const data = await parseResponse(res);
    const selected = (data && data[algorithm]) || {};
    return {
      algorithm,
      found: selected.found,
      pair: selected.pair,
      total: selected.total,
      comparisons: selected.comparisons,
      time_ms: selected.time_ms,
      message: selected.message,
      target: data.target,
      catalog_size: data.catalog_size,
      mode: data.mode,
      agreed: data.agreed,
      memory_kb: null,
    };
  } catch (err) {
    throw new Error(friendlyError(err));
  }
}

export async function fetchBenchmarks() {
  try {
    const res = await fetch(`${API_BASE}/benchmark/sample`);
    return await parseResponse(res);
  } catch (err) {
    throw new Error(friendlyError(err));
  }
}

export async function checkHealth() {
  try {
    const res = await fetch(`${API_BASE}/benchmark/sample`, { method: "GET" });
    return res.ok;
  } catch {
    return false;
  }
}

export { API_BASE };
