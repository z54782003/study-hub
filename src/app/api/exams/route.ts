import { NextResponse } from "next/server";
import { EXAMS } from "@/lib/config";
import { today } from "@/lib/data";
import { shortExamName } from "@/lib/examLabel";
import { bearerOk } from "@/lib/bearer";

/**
 * LINE bot 早上推播讀「明天有沒有考試」：
 *   GET /api/exams  Authorization: Bearer <HEALTH_TOKEN>
 * 回傳今天以後的考試（照日期排）。bot 沒有登入 cookie，所以不走 middleware，跟 /api/health 共用 HEALTH_TOKEN。
 */
export async function GET(req: Request) {
  if (!bearerOk(req, process.env.HEALTH_TOKEN)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const from = today();
  const exams = EXAMS.filter((e) => e.date >= from).map((e) => ({ ...e, shortName: shortExamName(e.name) }));
  return NextResponse.json({ exams });
}
