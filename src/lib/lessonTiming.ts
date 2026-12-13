// 課文音檔逐段播放：每軌音檔對到哪幾句課文，每句按標點分成小段，每段從幾秒播到幾秒（2026-12-13 起按標點，以前按整句）。
// 秒數由 scripts/align-lesson-audio.ts（Mac 上用 Whisper 對時間）產生，存在 lessonTiming.json：
// 只放每句的雜湊碼和秒數，不放課文原文。Notion 的句子改了雜湊碼對不上，那一句就不能點（不會播錯段）。
import type { AudioRow, TranscriptLine, TranscriptPart } from "./lessonAudio";

export type Cue = { start: number; end: number };
/** [句子雜湊, 開始秒, 結束秒] */
export type TimingEntry = [string, number, number];
export type TimingFile = Record<string, TimingEntry[]>;

/** 不唸的行：場面中間省略「⋮」、一軌幾段之間的「＊＊＊」、整行括號的註記「（中略）」 */
export const isSeparator = (l: TranscriptLine) => l.text === "⋮" || l.text === "＊＊＊" || /^[（(][^（）()]*[）)]$/.test(l.text.trim());

/** 比對用的文字：拿掉振假名讀音、標點和空白，片假名換平假名 */
export function normalizeLine(text: string): string {
  return text
    .replace(/([一-龯々〆ヶ])[（(][ぁ-ゖァ-ヺー・]+[）)]/g, "$1")
    .replace(/[^\p{L}\p{N}]/gu, "")
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .normalize("NFKC")
    .toLowerCase();
}

/** 句子的雜湊碼（FNV-1a，base36）：只看比對用的文字，補振假名、改翻譯不會失效 */
export function lineHash(text: string): string {
  let h = 0x811c9dc5;
  for (const c of normalizeLine(text)) {
    h ^= c.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

type Scene = TranscriptPart["scenes"][number];

/** 這一列音檔對應的課文（跟課文音檔頁顯示的一樣）：
 *  全文＝聞いてみよう／チャレンジ・やってみよう＝課本索引的スクリプト（一軌好幾段就用＊＊＊接起來）／
 *  話讀聞書＝對話スクリプト（L7、L10；短文不算，它不是逐句排的） */
export function trackLines(row: Pick<AudioRow, "kind" | "st" | "parts">, transcript: TranscriptPart[]): TranscriptLine[] {
  const flat = (scenes: Scene[]) => scenes.flatMap((s) => s.lines);
  if (row.kind === "full") return flat(transcript.find((p) => p.heading.includes("聞いて"))?.scenes ?? []);
  const scripts = transcript.filter((p) => p.heading === "チャレンジ").flatMap((p) => p.scenes);
  if (row.kind === "read") return flat(scripts.filter((s) => s.title === "話読聞書"));
  if (!row.st) return [];
  const found = row.parts.flatMap((p) => scripts.filter((s) => s.title === `ST${row.st} ${p.label.replace(/^チャレンジ /, "")}`));
  return found.flatMap((s, i) => (i ? [{ speaker: null, text: "＊＊＊" }, ...s.lines] : s.lines));
}

/** 一句按標點切成小段（點一段只播那一段）：「、。？！…」連同後面接著的標點、引號、空白都算前一段；
 *  括號裡（振假名「漢字（かな）」、可省略的「（私は）」）不切；沒有字的小段（開頭的「……」）併到下一段 */
export function phrases(text: string): string[] {
  if (!normalizeLine(text)) return [text];
  const chars = [...text];
  const raw: string[] = [];
  let cur = "";
  let depth = 0;
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    cur += c;
    if (c === "（" || c === "(") depth++;
    else if (c === "）" || c === ")") depth = Math.max(0, depth - 1);
    else if (!depth && /[、。？！?!…]/.test(c)) {
      while (i + 1 < chars.length && /[、。？！?!…」』\s]/.test(chars[i + 1])) cur += chars[++i];
      raw.push(cur);
      cur = "";
    }
  }
  if (cur) raw.push(cur);
  const out: string[] = [];
  let carry = "";
  for (const p of raw) {
    if (!normalizeLine(p)) carry += p;
    else {
      out.push(carry + p);
      carry = "";
    }
  }
  if (carry) out[out.length - 1] += carry;
  return out;
}

/** 這些行拆成的小段（分隔行自己一段），順序跟 matchCues 的結果一一對應 */
export const lineUnits = (lines: TranscriptLine[]): string[] => lines.flatMap((l) => (isSeparator(l) ? [l.text] : phrases(l.text)));

/** 每一小段的秒數：依順序找雜湊碼一樣的那一筆（中間插了新句子，後面的照樣對得上）；回傳跟 lineUnits 一一對應 */
export function matchCues(lines: TranscriptLine[], entries: TimingEntry[] | undefined): (Cue | null)[] {
  const units = lines.flatMap((l) => (isSeparator(l) ? [null] : phrases(l.text)));
  if (!entries?.length) return units.map(() => null);
  let from = 0;
  return units.map((u) => {
    if (u === null) return null;
    const h = lineHash(u);
    for (let i = from; i < entries.length; i++) {
      if (entries[i][0] === h) {
        from = i + 1;
        return { start: entries[i][1], end: entries[i][2] };
      }
    }
    return null;
  });
}
