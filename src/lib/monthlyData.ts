import "server-only";
// 月底回顧：讀一個月的數字（作答、日記、TED、記帳），寫進 Life Planner「Monthly Review」那個月的頁面內文（不改欄位）
import { DS } from "./config";
import { monthAttemptStats, today } from "./data";
import { formatJP } from "./dates";
import { monthSummary } from "./finance";
import { getCategories, monthTxns } from "./financeData";
import { monthEnd } from "./history";
import { getJournalRange } from "./journalData";
import { MONTHLY_MARKER, monthlyLines, monthlyNumbers, type MonthlyNumbers } from "./monthly";
import { hasNotion, notion, queryAll } from "./notion";

const useMock = () => !hasNotion() && process.env.MOCK === "1";

/** 一個月的數字；記帳、TED、日記讀不到的那一塊留空，不拖垮整個 */
export async function getMonthlyNumbers(month: string): Promise<{ numbers: MonthlyNumbers; errors: string[] }> {
  const from = `${month}-01`;
  const to = monthEnd(month);
  const errors: string[] = [];
  const safe = async <T,>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch (e) {
      errors.push(`${label}：${e instanceof Error ? e.message : String(e)}`);
      return fallback;
    }
  };
  const [stats, journal, ted, money] = await Promise.all([
    safe("作答紀錄", () => monthAttemptStats(month), {}),
    safe("日記", async () => Object.values(await getJournalRange(from, to)), []),
    useMock()
      ? 0
      : safe(
          "TED Log",
          async () =>
            (await queryAll(DS.tedLog, { and: [{ property: "完成日", date: { on_or_after: from } }, { property: "完成日", date: { on_or_before: to } }] }, undefined, 500, ["完成日"]))
              .length,
          0,
        ),
    safe("記帳", async () => monthSummary(await monthTxns(month), await getCategories()), null),
  ]);
  return { numbers: monthlyNumbers({ month, stats, journal, ted, money }), errors };
}

/** Monthly Review 裡這個月的頁面（Year＋Order） */
async function monthlyPage(month: string): Promise<string | null> {
  const [y, m] = month.split("-").map(Number);
  const pages = await queryAll(DS.monthlyReview, { and: [{ property: "Year", number: { equals: y } }, { property: "Order", number: { equals: m } }] }, undefined, 2, ["Month"]);
  return pages[0]?.id ?? null;
}

type Block = { id: string; type: string; callout?: { rich_text: { plain_text: string }[] } };

/**
 * 把這個月的數字寫成一個 callout 放進頁面：第一次放在最上面，之後找到上次寫的那塊、換成新的（位置不變）。
 * 回傳頁面網址。
 */
export async function writeMonthlyReview(month: string): Promise<string> {
  const pageId = await monthlyPage(month);
  const [y, m] = month.split("-").map(Number);
  if (!pageId) throw new Error(`Monthly Review 裡沒有 ${y} 年 ${m} 月的頁面（Year＝${y}、Order＝${m}），請先在 Notion 建好`);
  const { numbers } = await getMonthlyNumbers(month);
  const client = notion();
  const children: Block[] = [];
  let cursor: string | undefined;
  do {
    const res = await client.blocks.children.list({ block_id: pageId, start_cursor: cursor, page_size: 100 });
    children.push(...(res.results as unknown as Block[]));
    cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
  } while (cursor);
  const at = children.findIndex((b) => b.type === "callout" && (b.callout?.rich_text ?? []).map((t) => t.plain_text).join("").startsWith(MONTHLY_MARKER));
  const prev = at > 0 ? children[at - 1].id : null;
  if (at >= 0) await client.blocks.delete({ block_id: children[at].id });
  const rich = (content: string) => [{ type: "text" as const, text: { content } }];
  await client.blocks.children.append({
    block_id: pageId,
    position: prev ? { type: "after_block", after_block: { id: prev } } : { type: "start" },
    children: [
      {
        type: "callout",
        callout: {
          rich_text: rich(`${MONTHLY_MARKER}（App 寫於 ${formatJP(today())}，再按一次會更新）`),
          icon: { type: "emoji", emoji: "📊" },
          color: "gray_background",
          children: monthlyLines(numbers).map((l) => ({ type: "bulleted_list_item" as const, bulleted_list_item: { rich_text: rich(l) } })),
        },
      },
    ] as never,
  });
  return `https://www.notion.so/${pageId.replace(/-/g, "")}`;
}
