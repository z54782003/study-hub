// 每課單字表 PDF（scripts/vocab-pdf.ts）的純邏輯：課本索引「📒 單字表」表格／單字庫 → 卡片資料 → HTML（Chrome 印成 PDF）
// 版面照 2026-10 的「初中級單字表_L1-L12.pdf」：課標題橫跨兩欄，ST 小節標題，每個詞一張卡（左：編號・單字・讀音・標籤；右：中文・搭配・相關，⚠ 注意整列）
import { normWord } from "./lessonOrder";
import { glossParts, parseUsage, verbType } from "./usage";

export type PdfWord = {
  word: string;
  reading: string;
  tags: string[];
  meaning: string;
  /** 搭配（日文，可能帶「：中文」） */
  collocations: string[];
  /** 相關（「↔ 忘れる」顯示成反義） */
  related: string[];
  notes: string[];
  sentence?: string;
  source?: string;
};
export type PdfSection = { no: string; title: string; pages: string; words: PdfWord[] };
export type PdfLesson = { book: string; lesson: number; title: string; pages: string; sections: PdfSection[]; total: number };

/** 單字庫一頁（腳本從 Notion 讀出來的欄位） */
export type DbWord = { word: string; reading: string; meaning: string; pos: string | null; conj: string | null; usage: string; example: string };

/** 「13-1｜町で見かけた子どもたち（p.178–181）」→ { no: "13-1", title, pages: "p.178–181" }；「補｜話読聞書…」no＝「補」 */
export function parseSectionHeading(h: string): { no: string; title: string; pages: string } {
  const pages = /[（(](p\.[^）)]*)[）)]\s*$/.exec(h)?.[1] ?? "";
  const body = h.replace(/[（(]p\.[^）)]*[）)]\s*$/, "").trim();
  const [no, ...rest] = body.split("｜");
  return rest.length ? { no: no.trim(), title: rest.join("｜").trim(), pages } : { no: "", title: body, pages };
}

/** 「初中級課本索引｜L13 親の気持ち・子の気持ち（p.177–188）」→ { title: "親の気持ち・子の気持ち", pages: "p.177–188" } */
export function parseIndexTitle(t: string): { title: string; pages: string } {
  const pages = /[（(](p\.[^）)]*)[）)]\s*$/.exec(t)?.[1] ?? "";
  const title = t.replace(/[（(]p\.[^）)]*[）)]\s*$/, "").replace(/^.*?課本索引｜L\d+\s*/, "").trim();
  return { title, pages };
}

// 搭配「面接に来る／行く」是一條（／ 是替換），只用換行分
const splitList = (s: string) =>
  s
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

