"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Icon, type IconName } from "./Icon";
import { tabOf, type NavTab } from "@/lib/navMemory";

// 語言優先：日文／英文各自一頁，複習和紀錄跨語言
const TABS: (NavTab & { label: string; icon: IconName })[] = [
  { href: "/", label: "今日", icon: "sun", also: [] },
  { href: "/ja", label: "日文", icon: "ja", also: ["/n3"] },
  { href: "/en", label: "英文", icon: "en", also: ["/ted"] },
  { href: "/review", label: "複習", icon: "cards", also: ["/mistakes"] },
  { href: "/history", label: "紀錄", icon: "calendar", also: [] },
];

// 每個分頁記住上次看到的頁（網址＋捲動位置），像 iPhone App 的分頁：
// 點別的分頁＝回到那個分頁上次的地方；已經在這個分頁再點一次＝回到入口（2026-12-17 使用者要的）
// 存在 sessionStorage：關掉 App 就重來
const KEY = "nav-last";
type Spot = { url: string; y: number };
const load = (): Record<string, Spot> => {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
};
/** 記下目前這頁（網址用 window.location：單字卡換卡用 replaceState 改了網址，pathname 不會變） */
function remember() {
  const tab = tabOf(TABS, window.location.pathname);
  if (!tab) return;
  const all = load();
  all[tab] = { url: window.location.pathname + window.location.search, y: window.scrollY };
  sessionStorage.setItem(KEY, JSON.stringify(all));
}

/** 回到上次的捲動位置：頁面內容是慢慢出來的，等到夠高再捲（最多 3 秒） */
function restoreScroll(url: string, y: number) {
  if (y <= 0) return;
  const start = Date.now();
  const tick = () => {
    if (window.location.pathname + window.location.search !== url) {
      if (Date.now() - start < 3000) requestAnimationFrame(tick);
      return;
    }
    if (document.documentElement.scrollHeight - window.innerHeight >= y) window.scrollTo({ top: y });
    else if (Date.now() - start < 3000) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export function BottomNav() {
  const path = usePathname();
  const router = useRouter();
  // 每換一頁就記下來（從頁面裡的連結離開這個分頁也記得住）
  useEffect(() => {
    remember();
  }, [path]);
  if (path === "/login" || path.startsWith("/ted/") || path === "/play") return null;
  const current = tabOf(TABS, path);
  return (
    <nav aria-label="主要分頁" className="fixed inset-x-0 bottom-0 border-t border-line bg-card pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-xl md:max-w-[760px]">
        {TABS.map((t) => {
          const active = current === t.href;
          return (
            <li key={t.href} className="flex-1">
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  remember();
                  // 已經在這個分頁：回入口（Link 照原本的 href 走）
                  if (active) return;
                  const spot = load()[t.href];
                  if (!spot || (spot.url === t.href && spot.y === 0)) return;
                  e.preventDefault();
                  router.push(spot.url, { scroll: false });
                  restoreScroll(spot.url, spot.y);
                }}
                className={`flex h-[49px] flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${active ? "text-accent" : "text-muted"}`}
              >
                <Icon name={t.icon} size={24} stroke={1.8} />
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
