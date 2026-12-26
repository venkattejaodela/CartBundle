const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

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

export async function findMatch({ target, algorithm, catalogSize }) {
  try {
    const res = await fetch(`${API_BASE}/api/match`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        target: Number(target),
        algorithm,
        catalog_size: Number(catalogSize),
      }),
    });
    return await parseResponse(res);
  } catch (err) {
    throw new Error(friendlyError(err));
  }
}

export async function fetchBenchmarks() {
  try {
    const res = await fetch(`${API_BASE}/api/benchmarks`);
    return await parseResponse(res);
  } catch (err) {
    throw new Error(friendlyError(err));
  }
}

export async function checkHealth() {
  try {
    const res = await fetch(`${API_BASE}/api/benchmarks`, { method: "GET" });
    return res.ok;
  } catch {
    return false;
  }
}

export { API_BASE };
