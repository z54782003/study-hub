import { NextResponse } from "next/server";
import { lookupWords } from "@/lib/data";

export const dynamic = "force-dynamic";

/** 查單字：GET /api/lookup?q=駅 → 單字庫、N3 單字、漢字庫裡符合的字 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  try {
    return NextResponse.json(await lookupWords(q));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
