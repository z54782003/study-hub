// 伺服器頁面和 VerbTable（client）都要用，所以放在普通模組（"use client" 檔案匯出的常數在伺服器端拿不到值）
export const GROUPS = ["G1", "G2", "G3"] as const;
export type Group = (typeof GROUPS)[number];
