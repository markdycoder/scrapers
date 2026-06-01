import { apiFetch } from "../api.js";
import { fmt, fmtWinloss, rankBadgeCls, cell, snapMetaHtml } from "../utils.js";

export async function loadPlayers(silent = false) {
  const grid = document.getElementById("players-grid");
  const meta = document.getElementById("players-meta");
  if (!silent) {
    grid.innerHTML = `<p class="text-slate-400 text-sm col-span-full text-center py-10">Loading…</p>`;
    meta.innerHTML = "";
  }
  try {
    const data = await apiFetch(
      "sort_by=deposit_amount&order=desc&limit=50&active_only=true&withdraw_only=true",
    );
    const snap = data.snapshot ?? null;
    meta.innerHTML = snapMetaHtml(snap);

    if (!data.data.length) {
      grid.innerHTML = `<p class="text-slate-400 text-sm col-span-full text-center py-10">No data</p>`;
      return snap?.report_date ?? null;
    }

    grid.innerHTML = data.data
      .map((r, i) => {
        const pnl = Number(r.withdraw_amount) - Number(r.deposit_amount);
        return `
      <div class="relative rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-background-dark shadow-sm p-4 space-y-4">
        <span class="absolute top-3 right-3 text-[10px] font-extrabold px-2 py-0.5 rounded-full ${rankBadgeCls(i)}">#${i + 1}</span>
        <div class="flex items-center gap-3 pr-10">
          <div class="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center flex-shrink-0">
            <span class="material-symbols-outlined text-slate-400 dark:text-slate-500 text-xl">person</span>
          </div>
          <div class="overflow-hidden">
            <p class="font-bold text-slate-800 dark:text-slate-100 text-sm truncate">${r.username}</p>
            ${r.vip_level ? `<span class="text-[10px] font-semibold text-yellow-600 dark:text-yellow-400">${r.vip_level}</span>` : ""}
          </div>
        </div>
        <div class="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-slate-100 dark:border-slate-700 pt-3">
          ${cell("Total Deposit", "₱" + fmt(r.deposit_amount))}
          ${cell("Total Withdraw", "₱" + fmt(r.withdraw_amount))}
          ${cell("Bonus", "₱" + fmt(r.bonus_amount))}
          ${cell("Win/Loss", fmtWinloss(r.winloss), Number(r.winloss) >= 0 ? "text-green-600 dark:text-green-400" : "text-red-500")}
          ${cell("VTO", "₱" + fmt(r.stake))}
          ${cell("PNL", fmtWinloss(pnl), pnl >= 0 ? "text-green-600 dark:text-green-400" : "text-red-500")}
        </div>
      </div>`;
      })
      .join("");
    return snap?.report_date ?? null;
  } catch (e) {
    grid.innerHTML = `<p class="text-red-500 text-sm col-span-full text-center py-10">⚠ ${e.message}</p>`;
    return null;
  }
}
