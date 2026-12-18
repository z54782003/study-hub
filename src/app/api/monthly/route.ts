import { NextResponse } from "next/server";
import { writeMonthlyReview } from "@/lib/monthlyData";

/** POST { month: "2026-12" }：把這個月的數字寫進 Monthly Review 那個月的頁面 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { month?: unknown } | null;
  const month = typeof body?.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(body.month) ? body.month : null;
  if (!month) return NextResponse.json({ error: "month 要是 YYYY-MM" }, { status: 400 });
  try {
    return NextResponse.json({ url: await writeMonthlyReview(month) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
