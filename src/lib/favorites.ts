// 收藏（星號）：單字庫、漢字庫、N3 單字庫各有一個「⭐ 收藏」勾選欄位（2026-12-17 使用者同意新增）
// 伺服器和瀏覽器共用

export const FAV_PROPERTY = "⭐ 收藏";

export const FAV_TABS = [
  { key: "ja", label: "日文" },
  { key: "en", label: "英文" },
  { key: "kanji", label: "漢字" },
  { key: "n3", label: "N3" },
] as const;

export type FavTab = (typeof FAV_TABS)[number]["key"];

export const favTab = (s: string | null | undefined): FavTab => FAV_TABS.find((t) => t.key === s)?.key ?? "ja";
