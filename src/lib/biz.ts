// ビジネス講義（Notion「ビジネス講義」資料庫，一筆＝一課／一回）頁面內文 → App 用的結構
// 內文格式（Claude 轉寫講義時照這個寫）：
//   ## 🎯 目標            條列
//   ## 📒 單字表          表格：單字｜讀音｜中文
//   ## スクリプト         ### 標題（p.7），每段「人名：台詞｜中文」
//   ## 練習              ### 題組，條列「題目｜答：答案」
//   ## 💼 ビジネス重點     條列（聽解內容在職場的用處，中日混寫，顯示在授業用教材下方）
//   ## 重點句型           條列
//   ## ロールプレイ        ### 角色卡，條列是指示；「人名：台詞｜中文」是範例會話
//   ## 記述              ### 題目，條列是提示；「範例：…」是範例
import { parseTranscript, type TranscriptLine } from "./lessonAudio";

export type BizBlock = { type: string; text: string; cells?: string[] };
export type BizWord = { word: string; reading: string; zh: string };
export type BizScene = { title: string | null; lines: TranscriptLine[] };
/** note＝詳解（Notion 寫成「題目｜答：○｜解：…」） */
export type BizDrill = { title: string; items: { q: string; a: string | null; note?: string }[] };
export type BizRoleplay = { title: string; prompts: string[]; lines: TranscriptLine[] };
export type BizWriting = { title: string; prompts: string[]; example: string | null };
export type BizContent = {
  goals: string[];
  words: BizWord[];
  scripts: BizScene[];
  drills: BizDrill[];
  patterns: string[];
  bizNotes: string[];
  roleplays: BizRoleplay[];
  writings: BizWriting[];
  other: string[];
};

type Section = "goals" | "words" | "scripts" | "drills" | "patterns" | "bizNotes" | "roleplays" | "writings" | "other";

function sectionOf(heading: string): Section {
  if (heading.includes("目標")) return "goals";
  if (/ビジネス重點|ビジネス重点/.test(heading)) return "bizNotes";
  if (/單字|ことば|語彙/.test(heading)) return "words";
  if (/スクリプト|会話|會話/.test(heading)) return "scripts";
  if (heading.includes("練習")) return "drills";
  if (heading.includes("句型")) return "patterns";
  if (/ロールプレイ|ロールプレー/.test(heading)) return "roleplays";
  if (heading.includes("記述")) return "writings";
  return "other";
}

const LINE_TYPES = new Set(["paragraph", "bulleted_list_item", "numbered_list_item", "quote", "callout", "to_do"]);
/** 「人名：台詞」：說話者最多 12 字、不含句讀；「範例：」「答：」不算 */
const DIALOG = /^([^：:。、「」（）()\s]{1,12})[：:](.+)$/s;
const isDialog = (s: string) => DIALOG.test(s) && !/^(範例|答|例|ヒント|提示|注意)[：:]/.test(s);

