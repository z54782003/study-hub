import { NextResponse } from "next/server";
import { gradeBizWriting } from "@/lib/data";

export const maxDuration = 60;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** ビジネス記述的 AI 批改（AI 只用在批改） */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const input = { lessonId: str(b?.lessonId, 64), lesson: str(b?.lesson, 40), question: str(b?.question, 600), example: str(b?.example, 1500), answer: str(b?.answer, 1500) };
  if (!input.lessonId || !input.question || !input.answer) return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    return NextResponse.json(await gradeBizWriting(input));
  } catch (e) {
    console.error("記述批改失敗", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) });
  }
}
