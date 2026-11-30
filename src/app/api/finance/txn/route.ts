import { NextResponse } from "next/server";
import { isPageId, parseTxnInput } from "@/lib/finance";
import { addTxn, setTxnCategory, updateTxn } from "@/lib/financeData";

const fail = (e: unknown) => NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });

/** 新增一筆（Source＝App） */
export async function POST(req: Request) {
  const input = parseTxnInput(await req.json().catch(() => null));
  if (typeof input === "string") return NextResponse.json({ error: input }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, txn: await addTxn(input) });
  } catch (e) {
    return fail(e);
  }
}

/** 修改：{ id, ...整筆內容 }；只補類別：{ id, categoryId } */
export async function PATCH(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!isPageId(body?.id)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    if (Object.keys(body).length === 2 && isPageId(body.categoryId)) {
      await setTxnCategory(body.id, body.categoryId);
      return NextResponse.json({ ok: true });
    }
    const input = parseTxnInput(body);
    if (typeof input === "string") return NextResponse.json({ error: input }, { status: 400 });
    await updateTxn(body.id, input);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
