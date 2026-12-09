"use client";
// 紀錄頁點月曆日期、換月份時停在原地。
// 連結已經 scroll={false}，但 Next.js（15.5）換頁後還是會 focus 新內容的標題（h1），畫面就跳回頁首（2026-12-10）。
// 點之前記下捲動位置，新內容掛上後、畫面顯示前（requestAnimationFrame）捲回去。
import { useLayoutEffect } from "react";

let pending: { y: number; at: number } | null = null;

/** 點了「要停在原地」的連結（data-keep-scroll）或左右滑換月份前呼叫 */
export function keepScroll() {
  pending = { y: window.scrollY, at: Date.now() };
}

export function KeepScroll({ children }: { children: React.ReactNode }) {
  useLayoutEffect(() => {
    if (!pending || Date.now() - pending.at > 15000) return;
    const { y } = pending;
    pending = null;
    const id = requestAnimationFrame(() => window.scrollTo(0, y));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div
      onClickCapture={(e) => {
        if ((e.target as HTMLElement).closest("a[data-keep-scroll]")) keepScroll();
      }}
    >
      {children}
    </div>
  );
}
