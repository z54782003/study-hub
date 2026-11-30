import { NextResponse } from "next/server";
import { isPageId } from "@/lib/finance";
import { setStatementPaid } from "@/lib/financeData";

/** 信用卡帳單繳了沒：{ id, paid } */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { id?: unknown; paid?: unknown } | null;
  if (!isPageId(body?.id) || typeof body?.paid !== "boolean") return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    await setStatementPaid(body.id, body.paid);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
