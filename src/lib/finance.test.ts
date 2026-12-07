import { describe, expect, it } from "vitest";
import { categoryMemory, daySpent, dueStatements, groupByDay, lastPayment, monthSummary, parseTxnInput, recentCategoryIds, toJpy, invertRates, type Category, type Statement, type Txn } from "./finance";

const CAT_A = "3eb097c5-7668-81ea-b11b-fc5033c42f75";
const CAT_B = "3eb097c5-7668-819f-a0d7-da73d08b26df";
const CAT_F = "3eb097c5-7668-816c-b93c-c551f9d90de1";
const t = (p: Partial<Txn>): Txn => ({ id: "x", description: "", amount: 0, currency: "JPY", jpy: 0, type: "Expense", categoryId: null, payment: null, date: "2026-11-01", source: null, comment: "", url: "", ...p });

describe("parseTxnInput", () => {
  const ok = { amount: "1,200", currency: "JPY", type: "Expense", date: "2026-11-29", categoryId: CAT_A, payment: "PayPay", description: " 拉麵 " };
  it("合法的內容", () => {
    expect(parseTxnInput(ok)).toEqual({ amount: 1200, currency: "JPY", type: "Expense", date: "2026-11-29", categoryId: CAT_A, payment: "PayPay", description: "拉麵" });
  });
  it("類別、付款方式可以空白", () => {
    expect(parseTxnInput({ ...ok, categoryId: "", payment: null })).toMatchObject({ categoryId: null, payment: null });
  });
  it("擋掉不合法的值", () => {
    expect(parseTxnInput({ ...ok, amount: 0 })).toBe("金額要大於 0");
    expect(parseTxnInput({ ...ok, amount: "abc" })).toBe("金額要是數字");
    expect(parseTxnInput({ ...ok, currency: "USD" })).toBe("幣別不對");
    expect(parseTxnInput({ ...ok, payment: "Visa" })).toBe("付款方式不對");
    expect(parseTxnInput({ ...ok, categoryId: "abc" })).toBe("類別不對");
    expect(parseTxnInput({ ...ok, date: "11/29" })).toBe("日期不對");
    expect(parseTxnInput(null)).toBe("格式不對");
  });
});

describe("換算與記憶", () => {
  it("台幣換日圓", () => {
    expect(toJpy(100, "TWD")).toBe(490);
    expect(toJpy(100, "JPY")).toBe(100);
  });
  const txns = [
    t({ date: "2026-11-20", description: "セブン", categoryId: CAT_B, payment: "Suica" }),
    t({ date: "2026-11-25", description: "ｾﾌﾞﾝ ", categoryId: CAT_A, payment: "PayPay" }),
    t({ date: "2026-11-22", description: "家賃", categoryId: CAT_F, type: "Income", payment: "JP bank" }),
  ];
  it("最近的類別、新的在前", () => {
    expect(recentCategoryIds(txns, 2)).toEqual([CAT_A, CAT_F]);
  });
  it("同名項目記住最新的類別（半形全形、空白都算同名）", () => {
    expect(categoryMemory(txns)["セブン"]).toBe(CAT_A);
  });
  it("上次的付款方式只看支出", () => {
    expect(lastPayment(txns)).toBe("PayPay");
  });
});

describe("總覽", () => {
  const cats: Category[] = [
    { id: CAT_A, name: "Dining out", kind: "Variable", budget: 30000 },
    { id: CAT_B, name: "Groceries", kind: "Variable", budget: 20000 },
    { id: CAT_F, name: "Housing", kind: "Fixed", budget: 70000 },
  ];
  const txns = [
    t({ id: "1", date: "2026-11-29", jpy: 1200, categoryId: CAT_A }),
    t({ id: "2", date: "2026-11-29", jpy: 490, currency: "TWD", amount: 100 }),
    t({ id: "3", date: "2026-11-01", jpy: 70000, categoryId: CAT_F }),
    t({ id: "4", date: "2026-11-25", jpy: 200000, type: "Income" }),
  ];
  it("今天花了多少", () => {
    expect(daySpent(txns, "2026-11-29")).toEqual({ total: 1690, count: 2 });
  });
  it("預算剩多少只算 Variable", () => {
    const s = monthSummary(txns, cats);
    expect(s.spent).toBe(71690);
    expect(s.income).toBe(200000);
    expect(s.budgetTotal).toBe(50000);
    expect(s.budgetLeft).toBe(48800);
    expect(s.rows[0].name).toBe("Housing");
    expect(s.rows.find((r) => r.id === CAT_A)?.left).toBe(28800);
    expect(s.unsorted.map((x) => x.id)).toEqual(["2"]);
  });
  it("依日期分組", () => {
    expect(groupByDay(txns).map((g) => [g.day, g.spent])).toEqual([
      ["2026-11-29", 1690],
      ["2026-11-25", 0],
      ["2026-11-01", 70000],
    ]);
  });
});

describe("帳單提醒", () => {
  const s = (p: Partial<Statement>): Statement => ({ id: "s", name: "", card: null, amount: null, due: null, paid: false, check: "", difference: null, url: "", ...p });
  it("7 天內到期、還沒繳的", () => {
    const list = [s({ id: "a", due: "2026-12-10" }), s({ id: "b", due: "2026-12-03" }), s({ id: "c", due: "2026-12-01", paid: true }), s({ id: "d", due: "2026-11-20" })];
    expect(dueStatements(list, "2026-11-29").map((x) => x.id)).toEqual(["d", "b"]);
  });
});

describe("parseTxnInput: 真實日期", () => {
  const ok = { amount: 100, currency: "JPY", type: "Expense", date: "2026-11-29" };
  it("rejects 2026-02-30 and 2026-13-01", () => {
    expect(parseTxnInput({ ...ok, date: "2026-02-30" })).toBe("日期不對");
    expect(parseTxnInput({ ...ok, date: "2026-13-01" })).toBe("日期不對");
    expect(parseTxnInput({ ...ok, date: "2028-02-29" })).toMatchObject({ date: "2028-02-29" });
  });

  it("toJpy：外幣照匯率換算；parseTxnInput 接受全形數字、擋 0", () => {
    expect(toJpy(10, "USD", { USD: 150 })).toBe(1500);
    expect(toJpy(1000, "KRW")).toBe(120);
    expect(toJpy(100, "TWD")).toBe(490);
    expect(toJpy(5, "XXX")).toBe(0);
    expect(invertRates({ USD: 0.0066, EUR: "x", GBP: 0 })).toEqual({ USD: 1 / 0.0066 });
    const base = { currency: "JPY", type: "Expense", date: "2026-12-07" };
    expect(parseTxnInput({ ...base, amount: "１２００" })).toMatchObject({ amount: 1200 });
    expect(parseTxnInput({ ...base, amount: "1,200" })).toMatchObject({ amount: 1200 });
    expect(parseTxnInput({ ...base, amount: 0.004 })).toBe("金額要大於 0");
    expect(parseTxnInput({ ...base, amount: "1e3" })).toBe("金額要是數字");
    expect(parseTxnInput({ ...base, amount: "abc" })).toBe("金額要是數字");
  });
});
