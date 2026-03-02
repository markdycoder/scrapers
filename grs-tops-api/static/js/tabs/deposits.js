import { loadTableView } from "../api.js";
import { rowBg, rankStyle, fmt, fmtI } from "../utils.js";

export async function loadDeposits(silent = false) {
  return loadTableView(
    "deposits-tbody",
    4,
    "sort_by=deposit_amount&order=desc&limit=20&active_only=true",
    (r, i) => `
    <tr class="border-b border-primary/5 ${rowBg(i)}">
      <td class="py-3 px-3 text-center ${rankStyle(i)}">${i + 1}</td>
      <td class="py-3 px-3 font-medium">${r.username}</td>
      <td class="py-3 px-3 text-right">${fmtI(r.deposit_count)}</td>
      <td class="py-3 px-3 text-right font-semibold text-blue-500">₱${fmt(r.deposit_amount)}</td>
    </tr>`,
    "deposits-meta",
    silent,
  );
}
