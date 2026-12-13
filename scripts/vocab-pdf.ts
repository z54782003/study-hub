/**
 * 每課單字表 PDF（只在本機跑，不部署）。版面照 2026-10 的「初中級單字表_L1-L12.pdf」。
 *
 * 資料來源：
 *   1. 課本索引頁「📒 單字表」：### 小節（13-1｜…（p.178–181））底下的表格（# 單字 讀音 標籤 中文 搭配 相關 ⚠注意 課本原句 出處），照課本順序
 *   2. 單字庫（課次＝「初中級 L13」）：索引表缺讀音／中文時補上；外來語的「語源」照單字卡從「搭配・用法」取；
 *      --extra 才把單字庫有、表上沒有的字（課堂補充）放在最後一節「課堂補充」
 *   這一課沒有索引頁或單字表時，整課改從單字庫產生（照加入順序，標籤取詞性＋日文活用，搭配・用法拆成搭配／相關／⚠）。
 *
 * 用法（study-hub 資料夾，.env.local 要有 NOTION_TOKEN；要有 Google Chrome）：
 *   npx tsx scripts/vocab-pdf.ts --book 初中級 --lessons 1-15
 *   npx tsx scripts/vocab-pdf.ts --book 初中級 --lessons 13 --sentences   （加課本原句）
 *   --extra   加上課堂補充（單字庫有、課本單字表沒有的字；預設只放課本的字）
 *   --out 檔名.pdf   預設 ~/Documents/學習資料/日本語/できる日本語 <書>/05 產出/<書>單字表_L<起>-L<迄>.pdf
 *                    （沒有這個資料夾就放 vocab-pdf-out/，不進 git：內容是課本單字，有版權）
 * 同名 .html 留在 vocab-pdf-out/ 方便除錯。
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { Client, isFullPage } from "@notionhq/client";
import type { PageObjectResponse } from "@notionhq/client";
import { findChildPages, type TreeBlock } from "../src/lib/childPages";
import { DS, TEXTBOOK_INDEX_PARENTS } from "../src/lib/config";
import { normWord } from "../src/lib/lessonOrder";
import {
  dbToWord,
  extraWords,
  fillFromDb,
  parseIndexTitle,
  parseSectionHeading,
  rowToWord,
  vocabPdfHtml,
  type DbWord,
  type PdfLesson,
  type PdfSection,
  type PdfWord,
} from "../src/lib/vocabPdf";

const argv = process.argv.slice(2);
const flag = (n: string) => argv.includes(`--${n}`);
const opt = (n: string) => argv.find((_, i) => argv[i - 1] === `--${n}`);
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT = "vocab-pdf-out";

function die(msg: string): never {
  console.error(`\n✗ ${msg}`);
  process.exit(1);
}
function loadEnv() {
  for (const f of [".env.local", ".env"]) {
    if (!existsSync(f)) continue;
    for (const line of readFileSync(f, "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}
function lessonRange(s: string): number[] {
  return s.split(",").flatMap((part) => {
    const [a, b] = part.split("-").map((x) => Number(x.replace(/^L/i, "")));
    if (!a || (b !== undefined && !b)) die(`--lessons 看不懂：${s}（例：1-15、3,5,7）`);
    return Array.from({ length: (b ?? a) - a + 1 }, (_, i) => a + i);
  });
}

loadEnv();
const book = opt("book") ?? "初中級";
const lessons = lessonRange(opt("lessons") ?? die("要給 --lessons，例：--lessons 1-15"));
if (!process.env.NOTION_TOKEN) die("沒有 NOTION_TOKEN（放在 study-hub 的 .env.local）");
if (!existsSync(CHROME)) die(`找不到 Google Chrome：${CHROME}`);
const notion = new Client({ auth: process.env.NOTION_TOKEN });

async function retry<T>(label: string, fn: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const status = (e as { status?: number }).status ?? 0;
      if (i >= 4 || (status && status !== 429 && status < 500)) throw e;
      console.warn(`  ${label}：${status || (e as Error).message}，${2 ** i} 秒後重試`);
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
    }
  }
}
type Block = TreeBlock & Record<string, unknown>;
async function children(id: string): Promise<Block[]> {
  const out: Block[] = [];
  let cursor: string | undefined;
  do {
    const res = await retry("讀取區塊", () => notion.blocks.children.list({ block_id: id, start_cursor: cursor, page_size: 100 }));
    out.push(...(res.results as unknown as Block[]));
    cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
  } while (cursor);
  return out;
}
const richText = (b: Block) => ((b[b.type] as { rich_text?: { plain_text: string }[] })?.rich_text ?? []).map((t) => t.plain_text).join("");
const cellText = (c: { plain_text: string }[]) => c.map((t) => t.plain_text).join("").trim();

/** 課本索引「📒 單字表」→ 小節＋卡片；沒有就回 null */
async function indexSections(pageId: string): Promise<PdfSection[] | null> {
  const blocks = await children(pageId);
  const start = blocks.findIndex((b) => b.type === "heading_2" && richText(b).includes("單字表"));
  if (start < 0) return null;
  const sections: PdfSection[] = [];
  for (const b of blocks.slice(start + 1)) {
    if (b.type === "heading_2" || b.type === "heading_1") break;
    if (b.type === "heading_3") sections.push({ ...parseSectionHeading(richText(b)), words: [] });
    if (b.type !== "table") continue;
    const rows = (await children(b.id)).flatMap((r) => (r.type === "table_row" ? [(r.table_row as { cells: { plain_text: string }[][] }).cells.map(cellText)] : []));
    const head = rows[0] ?? [];
    if (!head.includes("單字")) continue;
    if (!sections.length) sections.push({ no: "", title: "", pages: "", words: [] });
    for (const r of rows.slice(1)) {
      const w = rowToWord(Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
      if (w) sections.at(-1)!.words.push(w);
    }
  }
  const out = sections.filter((s) => s.words.length);
  return out.length ? out : null;
}

const text = (p: PageObjectResponse, name: string) => {
  const v = p.properties[name];
  if (v?.type === "title") return v.title.map((t) => t.plain_text).join("");
  if (v?.type === "rich_text") return v.rich_text.map((t) => t.plain_text).join("");
  return "";
};
const select = (p: PageObjectResponse, name: string) => {
  const v = p.properties[name];
  return v?.type === "select" ? (v.select?.name ?? null) : null;
};
async function dbWords(lesson: string): Promise<DbWord[]> {
  const out: DbWord[] = [];
  let cursor: string | undefined;
  do {
    const res = await retry("讀取單字庫", () =>
      notion.dataSources.query({
        data_source_id: DS.vocab,
        filter: { and: [{ property: "語言", select: { equals: "🇯🇵 日文" } }, { property: "課次", select: { equals: lesson } }] } as never,
        sorts: [{ timestamp: "created_time", direction: "ascending" }],
        start_cursor: cursor,
        page_size: 100,
      }),
    );
    for (const p of res.results.filter(isFullPage))
      out.push({ word: text(p, "單字"), reading: text(p, "音標/假名"), meaning: text(p, "中文翻譯"), pos: select(p, "詞性"), conj: select(p, "日文活用"), usage: text(p, "搭配・用法"), example: text(p, "例句") });
    cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
  } while (cursor);
  return out;
}

async function main() {
  console.log(`找課本索引頁…`);
  const prefix = book === "初級" ? "課本索引" : `${book}課本索引`;
  const pages = await findChildPages(TEXTBOOK_INDEX_PARENTS, (id) => children(id), {
    onError: (p, e) => console.warn(`  讀不到 ${p}（integration 有連線嗎？）`, e instanceof Error ? e.message : e),
  });
  const findIndex = (n: number) => pages.find((p) => p.title.replace(/^\S*?(?=(?:初中級|中級)?課本索引)/, "").startsWith(`${prefix}｜L${n} `));

  const out: PdfLesson[] = [];
  for (const n of lessons) {
    const lessonName = `${book} L${n}`;
    const page = findIndex(n);
    const [sections, db] = await Promise.all([page ? indexSections(page.id) : Promise.resolve(null), dbWords(lessonName)]);
    const dbBy = new Map(db.map((w) => [normWord(w.word), w]));
    const head = page ? parseIndexTitle(page.title) : { title: "", pages: "" };
    let secs: PdfSection[];
    if (sections) {
      secs = sections.map((s) => ({ ...s, words: s.words.map((w) => fillFromDb(w, dbBy.get(normWord(w.word)))) }));
      const extra = flag("extra") ? extraWords(sections, db) : [];
      if (extra.length) secs.push({ no: "補", title: "課堂補充（單字庫）", pages: "", words: extra.map(dbToWord) });
      const missing = sections.flatMap((s) => s.words).filter((w) => !dbBy.has(normWord(w.word)));
      console.log(`  L${n}：索引表 ${sections.reduce((a, s) => a + s.words.length, 0)} 語${flag("extra") ? `＋課堂補充 ${extra.length}` : ""}；單字庫沒有的 ${missing.length}${missing.length ? `（${missing.map((w) => w.word).slice(0, 8).join("、")}${missing.length > 8 ? "…" : ""}）` : ""}`);
    } else if (db.length) {
      secs = [{ no: "", title: "", pages: "", words: db.map(dbToWord) }];
      console.log(`  L${n}：${page ? "索引頁沒有「📒 單字表」" : "找不到索引頁"}，改用單字庫 ${db.length} 語`);
    } else {
      console.warn(`  L${n}：索引表和單字庫都沒有字，跳過`);
      continue;
    }
    const total = secs.reduce((a, s) => a + s.words.length, 0);
    out.push({ book, lesson: n, title: head.title, pages: head.pages, sections: secs, total });
  }
  if (!out.length) die("沒有任何一課有字");

  mkdirSync(OUT, { recursive: true });
  const range = out.length === 1 ? `L${out[0].lesson}` : `L${out[0].lesson}-L${out.at(-1)!.lesson}`;
  // 預設存到教材資料夾的「05 產出」（Notion 助教手冊「新教材導入流程」定的位置），沒有這個資料夾才放 vocab-pdf-out/
  const bookDir = join(homedir(), "Documents/學習資料/日本語", `できる日本語 ${book}`, "05 產出");
  const pdf = resolve(opt("out") ?? join(existsSync(bookDir) ? bookDir : OUT, `${book}單字表_${range}.pdf`));
  const html = join(OUT, basename(pdf).replace(/\.pdf$/i, "") + ".html");
  writeFileSync(html, vocabPdfHtml(out, { sentences: flag("sentences"), footer: `できる日本語 ${book}｜每課單字表` }));
  // Chrome 沒有「文件」資料夾的權限（macOS 隱私保護），寫進去會默默失敗：先印到 vocab-pdf-out/，再由這支腳本複製過去
  const tmp = resolve(OUT, basename(pdf));
  if (tmp !== pdf) rmSync(tmp, { force: true });
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${tmp}`, `file://${resolve(html)}`], { stdio: "ignore" });
  if (!existsSync(tmp)) die(`Chrome 沒有產生 PDF：${tmp}`);
  if (tmp !== pdf) {
    copyFileSync(tmp, pdf);
    rmSync(tmp);
  }
  const words: PdfWord[] = out.flatMap((l) => l.sections.flatMap((s) => s.words));
  console.log(`\n✓ ${pdf}（${out.length} 課、${words.length} 語）`);
}

main().catch((e) => die(e instanceof Error ? e.stack ?? e.message : String(e)));
