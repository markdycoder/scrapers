// ── Formatters ────────────────────────────────────────────────────────────────
export const fmt = (n) =>
  n == null
    ? "—"
    : Number(n).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
export const fmtI = (n) =>
  n == null ? "—" : Number(n).toLocaleString("en-US");
export const fmtR = (n) => (n == null ? "—" : Number(n).toFixed(4));
export const fmtWinloss = (v) => {
  if (v == null) return "—";
  const n = Number(v);
  return (n >= 0 ? "+" : "-") + "₱" + fmt(Math.abs(n));
};

// ── Style helpers ─────────────────────────────────────────────────────────────
export const winlossColor = (v) => {
  const n = Number(v);
  return n > 0
    ? "text-green-600 font-bold"
    : n < 0
      ? "text-red-500 font-bold"
      : "text-slate-400";
};
export const ratioColor = (v) => {
  const r = Number(v);
  return r >= 2
    ? "text-orange-500 font-bold"
    : r >= 1
      ? "text-yellow-500 font-semibold"
      : "text-slate-400";
};
export const rowBg = (i) =>
  i % 2 === 0
    ? "bg-primary/5 dark:bg-primary/10"
    : "bg-white dark:bg-background-dark";
export const rankStyle = (i) =>
  i === 0
    ? "font-bold text-primary dark:text-slate-100"
    : i === 1
      ? "font-bold text-slate-400"
      : i === 2
        ? "font-bold text-amber-700"
        : "font-semibold text-slate-500";
export const rankBadgeCls = (i) =>
  i === 0
    ? "bg-primary text-white"
    : i === 1
      ? "bg-slate-700 text-white"
      : i === 2
        ? "bg-slate-400 text-white"
        : "bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300";

// ── Player card cell ──────────────────────────────────────────────────────────
export const cell = (label, value, cls = "") => `
  <div class="space-y-0.5">
    <p class="text-[9px] uppercase tracking-wider font-bold text-slate-400 dark:text-slate-500">${label}</p>
    <p class="text-sm font-bold ${cls || "text-slate-700 dark:text-slate-200"}">${value}</p>
  </div>`;

// ── Table spinner / error rows ────────────────────────────────────────────────
export const spinnerRow = (
  cols,
) => `<tr><td colspan="${cols}" class="py-10 text-center text-slate-400 text-sm">
  <svg class="inline-block animate-spin mr-2 h-4 w-4 text-primary" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
  </svg>Loading…
</td></tr>`;
export const errorRow = (cols, msg) =>
  `<tr><td colspan="${cols}" class="py-10 text-center text-red-500 text-sm">⚠ ${msg}</td></tr>`;

// ── Snapshot meta bar (shared by Players + Reports) ───────────────────────────
export function snapMetaHtml(snap) {
  if (!snap) return "";
  const updatedAt = new Date(snap.scraped_at).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  const ageMin = Math.round(
    (Date.now() - new Date(snap.scraped_at).getTime()) / 60000,
  );
  const isLive = ageMin <= 5;
  const agoStr = ageMin < 2 ? "just now" : `${ageMin}m ago`;
  return `
    <p class="text-slate-500 dark:text-slate-400 text-[10px]">Last updated: <span class="font-medium text-slate-600 dark:text-slate-300">${updatedAt}</span></p>
    ${isLive ? `<span class="inline-flex items-center gap-1 text-[10px] font-bold text-green-600 bg-green-100 dark:bg-green-900/30 dark:text-green-400 px-2 py-0.5 rounded-full"><span class="w-1.5 h-1.5 rounded-full bg-green-500 inline-block animate-pulse"></span>LIVE</span>` : ""}`;
}
