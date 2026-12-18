import { FORM_LABEL, GROUP_OF, type VerbForm } from "./conjugate";
import type { GradeMethod, ReviewItem, VerbItem } from "./types";

/** 一題作答（寫回 Notion 用） */
export type Pending = { item: ReviewItem; correct: boolean; answer?: string; method?: GradeMethod; feedback?: string };

/** 寫回失敗的作答存在 localStorage 的 key（重新整理、關掉 App 再回來還在） */
export const FAILED_KEY = "review-failed";

/** 動詞題的題目與正確答案（寫進作答紀錄用） */
export const verbPrompt = (v: VerbItem) =>
  v.mode === "group" ? `${v.dict}（${v.reading}）是第幾類？` : `${v.dict}（${v.reading}）→ ${FORM_LABEL[v.form as VerbForm] ?? v.form}`;
export const verbAnswer = (v: VerbItem) =>
  v.mode === "group" ? GROUP_OF[v.cls] : v.answer.word === v.answer.reading ? v.answer.word : `${v.answer.word}（${v.answer.reading}）`;

export async function postAnswer(p: Pending) {
  const res = await fetch("/api/review/answer", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      kind: p.item.kind,
      id: p.item.id,
      correct: p.correct,
      answer: p.answer,
      method: p.method,
      feedback: p.feedback,
      ...(p.item.kind === "verb" ? { prompt: verbPrompt(p.item), reference: verbAnswer(p.item) } : {}),
    }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
}

/** 開著的複習畫面數：有開著的就由它自己重送，全站的補送先不動，免得同一題送兩次 */
let activeSessions = 0;
export function sessionMounted() {
  activeSessions++;
  return () => {
    activeSessions--;
  };
}

function readFailed(): Pending[] {
  try {
    const saved = JSON.parse(localStorage.getItem(FAILED_KEY) ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

let flushing = false;
/**
 * 不在複習畫面時補送失敗的作答。先把清單從 localStorage 拿走（之後打開的複習畫面就不會重送同一批），
 * 送不出去的再放回去（接在期間新增的後面）。回傳送成功幾題。
 */
export async function flushFailedAnswers(send: (p: Pending) => Promise<void> = postAnswer): Promise<number> {
  if (flushing || activeSessions > 0) return 0;
  const list = readFailed();
  if (!list.length) return 0;
  flushing = true;
  try {
    localStorage.removeItem(FAILED_KEY);
    const still: Pending[] = [];
    for (const p of list) {
      try {
        await send(p);
      } catch {
        still.push(p);
      }
    }
    if (still.length) localStorage.setItem(FAILED_KEY, JSON.stringify([...readFailed(), ...still]));
    return list.length - still.length;
  } finally {
    flushing = false;
  }
}
