import { spinnerRow, errorRow, snapMetaHtml } from "./utils.js";

// Use relative paths so the same build works on localhost AND production.
// The FastAPI server serves both the static files and the API, so no full URL is needed.
export const BASE = "/api/grs/member-report";
export const BASE_DAILY = "/api/grs/daily-report";

export async function apiFetch(params) {
  const res = await fetch(`${BASE}/top?${params}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// Generic table loader: spinner → fetch → render rows or empty/error
// silent=true skips the loading spinner (used for background auto-refresh)
export async function loadTableView(
  tbodyId,
  cols,
  apiParams,
  rowMapper,
  metaId = null,
  silent = false,
) {
  const tbody = document.getElementById(tbodyId);
  if (!silent) tbody.innerHTML = spinnerRow(cols);
  try {
    const data = await apiFetch(apiParams);
    if (metaId) {
      document.getElementById(metaId).innerHTML = snapMetaHtml(
        data.snapshot ?? null,
      );
    }
    tbody.innerHTML = data.data.length
      ? data.data.map(rowMapper).join("")
      : errorRow(cols, "No data");
    return data.snapshot?.report_date ?? null;
  } catch (e) {
    tbody.innerHTML = errorRow(cols, e.message);
    return null;
  }
}
