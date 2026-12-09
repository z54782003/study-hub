// 課堂筆記頁「## 文法（全部）」：「**① 〜ために、〜（目的）**」一段＋底下條列「句型：…」「說明：…」「例：…」「⚠️易錯：…」
// 只留句型・說明・兩個例句・易錯；逐字稿、出處等不顯示。例句可以寫在條列裡（「／」分句）或緊接著的表格。

export type Seg = { text: string; bold: boolean };
/** 表格：rows 是每列每格的文字；header＝第一列是標題列 */
export type NoteBlock = { type: string; segs: Seg[]; children?: NoteBlock[]; rows?: Seg[][][]; header?: boolean };
export type Example = { ja: Seg[]; note: string };
export type GrammarPoint = { no: string; title: string; pattern: Seg[][]; explain: Seg[][]; examples: Example[]; mistakes: Seg[][] };

const EXAMPLES = 2;
const CIRCLED = /^\s*([①-⑳])\s*/;
const plain = (segs: Seg[]) => segs.map((s) => s.text).join("");
const hasText = (segs: Seg[]) => plain(segs).trim() !== "" && !/^[—\-–]$/.test(plain(segs).trim());

/** 開頭的「標籤：」切掉（例如「句型」「⚠️易錯」「例（老師）」） */
function splitLabel(segs: Seg[]): { label: string | null; segs: Seg[] } {
  const m = /^([^：:]{1,14})[：:]\s*/.exec(plain(segs));
  if (!m || /[、。]/.test(m[1])) return { label: null, segs };
  let cut = m[0].length;
  const rest: Seg[] = [];
  for (const s of segs) {
    if (cut >= s.text.length) {
      cut -= s.text.length;
      continue;
    }
    rest.push({ ...s, text: s.text.slice(cut) });
    cut = 0;
  }
  return { label: m[1].trim(), segs: rest };
}

type Kind = "pattern" | "explain" | "examples" | "mistakes";
function kindOf(label: string): Kind | null {
  if (label.includes("句型")) return "pattern";
  if (/說明|内容|內容/.test(label)) return "explain";
  if (label.startsWith("例")) return "examples";
  if (label.includes("易錯")) return "mistakes";
  return null; // 逐字、出處…不顯示
}

/** 條列底下的子條列攤平成一行一行 */
const lines = (blocks: NoteBlock[] = []): Seg[][] => blocks.flatMap((b) => [b.segs, ...lines(b.children)].filter(hasText));

/** 「例：A。／B。」用「／」分句 */
export function splitSentences(segs: Seg[]): Seg[][] {
  const out: Seg[][] = [[]];
  for (const s of segs)
    s.text.split("／").forEach((part, i) => {
      if (i > 0) out.push([]);
      if (part) out.at(-1)!.push({ ...s, text: part });
    });
  return out.filter(hasText);
}

/** 例句表格：「出處」「理由」不要；「說明」「中文」當補充；其他欄（例句／問／答／推薦）用「→」接起來 */
function tableExamples(t: NoteBlock): Example[] {
  const rows = t.rows ?? [];
  const head = t.header ? rows[0].map(plain) : null;
  const body = t.header ? rows.slice(1) : rows;
  const jaCols = head ? head.flatMap((h, i) => (/出處|說明|備註|理由|中文/.test(h) ? [] : [i])) : [0];
  const noteCol = head ? head.findIndex((h) => /說明|中文/.test(h)) : -1;
  const rows2 = body.flatMap((r) => {
    const parts = jaCols.map((i) => r[i] ?? []).filter(hasText);
    if (!parts.length) return [];
    const ja = parts.flatMap((p, i) => (i ? [{ text: " → ", bold: false }, ...p] : p));
    return [{ ja, note: noteCol >= 0 && r[noteCol] && hasText(r[noteCol]) ? plain(r[noteCol]) : "", full: parts.length === jaCols.length }];
  });
  // 問答都有的列先用（「—」只有答的列排後面）
  return [...rows2.filter((r) => r.full), ...rows2.filter((r) => !r.full)].map(({ ja, note }) => ({ ja, note }));
}

