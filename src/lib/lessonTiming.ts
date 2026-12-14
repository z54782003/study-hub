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
 *  話讀聞書＝對話スクリプト（L7、L10）；短文朗讀＝話読聞書短文（VOICEVOX 合成時記下每段秒數，scripts/gen-audio.ts --story） */
export function trackLines(row: Pick<AudioRow, "kind" | "st" | "parts">, transcript: TranscriptPart[]): TranscriptLine[] {
  const flat = (scenes: Scene[]) => scenes.flatMap((s) => s.lines);
  if (row.kind === "full") return flat(transcript.find((p) => p.heading.includes("聞いて"))?.scenes ?? []);
  // 短文朗讀（VOICEVOX）＝課本索引的話読聞書短文
  if (row.kind === "story") return flat(transcript.find((p) => p.heading === "話読聞書")?.scenes ?? []);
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

/** 每一小段的秒數：課文小段和 json 兩串雜湊碼做最長共同子序列，對到最多段（中間插了新句子、或某段當初沒給秒數，
 *  都不會讓後面整串錯開；以前依序往後找，一段短句「あ、」沒秒數就跳去對後面的「あ、」，中間全落空）；回傳跟 lineUnits 一一對應 */
export function matchCues(lines: TranscriptLine[], entries: TimingEntry[] | undefined): (Cue | null)[] {
  const units = lines.flatMap((l) => (isSeparator(l) ? [null] : phrases(l.text)));
  if (!entries?.length) return units.map(() => null);
  const hs = units.map((u) => (u === null ? null : lineHash(u)));
  const n = hs.length, m = entries.length;
  // dp[i][j]：units[i..]、entries[j..] 最多對到幾段
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = hs[i] !== null && hs[i] === entries[j][0] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: (Cue | null)[] = units.map(() => null);
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (hs[i] !== null && hs[i] === entries[j][0] && dp[i][j] === dp[i + 1][j + 1] + 1) {
      out[i] = { start: entries[j][1], end: entries[j][2] };
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return out;
}
