import { BASE, BASE_DAILY } from "../api.js";
import { fmt, fmtI, fmtWinloss, snapMetaHtml } from "../utils.js";

export async function loadReports(silent = false) {
  const el = document.getElementById("reports-content");
  if (!silent)
    el.innerHTML = `<p class="text-slate-400 text-sm text-center py-10">Loading…</p>`;
  try {
    const [reportRes, top3Res] = await Promise.all([
      fetch(`${BASE_DAILY}/summary`),
      fetch(`${BASE}/top?sort_by=winloss&order=desc&min_winloss=0&limit=3`),
    ]);
    if (!reportRes.ok)
      throw new Error(`Daily report: HTTP ${reportRes.status}`);
    const d = await reportRes.json();
    const top3data = top3Res.ok ? await top3Res.json() : null;
    const top3 = top3data?.data ?? [];
    const snap = top3data?.snapshot ?? null;

    const metrics = [
      {
        label: "Deposit Amount",
        today: `₱${fmt(d.today.deposit_amount)}`,
        mtd: `₱${fmt(d.mtd.deposit_amount)}`,
        todayClass: "font-semibold text-slate-700 dark:text-slate-200",
      },
      {
        label: "Deposit Count",
        today: fmtI(d.today.deposit_count),
        mtd: fmtI(d.mtd.deposit_count),
        todayClass: "text-slate-600 dark:text-slate-300",
      },
      {
        label: "Withdrawal Amount",
        today: `₱${fmt(d.today.withdraw_amount)}`,
        mtd: `₱${fmt(d.mtd.withdraw_amount)}`,
        todayClass: "font-semibold text-slate-700 dark:text-slate-200",
      },
      {
        label: "Withdrawal Count",
        today: fmtI(d.today.withdraw_count),
        mtd: fmtI(d.mtd.withdraw_count),
        todayClass: "text-slate-600 dark:text-slate-300",
      },
      {
        label: "Valid Stake",
        today: fmt(d.today.valid_stake),
        mtd: fmt(d.mtd.valid_stake),
        todayClass: "text-slate-600 dark:text-slate-300",
      },
      {
        label: "Win/Loss (GGR)",
        highlight: true,
        today: fmtWinloss(d.today.winloss),
        mtd: fmtWinloss(d.mtd.winloss),
        todayClass:
          d.today.winloss >= 0
            ? "font-bold text-green-600"
            : "font-bold text-red-500",
        mtdClass:
          d.mtd.winloss >= 0
            ? "font-bold text-green-600"
            : "font-bold text-red-500",
      },
      {
        label: "Bonus",
        today: `₱${fmt(d.today.bonus)}`,
        mtd: `₱${fmt(d.mtd.bonus)}`,
        todayClass: "text-slate-600 dark:text-slate-300",
      },
      {
        label: "NGR",
        today: fmtWinloss(d.today.ngr),
        mtd: fmtWinloss(d.mtd.ngr),
        todayClass: d.today.ngr >= 0 ? "text-green-600" : "text-red-500",
        mtdClass: d.mtd.ngr >= 0 ? "text-green-600" : "text-red-500",
      },
      {
        label: "New Register",
        today: fmtI(d.today.register),
        mtd: fmtI(d.mtd.register),
        todayClass: "text-slate-600 dark:text-slate-300",
      },
      {
        label: "Online Players",
        today: fmtI(d.today.online),
        mtd: fmtI(d.mtd.online),
        todayClass: "text-slate-600 dark:text-slate-300",
      },
      {
        label: "Active Players",
        today: fmtI(d.today.active),
        mtd: fmtI(d.mtd.active),
        todayClass: "text-slate-600 dark:text-slate-300",
      },
      ...(d.today.firstdep
        ? [
            {
              label: "First Deposit",
              today: d.today.firstdep,
              mtd: "—",
              todayClass: "text-slate-600 dark:text-slate-300",
            },
          ]
        : []),
      ...(d.today.redeposit
        ? [
            {
              label: "Re-Deposit",
              today: d.today.redeposit,
              mtd: "—",
              todayClass: "text-slate-600 dark:text-slate-300",
            },
          ]
        : []),
    ];

    const updatedAt = new Date(d.scraped_at).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    const top3Html = top3.length
      ? top3
          .map(
            (r, i) => `
      <div class="rounded-xl border border-primary/20 bg-primary dark:bg-primary/80 text-white p-4 space-y-3">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <div class="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">
              <span class="material-symbols-outlined text-sm">person</span>
            </div>
            <div>
              <p class="text-[10px] uppercase opacity-60 font-bold">Top Rank #${i + 1}</p>
              <p class="font-bold text-sm">${r.username}</p>
            </div>
          </div>
          ${r.vip_level ? `<span class="bg-yellow-400 text-yellow-900 text-[10px] font-bold px-2 py-0.5 rounded-full">${r.vip_level}</span>` : ""}
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div class="bg-white/10 rounded-lg p-2"><p class="text-[10px] opacity-60">Win/Loss</p><p class="font-bold text-sm ${Number(r.winloss) >= 0 ? "text-green-300" : "text-red-300"}">${fmtWinloss(r.winloss)}</p></div>
          <div class="bg-white/10 rounded-lg p-2"><p class="text-[10px] opacity-60">Total Stake</p><p class="font-bold text-sm">₱${fmt(r.stake)}</p></div>
          <div class="bg-white/10 rounded-lg p-2"><p class="text-[10px] opacity-60">Deposit</p><p class="font-bold text-sm">₱${fmt(r.deposit_amount)}</p></div>
          <div class="bg-white/10 rounded-lg p-2"><p class="text-[10px] opacity-60">Withdrawal</p><p class="font-bold text-sm">₱${fmt(Math.abs(r.withdraw_amount))}</p></div>
        </div>
      </div>`,
          )
          .join("")
      : `<p class="text-slate-400 text-sm text-center py-4">No winners data</p>`;

    el.innerHTML = `
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 mb-3">
        ${snap ? snapMetaHtml(snap) : `<p class="text-slate-500 dark:text-slate-400 text-xs">Last updated: <span class="font-medium text-slate-600 dark:text-slate-300">${updatedAt}</span></p>`}
      </div>
      <div class="overflow-hidden rounded-xl border border-primary/10 shadow-sm bg-white dark:bg-background-dark mb-6">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="bg-primary/5 dark:bg-primary/20 text-primary dark:text-slate-300 text-[10px] uppercase tracking-wider font-bold">
              <th class="py-3 px-4">Metric</th>
              <th class="py-3 px-4 text-right">Running Today</th>
              <th class="py-3 px-4 text-right">Month to Date</th>
            </tr>
          </thead>
          <tbody class="text-sm">
            ${metrics
              .map(
                (m, i) => `
              <tr class="border-b border-primary/5 ${m.highlight ? "bg-green-50 dark:bg-green-900/10" : i % 2 === 0 ? "bg-primary/5 dark:bg-primary/10" : "bg-white dark:bg-background-dark"}">
                <td class="py-3 px-4 text-slate-600 dark:text-slate-400 text-xs font-medium">${m.label}</td>
                <td class="py-3 px-4 text-right ${m.todayClass ?? ""}">${m.today}</td>
                <td class="py-3 px-4 text-right ${m.mtdClass ?? "text-slate-500 dark:text-slate-400"}">${m.mtd}</td>
              </tr>`,
              )
              .join("")}
          </tbody>
        </table>
      </div>
      <div>
        <h4 class="text-primary dark:text-slate-100 text-base font-bold mb-3">Top 3 Players</h4>
        <div class="space-y-3">${top3Html}</div>
      </div>`;
    return snap?.report_date ?? d.report_date ?? null;
  } catch (e) {
    el.innerHTML = `<p class="text-red-500 text-sm text-center py-10">⚠ ${e.message}</p>`;
    return null;
  }
}