/** 索引表一列（表頭→值）→ 卡片；欄位用表頭名稱找，順序不同也可以 */
export function rowToWord(row: Record<string, string>): PdfWord | null {
  const word = (row["單字"] ?? "").trim();
  if (!word) return null;
  const tags = (row["標籤"] ?? "")
    .split(/[・、,，\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const sentence = (row["課本原句"] ?? "").trim();
  return {
    word,
    reading: (row["讀音"] ?? "").trim(),
    tags,
    meaning: (row["中文"] ?? "").trim(),
    collocations: splitList(row["搭配"] ?? ""),
    related: (row["相關"] ?? "").trim() ? [(row["相關"] ?? "").trim()] : [],
    notes: splitList(row["⚠注意"] ?? row["注意"] ?? ""),
    sentence: sentence && !/^[—-]/.test(sentence) ? sentence : undefined,
    source: (row["出處"] ?? "").trim() || undefined,
  };
}

const POS_TAG: Record<string, string> = {
  "n. 名詞": "名",
  "v. 動詞": "動",
  "adj. 形容詞": "形",
  "adv. 副詞": "副",
  "phr. 片語": "片語",
  "idiom 慣用": "慣用",
  "conj. 連接詞": "接續",
  "pron. 代名詞": "代",
};
const CONJ_TAG: Record<string, string> = { 五段: "I類", 一段: "II類", サ変: "III類", カ変: "III類", い形: "い形", な形: "な形" };

/** 單字庫一頁 → 卡片：標籤取詞性＋日文活用＋（自）（他）；搭配・用法拆成搭配／相關／⚠ */
export function dbToWord(w: DbWord): PdfWord {
  const { meaning, type } = verbType(w.meaning);
  const tags = [w.pos && POS_TAG[w.pos], w.conj && CONJ_TAG[w.conj], type === "自動詞" ? "自" : type === "他動詞" ? "他" : null].filter((t): t is string => Boolean(t));
  const collocations: string[] = [];
  const related: string[] = [];
  const notes: string[] = [];
  for (const u of parseUsage(w.usage)) {
    if (!u.note) collocations.push(u.zh ? `${u.ja}：${u.zh}` : u.ja);
    else if (/^相關[：:]/.test(u.ja)) related.push(u.ja.replace(/^相關[：:]\s*/, ""));
    else if (/^語源[：:]/.test(u.ja)) related.push(u.ja);
    else notes.push(u.ja);
  }
  return { word: w.word, reading: w.reading, tags, meaning, collocations, related, notes, sentence: w.example || undefined };
}

/** 單字庫「搭配・用法」裡的外來語來源（「・語源：英語 homepage（首頁）」，單字卡顯示的那一行） */
export const dbOrigins = (usage: string) => parseUsage(usage).flatMap((u) => (u.note && /^語源[：:]/.test(u.ja) ? [u.ja] : []));

/** 索引表的字缺讀音、中文時，用單字庫補；外來語來源照單字卡，取單字庫的「語源」 */
export function fillFromDb(word: PdfWord, db: DbWord | undefined): PdfWord {
  if (!db) return word;
  const origins = word.related.some((r) => /^語源/.test(r)) ? [] : dbOrigins(db.usage);
  return { ...word, reading: word.reading || db.reading, meaning: word.meaning || verbType(db.meaning).meaning, related: [...word.related, ...origins] };
}

/** 單字庫裡有、索引表上沒有的字（課堂補充） */
export function extraWords(sections: PdfSection[], db: DbWord[]): DbWord[] {
  const inBook = new Set(sections.flatMap((s) => s.words.map((w) => normWord(w.word))));
  return db.filter((w) => w.word && !inBook.has(normWord(w.word)));
}

// ── HTML ─────────────────────────────────────────

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** 「漢字（かな）」→ <ruby>；其他照原樣（相關欄「人（ひと）」這種也會變成振假名） */
export function rubyHtml(text: string): string {
  const re = /([一-鿿々〆ヶ]+)[（(]([぀-ゟ゠-ヿー]+)[）)]/g;
  let out = "";
  let last = 0;
  for (const m of text.matchAll(re)) {
    out += esc(text.slice(last, m.index)) + `<ruby>${esc(m[1])}<rt>${esc(m[2])}</rt></ruby>`;
    last = m.index! + m[0].length;
  }
  return out + esc(text.slice(last));
}

const tagClass = (t: string) =>
  /尊敬|謙讓|謙譲|丁寧/.test(t) ? "t-keigo" : /招呼|あいさつ|挨拶|慣用|句型/.test(t) ? "t-phrase" : /類|^自$|^他$|形$/.test(t) ? "t-verb" : "t-pos";

const kanaOnly = (s: string) => /^[぀-ゟ゠-ヿー・〜～\s()（）]+$/.test(s);

function cardHtml(w: PdfWord, n: number, opts: { sentences: boolean }): string {
  const showReading = w.reading && !(kanaOnly(w.word) && w.reading.replace(/\s/g, "") === w.word.replace(/[・\s]/g, ""));
  const tags = w.tags.map((t) => `<span class="tag ${tagClass(t)}">${esc(t)}</span>`).join("");
  const lines = [
    ...w.collocations.map((c) => {
      const [ja, ...zh] = c.split(/[：:]/);
      return `<div class="ln"><span class="lb">搭配</span><span lang="ja">${rubyHtml(ja)}</span>${zh.length ? `<span class="zh">${esc(zh.join("："))}</span>` : ""}</div>`;
    }),
    ...w.related.map((r) =>
      /^↔/.test(r)
        ? `<div class="ln"><span class="lb">反義</span><span lang="ja">${rubyHtml(r.replace(/^↔\s*/, ""))}</span></div>`
        : /^語源/.test(r)
          ? `<div class="ln"><span class="lb">語源</span>${glossParts(r.replace(/^語源[：:]\s*/, "")).map((p) => (p.zh ? `<span class="zh">${esc(p.text)}</span>` : `<span>${esc(p.text)}</span>`)).join("")}</div>`
          : `<div class="ln"><span class="lb">相關</span><span lang="ja">${rubyHtml(r)}</span></div>`,
    ),
    ...(opts.sentences && w.sentence ? [`<div class="ln sent"><span class="lb">原句</span><span lang="ja">${rubyHtml(w.sentence)}</span></div>`] : []),
  ].join("");
  const notes = w.notes.map((x) => `<div class="note">⚠ ${rubyHtml(x)}</div>`).join("");
  return `<div class="card"><div class="row"><div class="l"><span class="no">${n}</span><div><div class="w${[...w.word].length > 6 ? " long" : ""}" lang="ja">${esc(w.word)}</div><div class="rd" lang="ja">${showReading ? `<span>${esc(w.reading)}</span>` : ""}${tags}</div></div></div><div class="r"><div class="mn">${esc(w.meaning)}</div>${lines}</div></div>${notes}</div>`;
}

function lessonHtml(l: PdfLesson, opts: { sentences: boolean }): string {
  let n = 0;
  const sections = l.sections
    .map(
      (s) =>
        `<div class="sec"><span class="sno">${esc(s.no || "・")}</span><span class="stt" lang="ja">${esc(s.title)}</span><span class="spg">${esc(s.pages)}</span></div>` +
        s.words.map((w) => cardHtml(w, ++n, opts)).join(""),
    )
    .join("");
  return `<section class="lesson"><header><span class="badge">第${l.lesson}課</span><span class="ltitle" lang="ja">${esc(l.title)}</span><span class="meta">${esc(l.pages)}${l.pages ? "　" : ""}共 ${l.total} 語</span></header><div class="cols">${sections}</div></section>`;
}

export function vocabPdfHtml(lessons: PdfLesson[], opts: { sentences?: boolean; footer: string }): string {
  const o = { sentences: Boolean(opts.sentences) };
  return `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><title>${esc(opts.footer)}</title><style>
@page { size: A4; margin: 11mm 10mm 13mm; @bottom-center { content: "${opts.footer.replace(/"/g, "")}　" counter(page) " / " counter(pages); font: 7.5pt "PingFang TC", sans-serif; color: #888; } }
* { box-sizing: border-box; }
body { margin: 0; font: 9pt/1.45 "PingFang TC", "Hiragino Sans", sans-serif; color: #1f2933; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
[lang="ja"] { font-family: "Hiragino Sans", "Hiragino Kaku Gothic ProN", sans-serif; }
.lesson { break-before: page; }
.lesson:first-child { break-before: auto; }
header { display: flex; align-items: center; gap: 10px; border-bottom: 2px solid #34506e; padding-bottom: 5px; margin-bottom: 8px; }
.badge { background: #34506e; color: #fff; font-weight: 700; font-size: 14pt; padding: 3px 10px; border-radius: 5px; }
.ltitle { font-size: 17pt; font-weight: 700; }
.meta { margin-left: auto; color: #6b7785; font-size: 9pt; }
.cols { column-count: 2; column-gap: 14px; column-rule: 1px solid #e3e7ec; }
.sec { display: flex; align-items: baseline; gap: 8px; border-bottom: 1.5px solid #34506e; margin: 8px 0 5px; padding-bottom: 2px; break-after: avoid; break-inside: avoid; }
.sno { background: #e4ecf5; color: #34506e; font-weight: 700; padding: 0 6px; border-radius: 3px; }
.stt { font-weight: 700; font-size: 11pt; }
.spg { margin-left: auto; color: #6b7785; font-size: 8pt; }
.card { background: #f6f7f9; border-radius: 4px; padding: 5px 7px; margin-bottom: 4px; break-inside: avoid; }
.row { display: flex; gap: 8px; }
.l { width: 46%; display: flex; gap: 6px; border-right: 1.5px solid #dde2e8; padding-right: 6px; }
.no { color: #8a96a3; font-size: 8pt; min-width: 14px; padding-top: 3px; }
.w { font-size: 12.5pt; font-weight: 700; line-height: 1.25; word-break: break-all; }
.w.long { font-size: 10pt; }
.rd { color: #2f6fae; font-size: 8.5pt; display: flex; flex-wrap: wrap; gap: 3px; align-items: center; margin-top: 1px; }
.r { flex: 1; min-width: 0; }
.mn { font-weight: 700; font-size: 9.5pt; }
.ln { font-size: 8.3pt; color: #3d4752; margin-top: 1px; }
.lb { display: inline-block; font-size: 6.5pt; color: #7b8794; border: 1px solid #c8cfd6; border-radius: 2px; padding: 0 2px; margin-right: 4px; vertical-align: 1px; }
.zh { color: #6b7785; margin-left: 4px; }
.sent { color: #52606d; }
.tag { font-size: 6.8pt; border: 1px solid; border-radius: 2px; padding: 0 3px; line-height: 1.4; }
.t-pos { color: #66717d; border-color: #b8c0c8; }
.t-verb { color: #2e7d4f; border-color: #8cc5a3; background: #eef8f1; }
.t-keigo { color: #b0365a; border-color: #e3a3b6; background: #fcf0f3; }
.t-phrase { color: #a6680c; border-color: #e7c27d; background: #fdf6e7; }
.note { background: #fdf1e3; color: #b4591a; font-size: 8pt; border-radius: 3px; padding: 1px 6px; margin-top: 3px; }
ruby rt { font-size: 0.55em; color: #6b7785; }
</style></head><body>${lessons.map((l) => lessonHtml(l, o)).join("")}</body></html>`;
}
