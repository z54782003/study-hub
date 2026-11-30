import { NextResponse } from "next/server";
import { getTxnFormMeta } from "@/lib/financeData";

export const dynamic = "force-dynamic";

/** 記帳表單：類別、最近用的類別、項目→類別記憶、上次付款方式 */
export async function GET() {
  try {
    return NextResponse.json(await getTxnFormMeta());
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
