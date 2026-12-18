// 月底回顧：一個月的學習・日記・記帳數字（純邏輯）；讀資料與寫進 Monthly Review 在 monthlyData.ts
import type { DayStat } from "./history";
import { ALL_HABITS, MOODS, type JournalEntry } from "./journal";
import type { MonthSummary } from "./finance";

export type MonthlyNumbers = {
  month: string;
  /** 這個月有作答、或日記勾了 🇯🇵 Class Review 的天數 */
  studyDays: number;
  attempts: number;
  correct: number;
  /** 各類型題數與正確率（題數多的在前） */
  kinds: { kind: string; n: number; pct: number }[];
  ted: number;
  /** 寫了日記的天數 */
  journalDays: number;
  habits: { label: string; days: number }[];
  moods: { label: string; days: number }[];
  sleepAvg: number | null;
  stepsAvg: number | null;
  money: { spent: number; income: number; budgetLeft: number | null; top: { name: string; spent: number }[] } | null;
};

const pct = (ok: number, n: number) => (n ? Math.round((ok / n) * 100) : 0);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function monthlyNumbers(a: {
  month: string;
  stats: Record<string, DayStat>;
  journal: JournalEntry[];
  ted: number;
  money: MonthSummary | null;
}): MonthlyNumbers {
  const inMonth = (d: string) => d.startsWith(a.month);
  const stats = Object.entries(a.stats).filter(([d]) => inMonth(d));
  const journal = a.journal.filter((e) => inMonth(e.date) && e.id);
  const days = new Set(stats.filter(([, s]) => s.n > 0).map(([d]) => d));
  for (const e of journal) if (e.habits["🇯🇵 Class Review"]) days.add(e.date);
  const kinds: Record<string, [number, number]> = {};
  let attempts = 0;
  let correct = 0;
  for (const [, s] of stats) {
    attempts += s.n;
    correct += s.ok;
    for (const [k, [n, ok]] of Object.entries(s.kinds)) {
      const t = (kinds[k] ??= [0, 0]);
      t[0] += n;
      t[1] += ok;
    }
  }
  const nums = (f: (e: JournalEntry) => number | null) => journal.map(f).filter((x): x is number => x != null && x > 0);
  const sleep = avg(nums((e) => e.sleep));
  const steps = avg(nums((e) => e.steps));
  return {
    month: a.month,
    studyDays: days.size,
    attempts,
    correct,
    kinds: Object.entries(kinds)
      .map(([kind, [n, ok]]) => ({ kind, n, pct: pct(ok, n) }))
      .sort((x, y) => y.n - x.n),
    ted: a.ted,
    journalDays: journal.length,
    habits: ALL_HABITS.map((h) => ({ label: h.label, days: journal.filter((e) => e.habits[h.key]).length })),
    moods: MOODS.map((m) => ({ label: `${m.emoji} ${m.label}`, days: journal.filter((e) => e.mood === m.value).length })).filter((m) => m.days),
    sleepAvg: sleep == null ? null : Math.round(sleep * 10) / 10,
    stepsAvg: steps == null ? null : Math.round(steps),
    money: a.money
      ? {
          spent: a.money.spent,
          income: a.money.income,
          budgetLeft: a.money.budgetLeft,
          top: a.money.rows
            .filter((r) => r.spent > 0)
            .slice(0, 3)
            .map((r) => ({ name: r.name, spent: r.spent })),
        }
      : null,
  };
}

const yen = (n: number) => `¥${n.toLocaleString("en-US")}`;

/** 寫進 Monthly Review 頁面的條列（一行一項） */
export function monthlyLines(n: MonthlyNumbers): string[] {
  const lines = [
    `學習 ${n.studyDays} 天・作答 ${n.attempts} 題・正確率 ${n.attempts ? `${pct(n.correct, n.attempts)}%` : "—"}`,
  ];
  if (n.kinds.length) lines.push(`各類型：${n.kinds.map((k) => `${k.kind} ${k.n} 題 ${k.pct}%`).join("、")}`);
  const weak = n.kinds.filter((k) => k.n >= 10).sort((x, y) => x.pct - y.pct)[0];
  if (weak && weak.pct < 80) lines.push(`最弱：${weak.kind}（${weak.pct}%）`);
  lines.push(`TED 完成 ${n.ted} 支`);
  if (n.journalDays) {
    lines.push(`日記 ${n.journalDays} 天・習慣：${n.habits.map((h) => `${h.label} ${h.days} 天`).join("、")}`);
    if (n.moods.length) lines.push(`心情：${n.moods.map((m) => `${m.label} ${m.days} 天`).join("、")}`);
    const body = [n.sleepAvg != null && `平均睡眠 ${n.sleepAvg} 小時`, n.stepsAvg != null && `平均步數 ${n.stepsAvg.toLocaleString("en-US")}`].filter(Boolean);
    if (body.length) lines.push(body.join("・"));
  }
  if (n.money) {
    const m = n.money;
    lines.push(
      [`支出 ${yen(m.spent)}`, m.income ? `收入 ${yen(m.income)}` : "", m.budgetLeft != null ? `日常預算${m.budgetLeft >= 0 ? `剩 ${yen(m.budgetLeft)}` : `超支 ${yen(-m.budgetLeft)}`}` : ""]
        .filter(Boolean)
        .join("・"),
    );
    if (m.top.length) lines.push(`花最多：${m.top.map((t) => `${t.name} ${yen(t.spent)}`).join("、")}`);
  }
  return lines;
}

/** 頁面裡 App 寫的那一塊（callout）開頭的字：再寫一次時找到它、換成新的 */
export const MONTHLY_MARKER = "📊 Study Hub 本月數字";
