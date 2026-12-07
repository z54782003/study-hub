// 記帳（Life Planner 的 Finance：🍩 Transactions、💵 Categories、Card statements）的純邏輯。
// 讀寫 Notion 在 financeData.ts；這裡只放算法，方便測試。
import { isDay } from "./dates";

/** Transactions 的 Payment 選項（Notion 上的順序） */
export const PAYMENTS = ["Cash JPY", "Cash TWD", "Taishin", "Fubon", "LINE Bank", "Bank transfer", "JP bank", "PayPay", "Suica", "LINE Pay", "JKOPAY"] as const;
/** 表單上的幣別（Notion 還有 USD／GBP／EUR／KRW，少用，要記就在 Notion 改） */
export const CURRENCIES = ["JPY", "TWD"] as const;
export const TYPES = ["Expense", "Income"] as const;
/** 跟 Transactions 的 Amount (JPY) 公式一樣：1 TWD ≈ ¥4.9（Notion 公式沒算出來時才用） */
export const TWD_TO_JPY = 4.9;

export type Currency = (typeof CURRENCIES)[number];
export type TxnType = (typeof TYPES)[number];
export type CategoryKind = "Variable" | "Fixed" | "Irregular";

export type Category = { id: string; name: string; kind: CategoryKind | null; budget: number | null };

export type Txn = {
  id: string;
  description: string;
  amount: number;
  currency: string;
  /** 換算成日圓（Notion 的 Amount (JPY) 公式） */
  jpy: number;
  type: string;
  categoryId: string | null;
  payment: string | null;
  date: string;
  source: string | null;
  comment: string;
  url: string;
};

export type NewTxn = {
  description: string;
  amount: number;
  currency: Currency;
  type: TxnType;
  categoryId: string | null;
  payment: string | null;
  date: string;
};

export type Statement = {
  id: string;
  name: string;
  card: string | null;
  amount: number | null;
  due: string | null;
  paid: boolean;
  /** Check 公式：Matched／Check… */
  check: string;
  difference: number | null;
  url: string;
};

const ID = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
export const isPageId = (s: unknown): s is string => typeof s === "string" && ID.test(s);

/** API 收到的新增／修改內容；不合法回傳錯誤訊息 */
export function parseTxnInput(body: unknown): NewTxn | string {
  if (!body || typeof body !== "object") return "格式不對";
  const b = body as Record<string, unknown>;
  // 全形數字（１２００）先轉半形；只接受一般數字寫法（1e3、0x10 不算）
  const raw = typeof b.amount === "number" ? String(b.amount) : typeof b.amount === "string" ? b.amount.normalize("NFKC").replace(/[,，\s]/g, "") : "";
  if (!/^\d+(\.\d+)?$/.test(raw)) return "金額要是數字";
  const amount = Math.round(Number(raw) * 100) / 100;
  if (amount <= 0) return "金額要大於 0";
  if (amount > 100_000_000) return "金額太大";
  const currency = CURRENCIES.includes(b.currency as Currency) ? (b.currency as Currency) : null;
  if (!currency) return "幣別不對";
  const type = TYPES.includes(b.type as TxnType) ? (b.type as TxnType) : null;
  if (!type) return "類型不對";
  if (!isDay(b.date)) return "日期不對";
  const categoryId = b.categoryId == null || b.categoryId === "" ? null : isPageId(b.categoryId) ? b.categoryId : undefined;
  if (categoryId === undefined) return "類別不對";
  const payment = b.payment == null || b.payment === "" ? null : PAYMENTS.includes(b.payment as never) ? (b.payment as string) : undefined;
  if (payment === undefined) return "付款方式不對";
  const description = typeof b.description === "string" ? b.description.trim().slice(0, 200) : "";
  // 小數只留到兩位（台幣、日圓通常是整數）
  return { description, amount, currency, type, categoryId, payment, date: b.date };
}

/** 1 單位外幣＝幾日圓。App 每天向歐洲央行匯率（frankfurter.dev）更新；連不上才用這組（2026-12-04 的歐洲央行匯率） */
export const FALLBACK_JPY_RATES: Record<string, number> = { USD: 161, EUR: 174, GBP: 209, KRW: 0.12 };

/** JPY／TWD 沒有 Notion 公式值時、以及其他幣別（USD、EUR、GBP、KRW）一律由 App 換算 */
export function toJpy(amount: number, currency: string, rates: Record<string, number> = FALLBACK_JPY_RATES): number {
  if (currency === "JPY") return amount;
  if (currency === "TWD") return Math.round(amount * TWD_TO_JPY);
  const rate = rates[currency] ?? FALLBACK_JPY_RATES[currency];
  return rate ? Math.round(amount * rate) : 0;
}

/** 其他幣別不信 Notion 公式（公式只認 JPY／TWD），JPY／TWD 優先用公式值 */
export const usesNotionJpy = (currency: string) => currency === "JPY" || currency === "TWD";

/** frankfurter 回的「1 日圓＝多少外幣」→「1 外幣＝多少日圓」；壞掉的值略過 */
export function invertRates(perJpy: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [c, v] of Object.entries(perJpy)) if (typeof v === "number" && v > 0) out[c] = 1 / v;
  return out;
}

