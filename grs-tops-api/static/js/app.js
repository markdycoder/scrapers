import { BASE } from "./api.js";
import { fmtI } from "./utils.js";
import { loadWinners } from "./tabs/winners.js";
import { loadLosers } from "./tabs/losers.js";
import { loadDeposits } from "./tabs/deposits.js";
import { loadWithdrawals } from "./tabs/withdrawals.js";
import { loadPlayers } from "./tabs/players.js";
import { loadReports } from "./tabs/reports.js";

let currentView = "winners";
const loaded = new Set();
const snapshotDates = {}; // tabName → report_date string (e.g. "2026-03-03")
const lastFetchedAt = {}; // tabName → timestamp (ms)
const REFETCH_INTERVAL = 60_000; // 60 seconds

const today = () => new Date().toISOString().slice(0, 10);

const VIEW_TITLES = {
  players: "Players",
  winners: "Winners",
  losers: "Losers",
  deposits: "Deposits",
  withdrawals: "Withdrawals",
  reports: "Reports",
};

const LOADERS = {
  winners: loadWinners,
  losers: loadLosers,
  deposits: loadDeposits,
  withdrawals: loadWithdrawals,
  players: loadPlayers,
  reports: loadReports,
};

// ── Loader runner ─ stores snapshot date so staleness can be checked ─────────
async function runLoader(name, silent = false) {
  const date = await LOADERS[name](silent);
  snapshotDates[name] = date;
  lastFetchedAt[name] = Date.now();
}

// ── Snapshot bar (global header) ──────────────────────────────────────────────
async function loadSnapshotBar() {
  try {
    const res = await fetch(`${BASE}/snapshots`);
    const snaps = await res.json();
    if (!snaps.length) {
      document.getElementById("snapshot-bar").textContent =
        "No snapshot available";
      return;
    }
    const s = snaps[0];
    document.getElementById("snapshot-bar").innerHTML = `
      <span>Snapshot: <strong class="text-slate-600 dark:text-slate-300">#${s.id}</strong></span>
      <span>Status: <strong class="${s.status === "complete" ? "text-green-600" : "text-red-500"}">${s.status}</strong></span>
      <span>Records: <strong class="text-slate-600 dark:text-slate-300">${fmtI(s.record_count)}</strong></span>
      <span>Updated: <strong class="text-slate-600 dark:text-slate-300">${s.age_minutes}m ago</strong></span>`;
  } catch {
    document.getElementById("snapshot-bar").innerHTML =
      `<span class="text-red-500">Could not load snapshot — is the API running?</span>`;
  }
}

// ── View routing ──────────────────────────────────────────────────────────────
function switchView(name) {
  document
    .querySelectorAll(".view-section")
    .forEach((s) => s.classList.add("hidden"));
  document.getElementById(`view-${name}`).classList.remove("hidden");
  document.getElementById("page-title").textContent = VIEW_TITLES[name];

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.remove("text-primary", "dark:text-slate-100");
    btn.classList.add("text-slate-400", "dark:text-slate-500");
    btn
      .querySelector(".material-symbols-outlined")
      .classList.remove("fill-icon");
    btn.querySelector("p").classList.replace("font-bold", "font-medium");
  });

  const activeBtn = document.getElementById(`nav-${name}`);
  activeBtn.classList.remove("text-slate-400", "dark:text-slate-500");
  activeBtn.classList.add("text-primary", "dark:text-slate-100");
  activeBtn
    .querySelector(".material-symbols-outlined")
    .classList.add("fill-icon");
  activeBtn.querySelector("p").classList.replace("font-medium", "font-bold");

  currentView = name;
  const alreadyLoaded = loaded.has(name);
  const isStale =
    snapshotDates[name] != null && snapshotDates[name] !== today();

  if (!alreadyLoaded) {
    // First visit — show spinner
    loaded.add(name);
    runLoader(name, false);
  } else if (isStale) {
    // Data is from a previous day — silently refresh without clearing the view
    runLoader(name, true);
  }
  // Otherwise: data is fresh, just show the existing DOM — nothing to do
}

function loadCurrentView() {
  loaded.delete(currentView);
  snapshotDates[currentView] = null;
  lastFetchedAt[currentView] = 0;
  runLoader(currentView);
  loadSnapshotBar();
}

// ── Init ──────────────────────────────────────────────────────────────────────
document
  .getElementById("btn-refresh")
  .addEventListener("click", loadCurrentView);
["players", "winners", "losers", "deposits", "withdrawals", "reports"].forEach(
  (name) => {
    document
      .getElementById(`nav-${name}`)
      .addEventListener("click", () => switchView(name));
  },
);

loadSnapshotBar();
switchView("winners");

// ── Auto-refetch: check every 15 s, refetch only if 60 s have elapsed ────────
setInterval(() => {
  const elapsed = Date.now() - (lastFetchedAt[currentView] ?? 0);
  if (elapsed >= REFETCH_INTERVAL) {
    runLoader(currentView, true); // silent — no spinner
    loadSnapshotBar();
  }
}, 15_000);
