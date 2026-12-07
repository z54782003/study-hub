import "server-only";
import { unstable_cache } from "next/cache";
import { DS } from "./config";
import { addDays } from "./dates";
import { categoryMemory, FALLBACK_JPY_RATES, invertRates, lastPayment, recentCategoryIds, toJpy, usesNotionJpy, type Category, type CategoryKind, type NewTxn, type Statement, type Txn } from "./finance";
import { checkbox, computedNum, date, formulaText, getPage, hasNotion, notion, num, numOrNull, queryAll, relationIds, select, text, updatePage, w, type Page } from "./notion";
import { today } from "./data";

const useMock = () => !hasNotion() && process.env.MOCK === "1";

// ── 轉換 ──────────────────────────────────────────

// 外幣匯率（1 外幣＝幾日圓），一天更新一次；只有出現 JPY／TWD 以外的交易才會去抓
const cachedJpyRates = unstable_cache(
  async (): Promise<Record<string, number>> => {
    const others = Object.keys(FALLBACK_JPY_RATES).join(",");
    const res = await fetch(`https://api.frankfurter.dev/v1/latest?from=JPY&to=${others}`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`匯率 ${res.status}`);
    return { ...FALLBACK_JPY_RATES, ...invertRates(((await res.json()) as { rates?: Record<string, unknown> }).rates ?? {}) };
  },
  ["jpy-rates-v1"],
  { revalidate: 86400 },
);

async function jpyRatesFor(pages: Page[]): Promise<Record<string, number>> {
  if (pages.every((p) => usesNotionJpy(select(p, "Currency") ?? "JPY"))) return FALLBACK_JPY_RATES;
  return cachedJpyRates().catch(() => FALLBACK_JPY_RATES);
}

function toTxn(p: Page, rates: Record<string, number> = FALLBACK_JPY_RATES): Txn {
  const amount = num(p, "Amount");
  const currency = select(p, "Currency") ?? "JPY";
  return {
    id: p.id,
    description: text(p, "Description"),
    amount,
    currency,
    jpy: (usesNotionJpy(currency) ? computedNum(p, "Amount (JPY)") : null) ?? toJpy(amount, currency, rates),
    type: select(p, "Type") ?? "Expense",
    categoryId: relationIds(p, "Category")[0] ?? null,
    payment: select(p, "Payment"),
    date: date(p, "Date") ?? p.created_time.slice(0, 10),
    source: select(p, "Source"),
    comment: text(p, "Comment"),
    url: p.url,
  };
}

function toCategory(p: Page): Category {
  return { id: p.id, name: text(p, "Name"), kind: select(p, "Kind") as CategoryKind | null, budget: numOrNull(p, "Budget / mo") };
}

function toStatement(p: Page): Statement {
  return {
    id: p.id,
    name: text(p, "Name"),
    card: select(p, "Card"),
    amount: numOrNull(p, "Statement amount"),
    due: date(p, "Due date"),
    paid: checkbox(p, "Paid"),
    check: formulaText(p, "Check"),
    difference: computedNum(p, "Difference"),
    url: p.url,
  };
}

const txnProps = (t: NewTxn) => ({
  Description: w.title(t.description || "（未命名）"),
  Amount: w.number(t.amount),
  Currency: w.select(t.currency),
  Type: w.select(t.type),
  Category: w.relation(t.categoryId ? [t.categoryId] : []),
  Payment: t.payment ? w.select(t.payment) : { select: null },
  Date: w.date(t.date),
});

// ── 假資料（MOCK=1）────────────────────────────────

const MOCK_CATS: Category[] = [
  ["Dining out", "Variable", 30000],
  ["Groceries", "Variable", 25000],
  ["Drinks & snacks", "Variable", 5000],
  ["Transport", "Variable", 10000],
  ["Household", "Variable", 5000],
  ["Shopping", "Variable", 10000],
  ["Leisure", "Variable", 10000],
  ["Health & beauty", "Variable", 5000],
  ["Subscriptions", "Fixed", 3000],
  ["Learning", "Fixed", 50000],
  ["Travel", "Irregular", null],
  ["Housing", "Fixed", 70000],
  ["Proxy purchasing", "Irregular", null],
  ["Other", "Variable", 5000],
].map(([name, kind, budget], i) => ({ id: `00000000-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`, name: name as string, kind: kind as CategoryKind, budget: budget as number | null }));

let mockTxns: Txn[] | null = null;
function mockList(): Txn[] {
  if (mockTxns) return mockTxns;
  const d = today();
  const mk = (i: number, p: Partial<Txn>): Txn => ({
    id: `00000000-0000-4000-8000-0000000002${String(i).padStart(2, "0")}`,
    description: "",
    amount: 0,
    currency: "JPY",
    jpy: 0,
    type: "Expense",
    categoryId: null,
    payment: "PayPay",
    date: d,
    source: "App",
    comment: "",
    url: "#",
    ...p,
  });
  const c = (name: string) => MOCK_CATS.find((x) => x.name === name)!.id;
  mockTxns = [
    mk(1, { description: "セブン", amount: 480, jpy: 480, categoryId: c("Drinks & snacks"), payment: "Suica" }),
    mk(2, { description: "ラーメン", amount: 1100, jpy: 1100, categoryId: c("Dining out") }),
    mk(3, { description: "業務スーパー", amount: 2380, jpy: 2380, categoryId: c("Groceries"), date: addDays(d, -1) }),
    mk(4, { description: "Suica チャージ", amount: 3000, jpy: 3000, categoryId: c("Transport"), payment: "Cash JPY", date: addDays(d, -2) }),
    mk(5, { description: "蝦皮", amount: 350, currency: "TWD", jpy: 1715, payment: "Taishin", date: addDays(d, -3) }),
    mk(6, { description: "家賃", amount: 68000, jpy: 68000, categoryId: c("Housing"), payment: "JP bank", date: `${d.slice(0, 7)}-01` }),
    mk(7, { description: "アルバイト", amount: 82000, jpy: 82000, type: "Income", payment: "JP bank", date: `${d.slice(0, 7)}-01` }),
  ];
  return mockTxns;
}
const MOCK_STATEMENTS: Statement[] = [
  { id: "00000000-0000-4000-8000-000000000301", name: "台新 2026-11", card: "Taishin", amount: 12850, due: addDays("2026-11-29", 4), paid: false, check: "Matched", difference: 0, url: "#" },
];

