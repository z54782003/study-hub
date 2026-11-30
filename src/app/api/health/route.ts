import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { today } from "@/lib/data";
import { parseHealth } from "@/lib/journal";
import { saveHealth } from "@/lib/journalData";

/**
 * iPhone 捷徑（健康 App）每晚送睡眠、步數：
 *   POST /api/health  Authorization: Bearer <HEALTH_TOKEN>
 *   { "date": "2026-11-29", "sleep": 7.2, "steps": 8432 }   （date 可省略＝今天；sleep 是小時，送分鐘也會自動換算）
 * 捷徑沒有登入 cookie，所以這支不走 middleware 的登入檢查，改用 Vercel 環境變數 HEALTH_TOKEN 驗證。
 */
export async function POST(req: Request) {
  const expected = process.env.HEALTH_TOKEN ?? "";
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  if (expected.length < 16 || a.length !== b.length || !timingSafeEqual(a, b)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = parseHealth(await req.json().catch(() => null), today());
  if (typeof parsed === "string") return NextResponse.json({ error: parsed }, { status: 400 });
  try {
    const e = await saveHealth(parsed);
    return NextResponse.json({ ok: true, date: e.date, sleep: e.sleep, steps: e.steps });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
