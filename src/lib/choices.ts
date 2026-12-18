// 單字練習的選擇題回合：日文漢字詞選讀音（干擾選項是長得很像的假名：しゃしん／しやしん／じゃしん），
// 英文和純假名的字選中文意思（干擾選項拿同一回合其他字的意思）。不用 AI，直接比對。
import { readingKana } from "./speech";
import { sameAsChinese, type RecallItem } from "./recall";
import type { KanjiItem } from "./types";

/** note：讀音欄寫了不只一種讀法時，答完顯示「也念 …」（正解以課本＝第一個讀音為準） */
export type Choice = { ask: string; options: string[]; answer: string; lang: "ja" | "zh"; note?: string };

/** 字串 → 固定的亂數種子（同一題每次打開選項順序一樣） */
function seeded(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h >>>= 0) % 10000) / 10000;
  };
}

function shuffle<T>(xs: T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ── 相近假名 ──────────────────────────────────────────

const toHira = (c: string) => (/[ァ-ヶ]/.test(c) ? String.fromCharCode(c.charCodeAt(0) - 0x60) : c);
const likeOrig = (orig: string, c: string) => (/[ァ-ヶ]/.test(orig) ? String.fromCharCode(c.charCodeAt(0) + 0x60) : c);

const DAKU: string[][] = [
  ..."かきくけこさしすせそたてと".split("").map((c) => [c, String.fromCharCode(c.charCodeAt(0) + 1)]),
  ..."はひふへほ".split("").map((c) => [c, String.fromCharCode(c.charCodeAt(0) + 1), String.fromCharCode(c.charCodeAt(0) + 2)]),
];
const SMALL: Record<string, string> = { ゃ: "や", ゅ: "ゆ", ょ: "よ", っ: "つ" };
const BIG = Object.fromEntries(Object.entries(SMALL).map(([s, b]) => [b, s]));
const I_ROW = new Set("きしちにひみりぎじびぴ");
const O_ROW = new Set("こそとのほもよろごぞどぼぽょ");
const U_ROW = new Set("くすつぬふむゆるぐずぶぷゅ");
const E_ROW = new Set("けせてねへめれげぜでべぺ");
const GEMINATE = new Set("かきくけこさしすせそたちつてとぱぴぷぺぽ");

type Edit = "size" | "voice" | "long" | "geminate";
/** 改一個地方就不一樣的讀法：大小字（ゃ↔や）、清濁音（し↔じ、は↔ば↔ぱ）、長音（こ↔こう）、促音（っ） */
function oneEdit(s: string): { kind: Edit; text: string }[] {
  const out: { kind: Edit; text: string }[] = [];
  const cs = [...s];
  const put = (kind: Edit, i: number, rep: string, del = 1) => out.push({ kind, text: [...cs.slice(0, i), rep, ...cs.slice(i + del)].join("") });
  cs.forEach((orig, i) => {
    const c = toHira(orig);
    const prev = i > 0 ? toHira(cs[i - 1]) : "";
    if (SMALL[c]) put("size", i, likeOrig(orig, SMALL[c]));
    if (BIG[c] && I_ROW.has(prev) && c !== "つ") put("size", i, likeOrig(orig, BIG[c]));
    if (c === "つ" && i > 0 && i < cs.length - 1) put("size", i, likeOrig(orig, "っ"));
    for (const set of DAKU) if (set.includes(c)) for (const d of set) if (d !== c) put("voice", i, likeOrig(orig, d));
    // 長音：おう／うう／えい 拿掉，或多加一個
    if (c === "う" && (O_ROW.has(prev) || U_ROW.has(prev))) put("long", i, "");
    else if (c === "い" && E_ROW.has(prev)) put("long", i, "");
    else if (O_ROW.has(c) && toHira(cs[i + 1] ?? "") !== "う") put("long", i + 1, likeOrig(orig, "う"), 0);
    if (c === "っ") put("geminate", i, "");
    else if (i > 0 && GEMINATE.has(c) && prev !== "っ" && prev !== "ん") put("geminate", i, likeOrig(orig, "っ") + orig);
  });
  return out;
}

// 同一行換一段（る→れ／ろ）：大小字、清濁音、長音、促音湊不到三個時才用（まるい、やね、かみ 這種字）
const ROWS = ["あいうえお", "かきくけこ", "がぎぐげご", "さしすせそ", "ざじずぜぞ", "たちつてと", "だぢづでど", "なにぬねの", "はひふへほ", "ばびぶべぼ", "ぱぴぷぺぽ", "まみむめも", "やゆよ", "らりるれろ", "わを"];
function vowelEdits(s: string): string[] {
  const cs = [...s];
  return cs.flatMap((orig, i) => {
    const row = ROWS.find((r) => r.includes(toHira(orig)));
    // 拗音前面的い段字（しゃ）換了會變成奇怪的組合，跳過
    if (!row || (SMALL[toHira(cs[i + 1] ?? "")] && toHira(cs[i + 1]) !== "っ")) return [];
    return [...row].filter((c) => c !== toHira(orig)).map((c) => [...cs.slice(0, i), likeOrig(orig, c), ...cs.slice(i + 1)].join(""));
  });
}

export type ConfusionKind = "清濁音" | "長音" | "促音" | "大小字" | "母音" | "讀音" | "意思";
const EDIT_LABEL: Record<Edit, ConfusionKind> = { size: "大小字", voice: "清濁音", long: "長音", geminate: "促音" };

/**
 * 選錯／寫錯的讀音錯在哪（跟出干擾選項同一套規則）：改一個地方就對得上的照那一種分；
 * 同一行換一段＝母音；其他（改了好幾處、完全不同）＝讀音；選的不是假名＝意思。
 */
export function confusionKind(correct: string, wrong: string): ConfusionKind {
  const kana = (x: string) => /^[ぁ-ゖァ-ヺー]+$/.test(x);
  if (!kana(wrong) || !kana(correct)) return "意思";
  const hira = (x: string) => [...x].map(toHira).join("");
  const w = hira(wrong);
  const hit = oneEdit(hira(correct)).find((e) => e.text === w);
  if (hit) return EDIT_LABEL[hit.kind];
  // 好幾個地方都是清濁音（しぜん→じせん）：拿掉濁點、半濁點後一樣
  const plain = (x: string) => x.normalize("NFD").replace(/[\u3099\u309a]/g, "");
  if (plain(hira(correct)) === plain(w)) return "清濁音";
  if (vowelEdits(hira(correct)).includes(w)) return "母音";
  return "讀音";
}

/** 三個看起來很像、但不對的讀音：先放大小字（しゃ→しや），再輪流拿清濁音、長音、促音 */
export function nearReadings(reading: string, seedText = reading, alsoRight: string[] = []): string[] {
  const rand = seeded(seedText);
  const found: string[] = [];
  // 讀音欄的其他讀法（なん／なに）也是對的，不能拿來當錯的選項
  const take = (xs: string[]) => {
    for (const x of xs) if (found.length < 3 && x && x !== reading && !alsoRight.includes(x) && !found.includes(x)) return void found.push(x);
  };
  const edits = oneEdit(reading);
  const byKind = (k: Edit) => shuffle(edits.filter((e) => e.kind === k).map((e) => e.text), rand);
  const lists = (["size", "voice", "long", "geminate"] as Edit[]).map(byKind);
  for (let round = 0; round < 3 && found.length < 3; round++) for (const l of lists) take(l.slice(round));
  // 還不夠三個：在改過的讀法上再改一次
  if (found.length < 3) take(shuffle(edits.flatMap((e) => oneEdit(e.text).map((x) => x.text)), rand));
  while (found.length < 3) {
    const before = found.length;
    take(shuffle(found.flatMap((f) => oneEdit(f).map((x) => x.text)), rand));
    if (found.length === before) break;
  }
  while (found.length < 3) {
    const before = found.length;
    take(shuffle(vowelEdits(reading), rand));
    if (found.length === before) break;
  }
  return found;
}

// ── 出題 ──────────────────────────────────────────────

const hasKanji = (s: string) => /[一-鿿々]/.test(s);

/** 讀音欄「なん／なに」：第一個是課本的讀音（正解），其餘是也對的讀法 */
export function otherReadings(raw: string): string[] {
  const first = readingKana(raw, "");
  const parts = raw
    .replace(/[（(［\[][^）)］\]]*[）)］\]]/g, "")
    .split(/[／/、,]/)
    .map((x) => x.replace(/[.\-〜～~\s]/g, "").trim());
  return [...new Set(parts)].filter((x) => x && x !== first && !hasKanji(x));
}

