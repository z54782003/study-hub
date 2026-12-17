// 收藏（星號）：單字庫、漢字庫、N3 單字庫各有一個「⭐ 收藏」勾選欄位（2026-12-17 使用者同意新增）
// 伺服器和瀏覽器共用
import { KANJI_CHAPTERS } from "./config";

export const FAV_PROPERTY = "⭐ 收藏";

export const FAV_TABS = [
  { key: "ja", label: "日文" },
  { key: "en", label: "英文" },
  { key: "kanji", label: "漢字" },
  { key: "n3", label: "N3" },
] as const;

export type FavTab = (typeof FAV_TABS)[number]["key"];

export const favTab = (s: string | null | undefined): FavTab => FAV_TABS.find((t) => t.key === s)?.key ?? "ja";

/** 收藏頁的篩選：日文＝課次、英文＝CEFR、漢字＝章、N3＝級 */
export const FAV_GROUP_LABEL: Record<FavTab, string> = { ja: "課次", en: "等級", kanji: "章", n3: "級" };

type Groupable = { kind: string; lesson?: string | null; cefr?: string | null; chapter?: string | null; level?: string | null; lang?: string };

/** 一個收藏屬於哪一組（沒填的回傳 null，只出現在「全部」） */
export function favGroup(it: Groupable): string | null {
  if (it.kind === "kanji") return it.chapter ?? null;
  if (it.kind === "n3") return it.level ?? null;
  return (it.lang === "en" ? it.cefr : it.lesson) ?? null;
}

const BOOKS = ["初級", "初中級", "ビジネス", "入門編"];
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2", "N5", "N4", "N3", "N2+"];

/** 課本順序：初級 L1…L15 → 初中級 → ビジネス → 入門編 → 其他；漢字照 KANJI_CHAPTERS；等級照 A1→C2、N5→N2+ */
function rank(tab: FavTab, g: string): [number, number] {
  if (tab === "kanji") {
    const i = KANJI_CHAPTERS.indexOf(g);
    return [i < 0 ? 999 : i, 0];
  }
  if (tab !== "ja") {
    const i = LEVELS.indexOf(g);
    return [i < 0 ? 999 : i, 0];
  }
  const book = BOOKS.indexOf(g.split(" ")[0]);
  return [book < 0 ? 999 : book, Number(g.match(/\d+/)?.[0] ?? 0)];
}

/** 這一類收藏有哪些組（排好）＋每組幾個 */
export function favGroups(tab: FavTab, items: Groupable[]): { group: string; n: number }[] {
  const counts = new Map<string, number>();
  for (const it of items) {
    const g = favGroup(it);
    if (g) counts.set(g, (counts.get(g) ?? 0) + 1);
  }
  return [...counts]
    .map(([group, n]) => ({ group, n }))
    .sort((a, b) => {
      const [a1, a2] = rank(tab, a.group);
      const [b1, b2] = rank(tab, b.group);
      return a1 - b1 || a2 - b2 || a.group.localeCompare(b.group);
    });
}
