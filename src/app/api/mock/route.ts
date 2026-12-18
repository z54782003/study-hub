import { NextResponse } from "next/server";
import { submitMock } from "@/lib/mockExamData";

/** POST { paper, picks: { 題目頁 id: 1〜4 } }：交卷，寫作答紀錄 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { paper?: unknown; picks?: unknown } | null;
  const paper = typeof body?.paper === "string" && body.paper.length <= 40 ? body.paper : null;
  const raw = body?.picks && typeof body.picks === "object" ? (body.picks as Record<string, unknown>) : null;
  if (!paper || !raw) return NextResponse.json({ error: "paper、picks 不對" }, { status: 400 });
  const picks: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) if (/^[0-9a-f-]{32,36}$/i.test(k) && typeof v === "number" && v >= 1 && v <= 4) picks[k] = v;
  try {
    return NextResponse.json({ logged: await submitMock(paper, picks) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
