"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { flushFailedAnswers } from "@/lib/answerSync";

/** 全站：寫回 Notion 失敗的作答，打開 App 或網路恢復時補送（複習畫面開著時由它自己送） */
export function AnswerResender() {
  // 換頁也試一次：從複習畫面離開時，它沒送出去的會在這裡補送
  const pathname = usePathname();
  useEffect(() => {
    const flush = () => void flushFailedAnswers().catch(() => {});
    flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, [pathname]);
  return null;
}
