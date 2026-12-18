import { describe, expect, it } from "vitest";
import { emptyEntry } from "./journal";
import { monthlyLines, monthlyNumbers } from "./monthly";

const entry = (date: string, over: Partial<ReturnType<typeof emptyEntry>> = {}, habits: Record<string, boolean> = {}) => {
  const e = { ...emptyEntry(date), id: `p-${date}`, ...over };
  return { ...e, habits: { ...e.habits, ...habits } };
};

describe("monthly review numbers", () => {
  const n = monthlyNumbers({
    month: "2026-12",
    stats: {
      "2026-11-30": { n: 5, ok: 5, kinds: { 題庫: [5, 5] } }, // 上個月不算
      "2026-12-01": { n: 20, ok: 15, kinds: { 題庫: [12, 8], 單字庫: [8, 7] } },
      "2026-12-02": { n: 0, ok: 0, kinds: {} },
      "2026-12-03": { n: 10, ok: 9, kinds: { 單字庫: [10, 9] } },
    },
    journal: [
      entry("2026-12-02", { mood: "🙂 Good", sleep: 7, steps: 8000 }, { "🇯🇵 Class Review": true }),
      entry("2026-12-03", { mood: "🙂 Good", sleep: 6, steps: 0 }, { "💧 3L": true }),
      { ...emptyEntry("2026-12-04") }, // 沒建頁的日子不算
    ],
    ted: 3,
    money: {
      spent: 52000,
      income: 0,
      budgetLeft: -1200,
      budgetTotal: 50000,
      unsorted: [],
      rows: [
        { id: "a", name: "🍱 Food", kind: "Variable", budget: 30000, spent: 31200, left: -1200 },
        { id: "b", name: "🚃 Transit", kind: "Variable", budget: 20000, spent: 20000, left: 0 },
        { id: "c", name: "🎁 Gifts", kind: "Irregular", budget: null, spent: 0, left: null },
      ],
    },
  });
  it("counts study days from attempts and class review", () => {
    expect(n.studyDays).toBe(3); // 12/1、12/3 有作答，12/2 勾了 Class Review
    expect([n.attempts, n.correct]).toEqual([30, 24]);
    expect(n.kinds).toEqual([
      { kind: "單字庫", n: 18, pct: 89 },
      { kind: "題庫", n: 12, pct: 67 },
    ]);
  });
  it("averages journal numbers, ignoring blanks", () => {
    expect(n.journalDays).toBe(2);
    expect(n.sleepAvg).toBe(6.5);
    expect(n.stepsAvg).toBe(8000);
    expect(n.moods).toEqual([{ label: "🙂 不錯", days: 2 }]);
  });
  it("writes readable lines", () => {
    const lines = monthlyLines(n);
    expect(lines[0]).toBe("學習 3 天・作答 30 題・正確率 80%");
    expect(lines).toContain("最弱：題庫（67%）");
    expect(lines).toContain("TED 完成 3 支");
    expect(lines).toContain("支出 ¥52,000・日常預算超支 ¥1,200");
    expect(lines).toContain("花最多：🍱 Food ¥31,200、🚃 Transit ¥20,000");
  });
});
