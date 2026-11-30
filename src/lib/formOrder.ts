// 動詞變化的「教過的順序」：初級學過的（ます・ない・て・た）在最前面，
// 其他照考試表（TERMS 的「動詞の形テスト」範圍）的日期排；考試在 7 天以後的算「還沒教」，排最後。
import type { Exam } from "./config";
import { FORMS, type VerbForm } from "./conjugate";

const BASIC: VerbForm[] = ["ます", "ない", "て", "た"];
/** 考試範圍的寫法 → 形 */
const SCOPE_FORM: [RegExp, VerbForm][] = [
  [/可能/, "可能"],
  [/意向/, "意向"],
  [/尊敬/, "尊敬"],
  [/条件|條件/, "條件"],
  [/受身/, "受身"],
  [/命令/, "命令"],
  [/禁止/, "禁止"],
];
/** 考試前大約一週教 */
const TAUGHT_BEFORE_TEST_DAYS = 7;

export function formOrder(exams: Exam[], today: string): { order: VerbForm[]; untaught: VerbForm[] } {
  const firstTest = new Map<VerbForm, string>();
  for (const e of exams) {
    if (!/動詞の形/.test(e.name)) continue;
    for (const [re, f] of SCOPE_FORM) if (re.test(e.scope) && !firstTest.has(f)) firstTest.set(f, e.date);
  }
  const limit = new Date(`${today}T00:00:00Z`);
  limit.setUTCDate(limit.getUTCDate() + TAUGHT_BEFORE_TEST_DAYS);
  const cutoff = limit.toISOString().slice(0, 10);
  const rest = FORMS.filter((f) => !BASIC.includes(f));
  const dated = rest.filter((f) => firstTest.has(f)).sort((a, b) => firstTest.get(a)!.localeCompare(firstTest.get(b)!));
  const taught = dated.filter((f) => firstTest.get(f)! <= cutoff);
  const untaught = [...dated.filter((f) => firstTest.get(f)! > cutoff), ...rest.filter((f) => !firstTest.has(f))];
  return { order: [...BASIC, ...taught, ...untaught], untaught };
}