/** 項目名稱比對用：去空白、全形轉半形、小寫 */
export const normDesc = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/\s+/g, "")
    .toLowerCase();

const byDateDesc = (a: Txn, b: Txn) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1);

/** 最近用過的類別（新的在前，不重複） */
export function recentCategoryIds(txns: Txn[], n = 4): string[] {
  const out: string[] = [];
  for (const t of [...txns].sort(byDateDesc)) {
    if (t.categoryId && !out.includes(t.categoryId)) out.push(t.categoryId);
    if (out.length >= n) break;
  }
  return out;
}

/** 項目名稱 → 上次用的類別（同名的最新一筆） */
export function categoryMemory(txns: Txn[]): Record<string, string> {
  const memo: Record<string, string> = {};
  for (const t of [...txns].sort(byDateDesc)) {
    const k = normDesc(t.description);
    if (k && t.categoryId && !(k in memo)) memo[k] = t.categoryId;
  }
  return memo;
}

/** 上次的付款方式（支出才算） */
export function lastPayment(txns: Txn[]): string | null {
  return [...txns].sort(byDateDesc).find((t) => t.type === "Expense" && t.payment)?.payment ?? null;
}

export function daySpent(txns: Txn[], day: string): { total: number; count: number } {
  const list = txns.filter((t) => t.date === day && t.type === "Expense");
  return { total: Math.round(list.reduce((s, t) => s + t.jpy, 0)), count: list.length };
}

export type CategoryRow = Category & { spent: number; left: number | null };
export type MonthSummary = {
  spent: number;
  income: number;
  /** 只算 Variable 類別：預算總和 − 已花 */
  budgetLeft: number | null;
  budgetTotal: number;
  rows: CategoryRow[];
  /** 支出但沒有類別的 */
  unsorted: Txn[];
};

/** 這個月的總覽；txns 只給這個月的 */
export function monthSummary(txns: Txn[], cats: Category[]): MonthSummary {
  const spentBy: Record<string, number> = {};
  let spent = 0;
  let income = 0;
  for (const t of txns) {
    if (t.type === "Expense") {
      spent += t.jpy;
      if (t.categoryId) spentBy[t.categoryId] = (spentBy[t.categoryId] ?? 0) + t.jpy;
    } else if (t.type === "Income") income += t.jpy;
  }
  const rows: CategoryRow[] = cats.map((c) => {
    const s = Math.round(spentBy[c.id] ?? 0);
    return { ...c, spent: s, left: c.budget == null ? null : c.budget - s };
  });
  const variable = rows.filter((r) => r.kind === "Variable" && r.budget != null);
  const budgetTotal = variable.reduce((s, r) => s + (r.budget ?? 0), 0);
  // 排序：有花錢的在前（花最多的最前），沒花的照 Notion 順序
  rows.sort((a, b) => b.spent - a.spent);
  return {
    spent: Math.round(spent),
    income: Math.round(income),
    budgetLeft: variable.length ? budgetTotal - variable.reduce((s, r) => s + r.spent, 0) : null,
    budgetTotal,
    rows,
    unsorted: txns.filter((t) => t.type === "Expense" && !t.categoryId).sort(byDateDesc),
  };
}

/** 依日期分組（新的在前） */
export function groupByDay(txns: Txn[]): { day: string; items: Txn[]; spent: number }[] {
  const map = new Map<string, Txn[]>();
  for (const t of [...txns].sort(byDateDesc)) map.set(t.date, [...(map.get(t.date) ?? []), t]);
  return [...map].map(([day, items]) => ({ day, items, spent: Math.round(items.filter((t) => t.type === "Expense").reduce((s, t) => s + t.jpy, 0)) }));
}

/** 還沒繳、繳款日在 days 天內（或已過期）的帳單 */
export function dueStatements(list: Statement[], day: string, days = 7): Statement[] {
  const limit = new Date(`${day}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + days);
  const until = limit.toISOString().slice(0, 10);
  return list.filter((s) => !s.paid && s.due && s.due <= until).sort((a, b) => ((a.due ?? "") < (b.due ?? "") ? -1 : 1));
}

export const yen = (n: number) => `¥${Math.round(n).toLocaleString("en-US")}`;

/** 原幣金額的顯示：¥1,200／NT$350 */
export function money(amount: number, currency: string): string {
  const n = amount.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (currency === "JPY") return `¥${n}`;
  if (currency === "TWD") return `NT$${n}`;
  return `${currency} ${n}`;
}

/** 類別的中文名稱（Notion 是英文） */
export const CATEGORY_ZH: Record<string, string> = {
  "Dining out": "外食",
  Groceries: "超市食材",
  "Drinks & snacks": "飲料零食",
  Transport: "交通",
  Household: "日用品",
  Shopping: "購物",
  Leisure: "娛樂",
  "Health & beauty": "健康美容",
  Subscriptions: "訂閱",
  Learning: "學習",
  Travel: "旅行",
  Housing: "住房",
  "Proxy purchasing": "代購",
  Other: "其他",
};
export const catLabel = (name: string) => (CATEGORY_ZH[name] ? `${CATEGORY_ZH[name]}` : name);
