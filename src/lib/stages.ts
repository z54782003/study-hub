import { EXAMS, QUIZ_DAILY_LIMIT, REMINDERS, STAGES, TERMS, type Stage, type Term } from "./config";
import { addDays } from "./dates";

/**
 * 某一天屬於哪個階段：第一個 end ≥ day 的階段。
 * 第一階段開始前（計畫改版當天 11/16）算階段 1；最後一個階段結束後維持最後一個，等計畫更新。
 */
export function stageFor(day: string, stages: Stage[] = STAGES): Stage {
  return stages.find((s) => day <= s.end) ?? stages[stages.length - 1];
}

/** 這一天出不出新的 N3 單字；debtCleared＝題庫 ❌／未作答已經沒有到期的 */
export function n3WordsOn(stage: Stage, day: string, debtCleared: boolean): boolean {
  const w = stage.n3Words;
  if (typeof w === "boolean") return w;
  return debtCleared || day >= w.from;
}

/** 這一天有沒有新的 N3 文型（平日 1 個、週末複習這週的） */
export const grammarOn = (stage: Stage, day: string) => !!stage.grammar && day >= stage.grammar.from;

/** 這個階段的 N3 單字規則要不要先查題庫積壓 */
export const needsDebtCheck = (stage: Stage, day: string) => typeof stage.n3Words === "object" && day < stage.n3Words.from;

/**
 * 到期複習要出哪幾種題：
 * 期末衝刺＝題庫到期題；寒假清債＝題庫 ❌／未作答（N3 單字開始後加 N3 單字）；
 * 1 月期＝題庫＋N3 單字＋文型；4 月期＝題庫＋N3 到期字＋忘記的文型。
 */
export function reviewParts(stage: Stage, n3WordsActive: boolean): { quiz: Stage["quiz"]; n3: boolean; grammar: boolean; n2: boolean } {
  // N2 文法的到期複習跟 N3 文型一樣，從 1 月期開始（期末衝刺、寒假清債只做題庫）
  return { quiz: stage.quiz, n3: stage.n3Review || n3WordsActive, grammar: stage.n3Review, n2: stage.n3Review };
}

/** 還沒出新 N3 單字時，說明什麼時候開始（/n3 頁用） */
export function n3WordsStart(day: string, stages: Stage[] = STAGES): string {
  const cur = stageFor(day, stages);
  for (const s of stages.slice(stages.indexOf(cur))) {
    const w = s.n3Words;
    if (w === true) return s === cur ? "今天開始" : `${s.name}（${md(s.start)}）開始`;
    if (typeof w === "object") return `${s === cur ? "" : s.name}題庫積壓清空或 ${md(w.from)} 開始，先到的那天`;
  }
  return "單字量之後再定";
}

/**
 * 寒假清債預估：積壓還有 left 題（到期的 ❌／未作答），今天還能做 todayLeft 題，之後每天 perDay 題。
 * 回傳預計清完的那天，和 N3 單字預計開始的那天（清完隔天，或 stage.n3Words.from，先到的那天）。
 * 答錯的題隔天會再到期，所以這是「最快」的估計。
 */
export function debtForecast(day: string, left: number, todayLeft: number, stage: Stage, perDay = QUIZ_DAILY_LIMIT) {
  const from = typeof stage.n3Words === "object" ? stage.n3Words.from : null;
  if (left <= 0) return { left: 0, clearOn: day, n3From: day };
  const clearOn = left <= todayLeft ? day : addDays(day, Math.ceil((left - todayLeft) / perDay));
  const afterClear = addDays(clearOn, 1);
  return { left, clearOn, n3From: from && from < afterClear ? from : afterClear };
}

export const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;

/** 這一天要顯示的提醒 */
export const remindersOn = (day: string, list = REMINDERS) => list.filter((r) => r.from <= day && day <= r.to);

/** 這一天在哪個學期（放假中回傳 null） */
export const termFor = (day: string, terms: Term[] = TERMS): Term | null => terms.find((t) => t.start <= day && day <= t.end) ?? null;

/** 考試表裡今天以後還有沒有考試；沒有就請使用者更新考試表 */
export const hasUpcomingExam = (day: string, exams = EXAMS) => exams.some((e) => e.date >= day);
