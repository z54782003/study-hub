// N2 文法（4 月期每天 1 個）的純邏輯：今天出哪一個、例句怎麼拆、哪些到期要複習
import { addDays } from "./dates";

export const N2_STATUSES = ["未學", "學習中", "熟悉", "精通", "忘記"] as const;
export type N2Status = (typeof N2_STATUSES)[number];

export type N2Item = {
  id: string;
  title: string;
  order: number | null;
  connect: string;
  meaning: string;
  examples: { ja: string; zh: string }[];
  confusable: string;
  note: string;
  status: string | null;
  last: string | null;
  url: string;
};

/** 例句欄：一行一句「日文｜中文」（沒有｜就只有日文） */
export function parseN2Examples(raw: string): { ja: string; zh: string }[] {
  return raw
    .split("\n")
    .map((l) => l.trim().replace(/^[・\-•\d.、)）]+\s*/, ""))
    .filter(Boolean)
    .map((l) => {
      const [ja, ...zh] = l.split("｜");
      return { ja: ja.trim(), zh: zh.join("｜").trim() };
    });
}

/** 依「順序」排（沒填的排最後，再照標題） */
export const byN2Order = (a: N2Item, b: N2Item) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.title.localeCompare(b.title, "ja");

/** 今天的新文型：順序最前面、還沒學（未學或空白）的那一個 */
export function firstUnlearnedN2(items: N2Item[]): N2Item | null {
  return [...items].sort(byN2Order).find((i) => !i.status || i.status === "未學") ?? null;
}

/** 到期間隔（天）：照熟悉度，同 N3 文型（忘記 +1、學習中 +3、熟悉 +7、精通 +30） */
export const N2_INTERVAL: Record<string, number> = { 忘記: 1, 學習中: 3, 熟悉: 7, 精通: 30 };

/**
 * 今天到期的 N2 文法：學過的（熟悉度不是未學／空白）、上次複習＋間隔 ≤ 今天，今天已經複習過的不出。
 * 學過卻沒有上次複習的當作到期。最久沒複習的在前。
 */
export function n2Due(items: N2Item[], day: string): N2Item[] {
  const dueOn = (i: N2Item) => (i.last ? addDays(i.last, N2_INTERVAL[i.status ?? ""] ?? 1) : "");
  return items
    .filter((i) => i.status && i.status !== "未學" && i.last !== day && dueOn(i) <= day)
    .sort((a, b) => dueOn(a).localeCompare(dueOn(b)) || byN2Order(a, b));
}
