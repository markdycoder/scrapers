import { loadTableView } from "../api.js";
import { rowBg, rankStyle, fmt, fmtWinloss, winlossColor } from "../utils.js";

export async function loadWinners(silent = false) {
  return loadTableView(
    "winners-tbody",
    4,
    "sort_by=winloss&order=desc&limit=20&min_winloss=0.01",
    (r, i) => `
    <tr class="border-b border-primary/5 ${rowBg(i)}">
      <td class="py-3 px-3 text-center ${rankStyle(i)}">${i + 1}</td>
      <td class="py-3 px-3 font-medium">${r.username}</td>
      <td class="py-3 px-3 text-right font-medium">${fmt(r.stake)}</td>
      <td class="py-3 px-3 text-right ${winlossColor(r.winloss)}">${fmtWinloss(r.winloss)}</td>
    </tr>`,
    "winners-meta",
    silent,
  );
}
