import { NextResponse } from "next/server";
import { byTime, eventsOnDay } from "@/lib/calendar";
import { TZ } from "@/lib/config";
import { fetchIcsList, today } from "@/lib/data";
import { addDays } from "@/lib/dates";
import { bearerOk } from "@/lib/bearer";

/**
 * LINE bot 讀行事曆（跟今日頁「行程」同一組 ICAL_URLS、同一個解析，重複行程也算）：
 *   GET /api/calendar?from=2026-12-01&days=7   Authorization: Bearer <HEALTH_TOKEN>
 * from 省略＝今天，days 1–31（預設 1）。回傳 { tz, days: [{ date, events }] }，events 的時間是 tz（Asia/Tokyo）。
 */
export async function GET(req: Request) {
  if (!bearerOk(req, process.env.HEALTH_TOKEN)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const from = /^\d{4}-\d{2}-\d{2}$/.test(q.get("from") ?? "") ? q.get("from")! : today();
  const n = Math.min(31, Math.max(1, Number(q.get("days")) || 1));
  try {
    const icsList = (await fetchIcsList()) ?? [];
    const days = Array.from({ length: n }, (_, i) => {
      const date = addDays(from, i);
      return { date, events: icsList.flatMap((ics) => eventsOnDay(ics, date, TZ)).sort(byTime) };
    });
    return NextResponse.json({ tz: TZ, configured: icsList.length > 0, days });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