const altNote = (reading: string, alts: string[]) => (alts.length ? `也念 ${alts.join("、")}；這裡以課本的「${reading}」為準` : undefined);
const shortMeaning = (m: string) => m.split(/[；;]/)[0].trim();

/** 這題的選擇題；做不出四個選項就回傳 null（改出填空） */
export function choiceQuestion(item: RecallItem, pool: RecallItem[]): Choice | null {
  if (item.kind !== "vocab" && item.kind !== "n3") return null;
  const rand = seeded(item.id);
  const lang = item.kind === "vocab" ? item.lang : "ja";
  const reading = lang === "ja" ? readingKana(item.reading, "") : "";
  if (lang === "ja" && hasKanji(item.word) && reading && !hasKanji(reading)) {
    const alts = otherReadings(item.reading);
    const wrong = nearReadings(reading, item.id, alts);
    if (wrong.length < 3) return null;
    return { ask: "選出正確的讀音", options: shuffle([reading, ...wrong], rand), answer: reading, lang: "ja", note: altNote(reading, alts) };
  }
  // 英文、純假名：選中文意思
  const answer = shortMeaning(item.meaning);
  if (!answer) return null;
  const others = [...new Set(pool.filter((p) => p.id !== item.id && (p.kind === "vocab" || p.kind === "n3")).map((p) => shortMeaning(p.meaning)))].filter(
    (m) => m && m !== answer,
  );
  if (others.length < 3) return null;
  return { ask: "選出正確的中文意思", options: shuffle([answer, ...shuffle(others, rand).slice(0, 3)], rand), answer, lang: "zh" };
}

