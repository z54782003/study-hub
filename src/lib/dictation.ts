// 課文聽寫：課文每一句（有逐段秒數的）播一次讓使用者寫下來，跟課文比對、標出漏掉的字（不用 AI）
import type { TranscriptLine } from "./lessonAudio";
import { isSeparator, phrases, type Cue } from "./lessonTiming";

export type DictationItem = { line: TranscriptLine; first: number; start: number; end: number };

/** 這軌可以聽寫的句子：整句每一小段都有秒數、字數 ≥3（「はい。」「えっ。」這種太短的不出）；
 *  first＝這句第一小段在整軌的編號（跟 lineUnits 一樣的順序） */
export function dictationItems(lines: TranscriptLine[], cues: (Cue | null)[]): DictationItem[] {
  const out: DictationItem[] = [];
  let k = 0;
  for (const line of lines) {
    const n = isSeparator(line) ? 1 : phrases(line.text).length;
    const first = k;
    k += n;
    if (isSeparator(line)) continue;
    const cs = cues.slice(first, first + n);
    if (cs.length < n || cs.some((c) => !c)) continue;
    if (compareChars(surface(line.text)).length < 3) continue;
    out.push({ line, first, start: cs[0]!.start, end: cs[n - 1]!.end });
  }
  return out;
}

const RUBY = /([一-龯々〆ヶ]+)[（(]([ぁ-ゖァ-ヺー]+)[）)]/g;
/** 拿掉讀音的寫法 */
const surface = (text: string) => text.replace(RUBY, "$1");
/** 一個字比對用的寫法：全形半形統一、片假名當平假名（聽寫重點是聽出來，不扣片假名寫成平假名） */
const norm = (c: string) => c.normalize("NFKC").replace(/[ァ-ヶ]/g, (k) => String.fromCharCode(k.charCodeAt(0) - 0x60)).toLowerCase();
/** 只留字（標點、空白、引號不比） */
const compareChars = (text: string) => [...text].filter((c) => /[\p{L}\p{N}]/u.test(c));

/** 比對的目標：振假名的詞看使用者寫了漢字還是假名，就用那一種；可省略的「（私は）」使用者有寫才算 */
export function dictationTarget(text: string, input: string): string {
  const inp = [...input].map(norm).join("");
  return text
    .replace(RUBY, (_, kanji: string, kana: string) => (inp.includes(norm(kanji[0])) ? kanji : kana))
    .replace(/[（(]([^（）()]*)[）)]/g, (_, inner: string) => (inp.includes([...inner].filter((c) => /[\p{L}\p{N}]/u.test(c)).map(norm).join("")) ? inner : ""));
}

export type DictationGrade = {
  /** 課文的每個字和有沒有寫到 */
  chars: { c: string; ok: boolean }[];
  correct: number;
  total: number;
  /** 多寫的字數（課文沒有的） */
  extra: number;
  exact: boolean;
};

/** 用最長共同子序列對：課文裡有寫到的字算對，沒寫到的標出來 */
export function gradeDictation(text: string, input: string): DictationGrade {
  const target = compareChars(dictationTarget(text, input));
  const a = target.map(norm);
  const b = compareChars(input).map(norm);
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ok = new Array<boolean>(a.length).fill(false);
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) {
      ok[i] = true;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  const correct = ok.filter(Boolean).length;
  return { chars: target.map((c, i) => ({ c, ok: ok[i] })), correct, total: a.length, extra: b.length - correct, exact: correct === a.length && b.length === correct };
}
