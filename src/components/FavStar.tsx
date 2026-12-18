"use client";
import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

// 收藏（⭐）：整個 App 共用一份「打了星號的 id」，第一次有星號出現時向 /api/favorites 讀一次
let favs: Set<string> | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** 寫回失敗的提示（只由失敗的那顆星號顯示一次；3 秒後自己消失，不用系統彈窗打斷） */
let notice: { id: string; text: string } | null = null;
let noticeTimer: ReturnType<typeof setTimeout> | undefined;
function showNotice(id: string, text: string) {
  notice = { id, text };
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    notice = null;
    emit();
  }, 3000);
  emit();
}

function load() {
  loading ??= fetch("/api/favorites", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((b: { ids: string[] }) => {
      // 讀取期間按過的星號以按的為準
      const next = new Set(b.ids);
      for (const [id, on] of pending) {
        if (on) next.add(id);
        else next.delete(id);
      }
      favs = next;
      emit();
    })
    .catch(() => {
      loading = null; // 下次再試
    });
  return loading;
}

/** 這次打開 App 之後按過的星號：id → 現在的狀態（讀回來的清單可能比按的還舊，以按的為準） */
const pending = new Map<string, boolean>();

async function toggle(id: string) {
  const on = !(favs?.has(id) ?? false);
  pending.set(id, on);
  favs = new Set(favs ?? []);
  if (on) favs.add(id);
  else favs.delete(id);
  emit();
  try {
    const r = await fetch("/api/favorites", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, on }) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? r.statusText);
  } catch (e) {
    // 寫不進去：改回原樣並告訴使用者
    favs = new Set(favs);
    if (on) favs.delete(id);
    else favs.add(id);
    emit();
    console.error("收藏寫回失敗", e);
    showNotice(id, on ? "沒加入收藏（連不上 Notion），請再按一次" : "沒取消收藏（連不上 Notion），請再按一次");
    pending.set(id, !on);
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** 單字卡、漢字、N3 卡片右上角的星號：點一下加入／取消收藏（寫回 Notion「⭐ 收藏」） */
export function FavStar({ id, className = "" }: { id: string; className?: string }) {
  const on = useSyncExternalStore(
    subscribe,
    () => favs?.has(id) ?? false,
    () => false,
  );
  const failed = useSyncExternalStore(
    subscribe,
    () => (notice?.id === id ? notice.text : null),
    () => null,
  );
  useEffect(() => {
    if (!favs) void load();
  }, []);
  return (
    <>
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? "取消收藏" : "加入收藏"}
      title={on ? "取消收藏" : "加入收藏"}
      onClick={(e) => {
        e.stopPropagation();
        void toggle(id);
      }}
      onPointerDown={(e) => e.stopPropagation()}
      className={`grid size-10 shrink-0 place-items-center rounded-full ${on ? "text-amber-500" : "text-muted"} ${className}`}
    >
      <svg viewBox="0 0 24 24" className="size-6" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" aria-hidden>
        <path d="M12 3.8l2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8z" />
      </svg>
    </button>
    {/* 用 portal 放到 body：星號常在會滑動（transform）的卡片裡，fixed 會跟著卡片跑 */}
    {failed &&
      createPortal(
      <div role="alert" className="fixed inset-x-0 top-[max(env(safe-area-inset-top),0.75rem)] z-50 mx-auto w-fit max-w-[90vw] rounded-full bg-ink px-4 py-2 text-sm font-semibold text-bg shadow-cta">
        {failed}
      </div>,
        document.body,
      )}
    </>
  );
}
