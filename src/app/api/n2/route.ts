import { NextResponse } from "next/server";
import { setN2Status } from "@/lib/data";
import { isPageId } from "@/lib/finance";
import { N2_STATUSES } from "@/lib/n2";

/** POST { id, status }：N2 文法的熟悉度（同時寫上次複習＝今天） */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { id?: unknown; status?: unknown } | null;
  const status = N2_STATUSES.find((s) => s === body?.status);
  if (!isPageId(body?.id) || !status) return NextResponse.json({ error: "id 或 status 不對" }, { status: 400 });
  try {
    await setN2Status(body.id, status);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