/** 漢字的一串選擇題：每個例詞考讀音（涵蓋音読み・訓読み的用法），最後考中文意思（意思和中文同字的不考）；全部答對才算對 */
export type KanjiStep = Choice & { prompt: string };

export function kanjiChoices(item: KanjiItem, pool: KanjiItem[]): KanjiStep[] {
  const rand = seeded(item.id);
  const steps: KanjiStep[] = [];
  const seen = new Set<string>();
  for (const ex of item.examples) {
    const reading = readingKana(ex.reading, "");
    if (seen.has(ex.word) || !hasKanji(ex.word) || !reading || hasKanji(reading)) continue;
    const alts = otherReadings(ex.reading);
    const wrong = nearReadings(reading, item.id + ex.word, alts);
    if (wrong.length < 3) continue;
    seen.add(ex.word);
    steps.push({ prompt: ex.word, ask: "選出正確的讀音", options: shuffle([reading, ...wrong], rand), answer: reading, lang: "ja", note: altNote(reading, alts) });
  }
  // 中文意思就是同一個字（歌→歌、体→身體）：考意思等於送分，只在意思和中文不同時才考（貝→貝類 照樣算同字）
  if (sameAsChinese(item.kanji, item.meaning)) return steps;
  const answer = shortMeaning(item.meaning);
  const others = [...new Set(pool.filter((p) => p.id !== item.id).map((p) => shortMeaning(p.meaning)))].filter((m) => m && m !== answer);
  if (answer && others.length >= 3)
    steps.push({ prompt: item.kanji, ask: "選出正確的中文意思", options: shuffle([answer, ...shuffle(others, rand).slice(0, 3)], rand), answer, lang: "zh" });
  return steps;
}
