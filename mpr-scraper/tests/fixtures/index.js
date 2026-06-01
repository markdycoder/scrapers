/**
 * Shared test fixtures — realistic mock data matching the shapes returned by
 * the live MPR API endpoints.
 */

// ── Member Report ─────────────────────────────────────────────────────────────
export const MEMBER_REPORT_RAW_DATA = {
  rows: [
    {
      member: '<a href="/member/detail/1001">alice</a>',
      email: "alice@example.com",
      vip_level: "2",
      currency: "PHP",
      deposit: "3 / 1,500.00",
      withdraw: "1 / 500.00",
      bonus: "2 / 100.00",
      rebate: "1 / 25.00",
      vendor: "Pragmatic",
      product: "Slots",
      stake: "200.00",
      winloss: "-50.00",
      register: "2026-01-15 08:00:00",
      lastlogin: "2026-03-02 10:00:00",
      lastdeposit: "2026-03-01 09:30:00",
    },
    {
      member: '<a href="/member/detail/1002">bob</a>',
      email: null,
      vip_level: null,
      currency: "PHP",
      deposit: "0 / 0.00",
      withdraw: "0 / 0.00",
      bonus: "0 / 0.00",
      rebate: "0 / 0.00",
      vendor: null,
      product: null,
      stake: "0",
      winloss: "0",
      register: "2026-03-02 09:00:00",
      lastlogin: "2026-03-02 09:05:00",
      lastdeposit: null,
    },
    {
      // Negative winloss, comma-formatted amounts
      member: '<a href="/member/detail/2005">carol</a>',
      email: "carol@example.com",
      vip_level: "5",
      currency: "PHP",
      deposit: "1 / -6,200.00",
      withdraw: "2 / 3,000.00",
      bonus: "0 / 0.00",
      rebate: "0 / 0.00",
      vendor: "Evolution",
      product: "Live Casino",
      stake: "10000.00",
      winloss: "-3200.00",
      register: "2025-06-01 00:00:00",
      lastlogin: "2026-03-02 22:00:00",
      lastdeposit: "2026-03-02 20:00:00",
    },
  ],
  footer: [{ total_deposit: "1500.00", total_withdraw: "500.00" }],
  total: 3,
  dateFrom: "2026-03-02",
  dateTo: "2026-03-02",
  sort: "",
  order: "desc",
};

// ── Summary ───────────────────────────────────────────────────────────────────
export const SUMMARY_RAW_DATA = {
  transaction: {
    rows: [
      { type: "Register", member: 5, count: 5, amount: 0, fee: 0 },
      { type: "Member", member: 100, count: 100, amount: 0, fee: 0 },
      { type: "Deposit", member: 30, count: 50, amount: "15000.00", fee: 0 },
      {
        type: "Withdrawal",
        member: 20,
        count: 35,
        amount: "8000.00",
        fee: 0,
      },
      { type: "Bonus", member: 10, count: 15, amount: "500.00", fee: 0 },
      { type: "Adjustment", member: 2, count: 3, amount: "100.00", fee: 0 },
    ],
  },
  winlose: {
    footer: [
      {
        winloss: "-12500.00",
        valid: "90000.00",
        member: 75,
      },
    ],
  },
  bonus: { rows: [], footer: [] },
};

export const SUMMARY_RAW_DATA_EMPTY = {
  transaction: { rows: [] },
  winlose: { footer: [] },
  bonus: {},
};

// ── Daily Win/Loss ────────────────────────────────────────────────────────────
export const DAILY_WINLOSS_RAW_DATA = {
  rows: [
    {
      date: "2026-03-02",
      currency: "PHP",
      register: "5",
      active: "120",
      online: "45",
      deposit: "25000.50",
      withdraw: "18000.00",
      bonus: "500.00",
      turnover: "150000.00",
      winloss: "-12500.00",
      ngr: "-13000.00",
      turnover_demo: "5000.00",
      winloss_demo: "200.00",
      status: "active",
      firstdep: "2",
    },
  ],
  footer: [{ total_deposit: "25000.50" }],
  total: 1,
  date_from: "2026-03-02",
  date_to: "2026-03-02",
};

export const DAILY_WINLOSS_RAW_DATA_EMPTY = {
  rows: [],
  footer: [],
  total: 0,
  date_from: "2026-03-02",
  date_to: "2026-03-02",
};
