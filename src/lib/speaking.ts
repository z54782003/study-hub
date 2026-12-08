// 口說練習（言ってみよう）：Notion「口說練習（言ってみよう）」資料庫，一筆＝課本的一個題組。
// 「解答」欄：一題一段（空行分隔），開頭「①」「②」…，照課本提示自己寫的加「（自編）」；一行一句。

export type SpeakingItem = { label: string; own: boolean; lines: string[] };

export type SpeakingSet = {
  id: string;
  lesson: string;
  st: string;
  no: string;
  page: number | null;
  image: { url: string; expires: string | null } | null;
  items: SpeakingItem[];
  note: string;
};

const LABEL = /^([①-⑳])\s*(（自編）)?\s*/;

/** 「解答」欄拆成一題一題 */
export function parseAnswers(text: string): SpeakingItem[] {
  return text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((block) => block.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((lines) => lines.length)
    .map((lines) => {
      const m = lines[0].match(LABEL);
      if (!m) return { label: "", own: false, lines };
      const rest = lines[0].slice(m[0].length);
      return { label: m[1], own: !!m[2], lines: rest ? [rest, ...lines.slice(1)] : lines.slice(1) };
    });
}

/** 「Ａ：こちらに…」「店員（てんいん）：…」→ 說話的人和台詞；「（或）Ｂ：…」標成另一種說法 */
export function splitLine(line: string): { speaker: string; text: string; alt: boolean } {
  const alt = /^（或）/.test(line);
  const l = line.replace(/^（或）\s*/, "");
  const m = l.match(/^([Ａ-ＺA-Z]|[^：:。、？！「」\s]{1,8}?(?:[（(][぀-ゟー]+[）)])?(?:[^：:。、？！「」\s（(]{1,6}(?:[（(][぀-ゟー]+[）)])?)*)\s*[：:]\s*(.*)$/);
  return m ? { speaker: m[1], text: m[2], alt } : { speaker: "", text: l, alt };
}

/** 兩本課本：課次欄的前綴（「初級 L3」「初中級 L9」） */
export const BOOKS = ["初級", "初中級"] as const;
export type Book = (typeof BOOKS)[number];
export const isBook = (b: string | undefined): b is Book => (BOOKS as readonly string[]).includes(b ?? "");
/** 「初中級 L9」→「初中級」；「初級 L3」→「初級」 */
export const bookOf = (lesson: string): Book | null => BOOKS.find((b) => lesson.startsWith(`${b} L`)) ?? null;

/** 課次排序：「初中級 L9」→ 9 */
export const lessonNo = (lesson: string) => Number(lesson.match(/L(\d+)/)?.[1] ?? 0);

/** 解答裡可以省略的部分：「週末（に）」「（ファッション）雑誌」——不是讀音的括號 */
export type AnswerSeg = { text: string; optional: boolean };

const KANJI_END = /[一-鿿々〆ヶ]$/;
const PARTICLE = /^(?:を|に|へ|が|は|で|と|も|の|から|まで|より)$/;
/** 讀音剛好是一個助詞的單一漢字（荷（に）、歯（は）、葉（は）、戸（と）…）還是當讀音 */
const ONE_KANA_WORD = /(?:^|[^一-鿿々〆ヶ])[荷歯葉戸藻蚊]$/;

/**
 * 拆出可省略的括號；「漢字（かな）」讀音留在原文給 Ruby 顯示。
 * 漢字後面接的單一助詞（週末（に）、海（へ））是可省略的助詞，不是讀音——除非括號後面直接接送假名（出（で）ません）；
 * 標了讀音以後（週末（しゅうまつ）（に））第二個括號前面不是漢字，也一樣算可省略。
 */
export function answerSegments(text: string): AnswerSeg[] {
  const out: AnswerSeg[] = [];
  let last = 0;
  // 括號裡可以再有一層讀音：（私（わたし）は）
  for (const m of text.matchAll(/[（(]((?:[^（()）]|[（(][^（()）]*[）)])+)[）)]/g)) {
    const before = text.slice(0, m.index);
    // 讀音剛好跟助詞同音（出（で）ません、取（と）って、乗（の）り）：後面直接接平假名（送假名）就是讀音；
    // 可省略的助詞後面接的是標點、漢字或片假名（週末（に）、海（へ）行かない、方法（を）知らない）
    const okurigana = /^[ぁ-ゖ]/.test(text.slice(m.index + m[0].length));
    const reading = KANJI_END.test(before) && /^[぀-ヿー・]+$/.test(m[1]) && (!PARTICLE.test(m[1]) || ONE_KANA_WORD.test(before) || okurigana);
    if (reading) continue;
    if (m.index > last) out.push({ text: text.slice(last, m.index), optional: false });
    out.push({ text: m[0], optional: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), optional: false });
  return out;
}

/** 念的時候不念可省略的部分（不然「海（へ）」會被當成讀音念成「へ」） */
export const answerSpeech = (text: string) =>
  answerSegments(text)
    .filter((s) => !s.optional)
    .map((s) => s.text)
    .join("");
