"use client";
import { useEffect, useState } from "react";

/**
 * 單字卡左右滑換卡（日文單字卡、N3 單字卡共用）。
 * - 只接受手指／觸控筆：滑鼠按下拖選文字、或在卡片外放開時，以前會收不到「放開」，卡片就一直跟著滑鼠跑。
 *   電腦用「上一個／下一個」按鈕或鍵盤 ← →。
 * - 手指按下後 setPointerCapture：滑出卡片外放開也收得到。
 * - 鍵盤 ← →（游標在輸入框裡時不換卡）。
 */
export function useCardSwipe(prev: () => void, next: () => void) {
  const [drag, setDrag] = useState<{ x: number; dx: number } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.altKey || e.ctrlKey || e.metaKey || t?.closest("input,textarea,select,[contenteditable=true]")) return;
      if (e.key === "ArrowLeft") prev();
      else if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prev, next]);

  return {
    style: drag ? { transform: `translateX(${drag.dx}px)` } : undefined,
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === "mouse" || (e.target as HTMLElement).closest("a,button")) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // 抓不到（指標已經放開）就照舊，只是滑出卡片外放開時不會換卡
      }
      setDrag({ x: e.clientX, dx: 0 });
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (drag) setDrag({ ...drag, dx: e.clientX - drag.x });
    },
    onPointerUp: () => {
      if (drag && drag.dx < -80) next();
      else if (drag && drag.dx > 80) prev();
      setDrag(null);
    },
    onPointerCancel: () => setDrag(null),
  };
}