// ── 讀 ──────────────────────────────────────────

const cachedCategories = unstable_cache(async () => (await queryAll(DS.categories)).map(toCategory), ["finance-categories"], {
  revalidate: 600,
  tags: ["finance-categories"],
});

export async function getCategories(): Promise<Category[]> {
  if (useMock()) return MOCK_CATS;
  return cachedCategories();
}

/** from ≤ 日期 ≤ to 的交易（新的在前） */
async function txnsBetween(from: string, to: string, max = 500): Promise<Txn[]> {
  if (useMock()) return mockList().filter((t) => t.date >= from && t.date <= to);
  const pages = await queryAll(
    DS.transactions,
    { and: [{ property: "Date", date: { on_or_after: from } }, { property: "Date", date: { on_or_before: to } }] },
    [{ property: "Date", direction: "descending" }],
    max,
  );
  const rates = await jpyRatesFor(pages);
  return pages.map((p) => toTxn(p, rates));
}

export const monthRange = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
};

export async function monthTxns(month: string): Promise<Txn[]> {
  const { from, to } = monthRange(month);
  return txnsBetween(from, to);
}

export async function dayTxns(day: string): Promise<Txn[]> {
  return txnsBetween(day, day, 100);
}

export type TxnFormMeta = {
  categories: Category[];
  recent: string[];
  memory: Record<string, string>;
  lastPayment: string | null;
  today: string;
};

/** 記帳表單要的：類別、最近用的類別、項目→類別記憶、上次付款方式（看最近 90 天） */
export async function getTxnFormMeta(): Promise<TxnFormMeta> {
  const d = today();
  const [categories, recent] = await Promise.all([getCategories(), txnsBetween(addDays(d, -90), d, 300)]);
  return { categories, recent: recentCategoryIds(recent), memory: categoryMemory(recent), lastPayment: lastPayment(recent), today: d };
}

/** 還沒繳的帳單＋最近 3 期（已繳的也列，看得到 Check） */
export async function getStatements(): Promise<Statement[]> {
  if (useMock()) return MOCK_STATEMENTS;
  const byDue = [{ property: "Due date" as const, direction: "descending" as const }];
  // 未繳另外查，才不會因為不在最近 12 筆裡就漏掉提醒
  const [unpaidPages, recentPages] = await Promise.all([
    queryAll(DS.statements, { property: "Paid", checkbox: { equals: false } }, byDue, 100),
    queryAll(DS.statements, undefined, byDue, 12),
  ]);
  const unpaid = unpaidPages.map(toStatement).filter((s) => !s.paid);
  const paid = recentPages.map(toStatement).filter((s) => s.paid).slice(0, 3);
  return [...unpaid, ...paid];
}

// ── 寫 ──────────────────────────────────────────

export async function addTxn(t: NewTxn): Promise<Txn> {
  if (useMock()) {
    const row: Txn = { id: crypto.randomUUID(), ...t, jpy: toJpy(t.amount, t.currency), source: "App", comment: "", url: "#" };
    mockList().unshift(row);
    return row;
  }
  const created = await notion().pages.create({
    parent: { type: "data_source_id", data_source_id: DS.transactions },
    properties: { ...txnProps(t), Source: w.select("App") } as never,
  });
  return toTxn(await getPage(created.id));
}

/** 只改 Transactions 的頁面（擋掉其他資料庫的 id） */
async function assertTxn(id: string) {
  const page = await getPage(id);
  const src = page.parent.type === "data_source_id" ? page.parent.data_source_id.replace(/-/g, "") : "";
  if (src !== DS.transactions.replace(/-/g, "")) throw new Error("不是 Transactions 的頁面");
}

export async function updateTxn(id: string, t: NewTxn): Promise<void> {
  if (useMock()) {
    const list = mockList();
    const i = list.findIndex((x) => x.id === id);
    if (i >= 0) list[i] = { ...list[i], ...t, jpy: toJpy(t.amount, t.currency) };
    return;
  }
  await assertTxn(id);
  await updatePage(id, txnProps(t));
}

/** 待分類：只補類別 */
export async function setTxnCategory(id: string, categoryId: string): Promise<void> {
  if (useMock()) {
    const row = mockList().find((x) => x.id === id);
    if (row) row.categoryId = categoryId;
    return;
  }
  await assertTxn(id);
  await updatePage(id, { Category: w.relation([categoryId]) });
}

export async function setStatementPaid(id: string, paid: boolean): Promise<void> {
  if (useMock()) {
    const s = MOCK_STATEMENTS.find((x) => x.id === id);
    if (s) s.paid = paid;
    return;
  }
  const page = await getPage(id);
  const src = page.parent.type === "data_source_id" ? page.parent.data_source_id.replace(/-/g, "") : "";
  if (src !== DS.statements.replace(/-/g, "")) throw new Error("不是 Card statements 的頁面");
  await updatePage(id, { Paid: w.checkbox(paid) });
}