export function parseBizPage(blocks: BizBlock[]): BizContent {
  const c: BizContent = { goals: [], words: [], scripts: [], drills: [], patterns: [], bizNotes: [], roleplays: [], writings: [], other: [] };
  let sec: Section | null = null;
  const scriptBlocks: { type: string; text: string }[] = [];
  let header: string[] | null = null;
  // 「範例：」之後的段落（郵件一行一段）都算範例，直到下一個標題
  let inExample = false;
  for (const b of blocks) {
    if (b.type.startsWith("heading")) inExample = false;
    const text = b.text.trim();
    if (b.type === "heading_1" || b.type === "heading_2") {
      sec = sectionOf(text);
      header = null;
      continue;
    }
    if (!sec) continue;
    if (sec === "words" && b.type === "table_row" && b.cells) {
      const cells = b.cells.map((x) => x.trim());
      if (!header) {
        header = cells;
        continue;
      }
      const col = (name: RegExp, fallback: number) => {
        const i = header!.findIndex((h) => name.test(h));
        return cells[i >= 0 ? i : fallback] ?? "";
      };
      const word = col(/單字|言葉|ことば/, 0);
      if (word) c.words.push({ word, reading: col(/讀音|読み|かな/, 1), zh: col(/中文|意思/, 2) });
      continue;
    }
    if (b.type === "heading_3") {
      if (sec === "scripts") scriptBlocks.push({ type: "heading_3", text });
      else if (sec === "drills") c.drills.push({ title: text, items: [] });
      else if (sec === "roleplays") c.roleplays.push({ title: text, prompts: [], lines: [] });
      else if (sec === "writings") c.writings.push({ title: text, prompts: [], example: null });
      else if (text) c.other.push(text);
      continue;
    }
    if (!LINE_TYPES.has(b.type) || !text) continue;
    switch (sec) {
      case "goals":
        c.goals.push(text);
        break;
      case "patterns":
        c.patterns.push(text);
        break;
      case "bizNotes":
        c.bizNotes.push(text);
        break;
      case "scripts":
        scriptBlocks.push({ type: "paragraph", text });
        break;
      case "drills": {
        const d = c.drills.at(-1) ?? (c.drills.push({ title: "", items: [] }), c.drills[0]);
        const [body, ...notes] = text.split(/｜解[：:]/);
        const [q, ...rest] = body.split(/｜答[：:]/);
        const item: BizDrill["items"][number] = { q: q.trim(), a: rest.join("").trim() || null };
        const note = notes.join("").trim();
        if (note) item.note = note;
        d.items.push(item);
        break;
      }
      case "roleplays": {
        const r = c.roleplays.at(-1) ?? (c.roleplays.push({ title: "", prompts: [], lines: [] }), c.roleplays[0]);
        if (isDialog(text.split("｜")[0])) r.lines.push(...parseTranscript([{ type: "paragraph", text }])[0].scenes[0].lines);
        else r.prompts.push(text);
        break;
      }
      case "writings": {
        const w = c.writings.at(-1) ?? (c.writings.push({ title: "", prompts: [], example: null }), c.writings[0]);
        const ex = /^範例[：:]\s*(.*)$/s.exec(text);
        const add = (t: string) => t && (w.example = w.example ? `${w.example}\n${t}` : t);
        if (ex) {
          inExample = true;
          add(ex[1].trim());
        } else if (inExample && b.type === "paragraph") add(text);
        else w.prompts.push(text);
        break;
      }
      case "words":
        break;
      default:
        c.other.push(text);
    }
  }
  c.scripts = parseTranscript(scriptBlocks).flatMap((p) => p.scenes);
  return c;
}

/** 單字庫「課次」：初中級 2課 → 「ビジネス 2課」；入門編 第1回 → 「入門編 第1回」 */
export const bizVocabLesson = (book: string, n: number) => (book === "入門編" ? `入門編 第${n}回` : `ビジネス ${n}課`);

/** 課的顯示名稱：「2課」「第1回」 */
export const bizLessonLabel = (book: string, n: number) => (book === "入門編" ? `第${n}回` : `${n}課`);

/** 要產音檔的句子：スクリプト和ロールプレイ範例會話的每句台詞（去重） */
export const bizSpeechLines = (c: BizContent) => [...new Set([...c.scripts.flatMap((s) => s.lines), ...c.roleplays.flatMap((r) => r.lines)].map((l) => l.text).filter((t) => t && t !== "⋮"))];

/** 念出來的文字：講義的填空記號照日本人念法（〇〇＝まるまる、△＝さんかく、□＝しかく）；顯示照原樣 */
export const bizSpeechText = (text: string) => text.replace(/[〇○]/g, "まる").replace(/△/g, "さんかく").replace(/[□◻]/g, "しかく");

/** 復習用教材的題組放「複習」分頁 */
export const isReviewDrill = (d: BizDrill) => d.title.includes("復習");
/** 沒有答案的題組（討論題、自由發表）收進「討論・參考」 */
export const isDiscussionDrill = (d: BizDrill) => !d.items.some((it) => it.a);
