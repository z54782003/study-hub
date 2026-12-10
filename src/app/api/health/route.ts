import { NextResponse } from "next/server";
import { today } from "@/lib/data";
import { parseHealth, splitMorningHealth } from "@/lib/journal";
import { addDays } from "@/lib/dates";
import { TZ } from "@/lib/config";
import { saveHealth } from "@/lib/journalData";
import { bearerOk } from "@/lib/bearer";

/**
 * iPhone 捷徑（健康 App）每晚送睡眠、步數：
 *   POST /api/health  Authorization: Bearer <HEALTH_TOKEN>
 *   { "date": "2026-11-29", "sleep": 7.2, "steps": 8432 }   （date 可省略＝今天；sleep 是小時，送分鐘也會自動換算）
 * 捷徑沒有登入 cookie，所以這支不走 middleware 的登入檢查，改用 Vercel 環境變數 HEALTH_TOKEN 驗證。
 */
export async function POST(req: Request) {
  if (!bearerOk(req, process.env.HEALTH_TOKEN)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  // 捷徑失敗時在 Vercel log 看得到送了什麼（只有睡眠、步數、日期）
  console.log("health 收到", JSON.stringify(body)?.slice(0, 300));
  const parsed = parseHealth(body, today());
  if (typeof parsed === "string") {
    console.error("health 退回", parsed);
    return NextResponse.json({ error: parsed }, { status: 400 });
  }
  const day = today();
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  const hadDate = Boolean(body && typeof body === "object" && (body as { date?: unknown }).date);
  try {
    const saved = [];
    for (const part of splitMorningHealth(parsed, hadDate, hour, addDays(day, -1))) {
      const e = await saveHealth(part);
      saved.push({ date: e.date, ...(part.sleep !== undefined ? { sleep: e.sleep } : {}), ...(part.steps !== undefined ? { steps: e.steps } : {}) });
    }
    return NextResponse.json({ ok: true, saved, ...(parsed.warning ? { warning: parsed.warning } : {}) });
  } catch (e) {
    console.error("health 寫入失敗", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
