import { loadTableView } from "../api.js";
import { rowBg, rankStyle, fmt, fmtI } from "../utils.js";

export async function loadWithdrawals(silent = false) {
  return loadTableView(
    "withdrawals-tbody",
    4,
    "sort_by=withdraw_amount&order=asc&limit=20&withdraw_only=true",
    (r, i) => `
    <tr class="border-b border-primary/5 ${rowBg(i)}">
      <td class="py-3 px-3 text-center ${rankStyle(i)}">${i + 1}</td>
      <td class="py-3 px-3 font-medium">${r.username}</td>
      <td class="py-3 px-3 text-right">${fmtI(r.withdraw_count)}</td>
      <td class="py-3 px-3 text-right font-semibold text-orange-500">₱${fmt(Math.abs(r.withdraw_amount))}</td>
    </tr>`,
    "withdrawals-meta",
    silent,
  );
}
