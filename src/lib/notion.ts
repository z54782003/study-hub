import "server-only";
import { Client, isFullPage } from "@notionhq/client";
import type { PageObjectResponse, QueryDataSourceParameters } from "@notionhq/client";
import { semaphore } from "./semaphore";

let client: Client | null = null;

export function hasNotion(): boolean {
  return Boolean(process.env.NOTION_TOKEN);
}

/**
 * 同一個伺服器實例同時最多幾個 Notion 請求。各頁的查詢、unstable_cache 背景重抓會疊在一起，
 * 一次全丟出去容易被限流（429，2026-12-16 首頁看過）；排隊的請求等前面的回來再送。
 */
export const NOTION_CONCURRENCY = 5;
/** 單一請求（拿到 slot 之後）最多等幾秒；SDK 預設 60 秒，比頁面能等的還久 */
const REQUEST_TIMEOUT_MS = 20_000;

const slots = semaphore(NOTION_CONCURRENCY);

/** 排隊＋逾時的 fetch：body 讀完才放出 slot，逾時就真的中止連線（不是只放棄等待） */
async function throttledFetch(url: string, init?: RequestInit): Promise<Response> {
  await slots.acquire();
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    const body = await res.text();
    return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
  } finally {
    slots.release();
  }
}

export function notion(): Client {
  if (!process.env.NOTION_TOKEN) throw new Error("NOTION_TOKEN 未設定");
  client ??= new Client({
    auth: process.env.NOTION_TOKEN,
    fetch: throttledFetch as never,
    // 排隊時間也算在 SDK 的逾時裡，所以比單一請求的逾時長
    timeoutMs: 45_000,
    // 429 的 retry-after 常是 59 秒：等那麼久頁面早就逾時了，最多等 8 秒重試一次就好
    retry: { maxRetries: 2, maxRetryDelayMs: 8_000 },
  });
  return client;
}

export type Page = PageObjectResponse;
type Filter = QueryDataSourceParameters["filter"];
type Sorts = QueryDataSourceParameters["sorts"];

/**
 * properties：只讀這幾個欄位（名稱）。大量頁面只要一兩欄時一定要給——
 * 單字庫 2000 筆讀全部欄位要 40 秒，只讀兩欄 9 秒。
 * max 預設 500，超過會被截斷（不報錯）：「應該全讀」的呼叫要給夠大的 max。
 */
export async function queryAll(dataSourceId: string, filter?: Filter, sorts?: Sorts, max = 500, properties?: string[]): Promise<Page[]> {
  const pages: Page[] = [];
  let cursor: string | undefined;
  do {
    const res = await notion().dataSources.query({
      data_source_id: dataSourceId,
      filter,
      sorts,
      start_cursor: cursor,
      page_size: Math.min(100, max),
      ...(properties ? { filter_properties: properties } : {}),
    });
    for (const r of res.results) if (isFullPage(r)) pages.push(r);
    cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
  } while (cursor && pages.length < max);
  return pages.slice(0, max); // max 不是 100 的倍數時最後一頁會多讀
}

export async function getPage(id: string): Promise<Page> {
  const p = await notion().pages.retrieve({ page_id: id });
  if (!isFullPage(p)) throw new Error(`無法讀取頁面 ${id}`);
  return p;
}

// ── 讀屬性 ──────────────────────────────────────────
type Prop = Page["properties"][string];

function prop(p: Page, name: string): Prop | undefined {
  return p.properties[name];
}

const plain = (rich: { plain_text: string }[]) => rich.map((r) => r.plain_text).join("");

export function text(p: Page, name: string): string {
  const v = prop(p, name);
  if (!v) return "";
  if (v.type === "title") return plain(v.title);
  if (v.type === "rich_text") return plain(v.rich_text);
  if (v.type === "url") return v.url ?? "";
  return "";
}

export function select(p: Page, name: string): string | null {
  const v = prop(p, name);
  if (v?.type === "select") return v.select?.name ?? null;
  if (v?.type === "status") return v.status?.name ?? null;
  return null;
}

export function multiSelect(p: Page, name: string): string[] {
  const v = prop(p, name);
  return v?.type === "multi_select" ? v.multi_select.map((o) => o.name) : [];
}

export function date(p: Page, name: string): string | null {
  const v = prop(p, name);
  if (v?.type === "date") return v.date?.start?.slice(0, 10) ?? null;
  if (v?.type === "formula" && v.formula.type === "date") return v.formula.date?.start?.slice(0, 10) ?? null;
  return null;
}

export function num(p: Page, name: string): number {
  const v = prop(p, name);
  return v?.type === "number" ? (v.number ?? 0) : 0;
}

/** 數字欄；沒填是 null（num() 會當成 0） */
export function numOrNull(p: Page, name: string): number | null {
  const v = prop(p, name);
  return v?.type === "number" ? v.number : null;
}

/** 檔案欄裡 Notion 託管的檔案（網址一小時後失效） */
export function files(p: Page, name: string): { name: string; url: string; expires: string | null }[] {
  const v = prop(p, name);
  if (v?.type !== "files") return [];
  return v.files.flatMap((f) => (f.type === "file" ? [{ name: f.name, url: f.file.url, expires: f.file.expiry_time ?? null }] : []));
}

export function relationIds(p: Page, name: string): string[] {
  const v = prop(p, name);
  return v?.type === "relation" ? v.relation.map((r) => r.id) : [];
}

/** 公式或彙總（rollup）算出來的數字；不是數字就 null */
export function computedNum(p: Page, name: string): number | null {
  const v = prop(p, name);
  if (v?.type === "formula" && v.formula.type === "number") return v.formula.number;
  if (v?.type === "rollup" && v.rollup.type === "number") return v.rollup.number;
  return null;
}

/** 公式算出來的文字 */
export function formulaText(p: Page, name: string): string {
  const v = prop(p, name);
  return v?.type === "formula" && v.formula.type === "string" ? (v.formula.string ?? "") : "";
}

export function checkbox(p: Page, name: string): boolean {
  const v = prop(p, name);
  return v?.type === "checkbox" ? v.checkbox : false;
}

// ── 寫屬性 ──────────────────────────────────────────
export const w = {
  date: (iso: string) => ({ date: { start: iso } }),
  select: (name: string) => ({ select: { name } }),
  status: (name: string) => ({ status: { name } }),
  number: (n: number) => ({ number: n }),
  checkbox: (b: boolean) => ({ checkbox: b }),
  title: (s: string) => ({ title: [{ text: { content: s } }] }),
  text: (s: string) => ({ rich_text: s ? [{ text: { content: s } }] : [] }),
  relation: (ids: string[]) => ({ relation: ids.map((id) => ({ id })) }),
};

export async function updatePage(id: string, properties: Record<string, unknown>) {
  // SDK 的屬性型別是龐大的 union，這裡集中轉型一次
  await notion().pages.update({ page_id: id, properties: properties as never });
}

/** 一次最多跑 limit 個（Notion 平均每秒 3 個請求，短時間衝高可以，但別一次全丟） */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}
