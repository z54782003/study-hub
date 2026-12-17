// 底部分頁：一個網址屬於哪個分頁（分頁記住上次的頁面用，BottomNav）

export type NavTab = { href: string; also: string[] };

/** "/" 只算今日本身；其他照前綴（/ja/words → 日文、/n3 → 日文、/review/session → 複習）；都不是回傳 null */
export function tabOf(tabs: NavTab[], path: string): string | null {
  for (const t of tabs) {
    if (t.href === "/") {
      if (path === "/") return t.href;
      continue;
    }
    if ([t.href, ...t.also].some((h) => path === h || path.startsWith(`${h}/`))) return t.href;
  }
  return null;
}
