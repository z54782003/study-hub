// N3 模擬試験（App 內作答）的純邏輯：科目時間、選項、算分
export const MOCK_SECTIONS = [
  { key: "文字・語彙", label: "言語知識（文字・語彙）", minutes: 30 },
  { key: "文法・読解", label: "言語知識（文法）・読解", minutes: 70 },
  { key: "聴解", label: "聴解", minutes: 40 },
] as const;
export type MockSectionKey = (typeof MOCK_SECTIONS)[number]["key"];

export type MockQuestion = {
  id: string;
  no: string;
  section: string;
  part: string;
  order: number;
  prompt: string;
  options: string[];
  /** 1〜4；沒填 null（不算分） */
  answer: number | null;
  passage: string;
  group: string;
  /** 聴解音檔（自家轉址路徑，播放時才拿 Notion 的有效網址） */
  audio: string | null;
  explanation: string;
};

/** 選項欄：一行一個，前面的「1.」「１」「(1)」「①」拿掉；只寫號碼的（聴解：選項只用聽的）留空白 */
export function parseMockOptions(raw: string): string[] {
  return raw
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.replace(/^(?:[(（]?[1-4１-４][)）.．、:：]?|[①②③④])\s*/, ""));
}

/** 文法・読解這一科裡，問題 1〜3 算文法（言語知識），問題 4 以後算読解；大題寫了「読解」也算読解 */
export function scoreArea(q: Pick<MockQuestion, "section" | "part">): "言語知識" | "読解" | "聴解" {
  if (q.section === "聴解") return "聴解";
  if (q.section === "文法・読解") {
    if (/読解/.test(q.part)) return "読解";
    const n = Number((q.part.match(/問題\s*([0-9０-９]+)/)?.[1] ?? "0").replace(/[０-９]/g, (d) => String(d.charCodeAt(0) - 0xff10)));
    if (n >= 4) return "読解";
  }
  return "言語知識";
}

export const N3_PASS_TOTAL = 95;
export const N3_SECTION_MIN = 19;

export type MockScore = {
  areas: { area: "言語知識" | "読解" | "聴解"; correct: number; total: number; score: number; ok: boolean }[];
  total: number;
  pass: boolean;
};

/**
 * 算分（估計）：JLPT 實際是等化後的尺度分數，這裡照答對比例換成 0〜60 分；
 * 合格＝三個得分區分都 ≥19、總分 ≥95。沒填正解的題不算。
 */
export function scoreMock(questions: MockQuestion[], picks: Record<string, number>): MockScore {
  const areas = (["言語知識", "読解", "聴解"] as const).map((area) => {
    const qs = questions.filter((q) => q.answer != null && scoreArea(q) === area);
    const correct = qs.filter((q) => picks[q.id] === q.answer).length;
    const score = qs.length ? Math.round((correct / qs.length) * 60) : 0;
    return { area, correct, total: qs.length, score, ok: score >= N3_SECTION_MIN };
  });
  const scored = areas.filter((a) => a.total > 0);
  const total = areas.reduce((s, a) => s + a.score, 0);
  return { areas, total, pass: scored.length === 3 && scored.every((a) => a.ok) && total >= N3_PASS_TOTAL };
}

/** 剩幾秒 → 「12:05」 */
export const clock = (sec: number) => `${Math.floor(Math.max(sec, 0) / 60)}:${String(Math.floor(Math.max(sec, 0) % 60)).padStart(2, "0")}`;

/** 作答紀錄「來源頁面」的網址 → 題目頁 id（帶 - 的 36 字） */
export function pageIdFromUrl(url: string): string | null {
  const hex = url.match(/([0-9a-f]{32})(?:[?#].*)?$/i)?.[1] ?? url.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i)?.[1]?.replace(/-/g, "");
  if (!hex) return null;
  const h = hex.toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** 模擬卷錯題：每題看最後一次作答（日期，再看建立時間），最後一次答錯的才算；答對一次就移出 */
export function mockWrongIds(rows: { id: string; day: string; created: string; ok: boolean }[]): string[] {
  const last = new Map<string, { day: string; created: string; ok: boolean }>();
  for (const r of rows) {
    const cur = last.get(r.id);
    if (!cur || r.day > cur.day || (r.day === cur.day && r.created > cur.created)) last.set(r.id, r);
  }
  return [...last].filter(([, r]) => !r.ok).map(([id]) => id);
}