const LIST = ["bulleted_list_item", "numbered_list_item", "paragraph"];

/** 標題後面的出處括號（📕p.158［1］／📗別冊…）不顯示 */
const cleanTitle = (t: string) =>
  t
    .replace(/[，,]\s*[📕📗📘][^（()）]*(?=[）)]\s*$)/u, "") // （同時進行，📕p.159）→（同時進行）
    .replace(/[（(]\s*[📕📗📘][^（()）]*[）)]\s*$/u, "") // （📕p.158［1］／📗別冊）整個拿掉
    .trim();

export function parseNoteGrammar(blocks: NoteBlock[]): GrammarPoint[] {
  const out: GrammarPoint[] = [];
  let inGrammar = false;
  let kind: Kind | null = null;
  const walk = (b: NoteBlock) => {
    const text = plain(b.segs).trim();
    const m = CIRCLED.exec(text);
    // 「① 〜ために」可以是段落，也可以是條列（底下的子條列是句型・說明・例句…）
    if (LIST.includes(b.type) && m) {
      out.push({ no: m[1], title: cleanTitle(text.slice(m[0].length)), pattern: [], explain: [], examples: [], mistakes: [] });
      kind = null;
      for (const c of b.children ?? []) walk(c);
      return;
    }
    item(b, text);
  };
  const item = (b: NoteBlock, text: string) => {
    const point = out.at(-1);
    if (!point) return;
    if (b.type === "table") {
      if (kind === "examples") point.examples.push(...tableExamples(b));
      return;
    }
    if (!LIST.includes(b.type) || !text) return;
    let { label, segs } = splitLabel(b.segs);
    // 「A：」「B：」這種一個字的對話標籤是內文，不切換類型也不去掉
    if (label !== null && label.length <= 1 && !kindOf(label)) ({ label, segs } = { label: null, segs: b.segs });
    if (label !== null) kind = kindOf(label);
    if (!kind) return;
    const ls = [segs, ...lines(b.children)].filter(hasText);
    if (kind === "examples") point.examples.push(...ls.flatMap(splitSentences).map((ja) => ({ ja, note: "" })));
    else point[kind].push(...ls);
  };
  for (const b of blocks) {
    const text = plain(b.segs).trim();
    if (b.type === "heading_1" || b.type === "heading_2") {
      inGrammar = text.includes("文法");
      continue;
    }
    if (inGrammar) walk(b);
  }
  for (const p of out) p.examples = p.examples.slice(0, EXAMPLES);
  return out;
}

/** 重點＝筆記裡的粗體：每行只留粗體片段（太短的像「な」「ので」是句中強調，略過）；整段都沒粗體就原樣 */
export function keyPoints(lines: Seg[][]): Seg[][] {
  const out = lines.flatMap((l) => {
    const bold = l.filter((s) => s.bold && s.text.trim().length >= 3).map((s) => s.text.trim().replace(/[。，、]$/, ""));
    return bold.length ? [[{ text: bold.join("；"), bold: false }]] : [];
  });
  return out.length ? out : lines;
}

export type NoteCallout = { title: string; warn: boolean; lines: Seg[][] };

/** 筆記最上面的「🎯 今日重點」「⚠️ 今日要注意」callout：標題＋底下每一行 */
export function noteCallouts(blocks: NoteBlock[]): NoteCallout[] {
  return blocks.flatMap((b) => {
    if (b.type !== "callout") return [];
    let title = plain(b.segs).trim();
    let kids = b.children ?? [];
    // 標題也可能寫在 callout 裡第一行
    if (!title && kids[0]) [title, kids] = [plain(kids[0].segs).trim(), kids.slice(1)];
    if (!/重點|要注意/.test(title)) return [];
    return [{ title: title.replace(/（[^）]*）$/, ""), warn: title.includes("注意"), lines: lines(kids) }];
  });
}
