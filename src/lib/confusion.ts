// 常搞混的單字：從作答紀錄裡自動比對判錯的單字題（選擇題選錯的選項、聽寫寫錯的答案）整理出來
import { confusionKind, type ConfusionKind } from "./choices";

export type ConfusionRow = { day: string; word: string; answer: string; reference: string; url: string; listen: boolean };
export type ConfusionWord = {
  id: string;
  word: string;
  /** 正確讀音（作答紀錄「正確答案」的第一段） */
  reading: string;
  meaning: string;
  url: string;
  count: number;
  last: string;
  /** 選錯／寫錯的答案，次數多的在前 */
  wrong: { text: string; kind: ConfusionKind; count: number }[];
};

/** Notion 頁面網址最後 32 位 → 頁面 id（8-4-4-4-12） */
export function pageIdFromUrl(url: string): string | null {
  const m = url.replace(/-/g, "").match(/([0-9a-f]{32})(?:\?|#|$)/i);
  if (!m) return null;
  const h = m[1].toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** 作答紀錄的「正確答案」：單字庫寫成「讀音 中文」；讀音欄寫了好幾個（なん／なに）取第一個 */
export function splitReference(ref: string): { reading: string; meaning: string } {
  const [head, ...rest] = ref.trim().split(/\s+/);
  const reading = (head ?? "").split(/[／/、,]/)[0];
  return /[ぁ-ゖァ-ヺ]/.test(reading) ? { reading, meaning: rest.join(" ") } : { reading: "", meaning: ref.trim() };
}

/** 依單字分組：錯越多次、越近錯的排前面 */
export function groupConfusions(rows: ConfusionRow[]): ConfusionWord[] {
  const by = new Map<string, ConfusionWord>();
  for (const r of rows) {
    const id = pageIdFromUrl(r.url);
    const answer = r.answer.trim();
    if (!id || !answer) continue;
    const { reading, meaning } = splitReference(r.reference);
    const w = by.get(id) ?? { id, word: r.word, reading, meaning, url: r.url, count: 0, last: r.day, wrong: [] };
    w.count++;
    if (r.day > w.last) w.last = r.day;
    // 聽寫寫的是讀音；選擇題選的是讀音或中文意思
    const kind = reading ? confusionKind(reading, answer) : "意思";
    const hit = w.wrong.find((x) => x.text === answer);
    if (hit) hit.count++;
    else w.wrong.push({ text: answer, kind, count: 1 });
    by.set(id, w);
  }
  const out = [...by.values()];
  for (const w of out) w.wrong.sort((a, b) => b.count - a.count);
  return out.sort((a, b) => b.count - a.count || b.last.localeCompare(a.last));
}

/** 各種錯法的次數（多的在前） */
export function kindStats(words: ConfusionWord[]): { kind: ConfusionKind; count: number }[] {
  const m = new Map<ConfusionKind, number>();
  for (const w of words) for (const x of w.wrong) m.set(x.kind, (m.get(x.kind) ?? 0) + x.count);
  return [...m].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count);
}
