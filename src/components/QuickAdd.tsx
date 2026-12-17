"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { openTxnSheet } from "./finance/TxnSheet";
import { JournalCard } from "./JournalCard";
import { TaskForm } from "./TaskForm";
import { WordLookup } from "./WordLookup";
import { Emo, type EmoName } from "./Emo";
import type { JournalEntry } from "@/lib/journal";

/**
 * 右下角「＋」：點了跳出「查單字／記一筆／寫日記／新增待辦」。
 * 只放在底部沒有其他按鈕的頁面；今日頁本身就有這三張卡，而且「＋」會蓋到日記的送出鈕，所以不放。
 */
const FAB_PATHS = ["/history", "/ja", "/en", "/review", "/mistakes"];

type Sheet = null | "journal" | "task" | "lookup";

const TITLE: Record<Exclude<Sheet, null>, string> = { journal: "寫日記", task: "新增待辦", lookup: "查單字" };

export function QuickAdd() {
  const path = usePathname();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [entry, setEntry] = useState<JournalEntry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setMenu(false);
  }, [path]);

  useEffect(() => {
    if (!sheet) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSheet(null);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [sheet]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const openJournal = async () => {
    setMenu(false);
    setSheet("journal");
    setEntry(null);
    setError(null);
    try {
      const r = await fetch("/api/journal", { cache: "no-store" });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? `HTTP ${r.status}`);
      setEntry(data.entry);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (!FAB_PATHS.includes(path) && !sheet) return null;
  const today = entry?.date ?? new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });

  const items: [EmoName, string, () => void][] = [
    ["book", "查單字", () => (setMenu(false), setSheet("lookup"))],
    ["yen", "記一筆", () => (setMenu(false), openTxnSheet())],
    ["notebook", "寫日記", openJournal],
    ["check", "新增待辦", () => (setMenu(false), setSheet("task"))],
  ];

  return (
    <>
      {menu && <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} aria-hidden />}
      {FAB_PATHS.includes(path) && (
        <div className="quick-add-fab fixed right-4 bottom-[calc(49px+env(safe-area-inset-bottom)+16px)] z-30 flex flex-col items-end gap-2 md:right-[max(1rem,calc(50%-380px+1rem))]">
          {menu && (
            <ul className="flex flex-col items-end gap-2" role="menu" aria-label="快速新增">
              {items.map(([icon, label, act]) => (
                <li key={label}>
                  <button type="button" role="menuitem" onClick={act} className="flex h-11 items-center gap-2 rounded-full bg-card px-4 text-sm font-bold shadow-cta">
                    <Emo name={icon} size={22} className="text-accent" />
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => setMenu((m) => !m)}
            aria-label={menu ? "關閉選單" : "快速新增"}
            aria-expanded={menu}
            className="grid size-14 place-items-center rounded-full bg-accent text-on-accent shadow-cta"
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden className={`transition-transform ${menu ? "rotate-45" : ""}`}>
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </div>
      )}

      {toast && (
        <div role="status" className="fixed inset-x-0 top-[max(env(safe-area-inset-top),0.75rem)] z-50 mx-auto w-fit rounded-full bg-ink px-4 py-2 text-sm font-semibold text-bg shadow-cta">
          {toast}
        </div>
      )}

      {sheet && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/40" onClick={(e) => e.target === e.currentTarget && setSheet(null)}>
          <div role="dialog" aria-label={TITLE[sheet]} className="mx-auto max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-[24px] bg-card px-5 pt-3 pb-[max(env(safe-area-inset-bottom),1.25rem)] shadow-sheet">
            <div className="mb-2 flex items-center">
              <h2 className="text-[17px] font-bold">{TITLE[sheet]}</h2>
              <button type="button" onClick={() => setSheet(null)} aria-label="關閉" className="-mr-2 ml-auto grid size-11 place-items-center text-muted">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            {sheet === "journal" &&
              (error ? (
                <p className="text-sm text-bad">讀不到今天的日記：{error}</p>
              ) : entry ? (
                <JournalCard key={entry.date} initial={entry} past={false} />
              ) : (
                <p className="py-8 text-center text-sm text-muted">讀取中…</p>
              ))}
            {sheet === "lookup" && <WordLookup onNavigate={() => setSheet(null)} />}
            {sheet === "task" && (
              <TaskForm
                day={today}
                onDone={(title) => {
                  setSheet(null);
                  setToast(`已加入待辦：${title}`);
                  router.refresh();
                }}
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}
