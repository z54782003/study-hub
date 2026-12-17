import { NextResponse } from "next/server";
import { getFavoriteIds, setFavorite } from "@/lib/data";

export const dynamic = "force-dynamic";

/** 收藏（⭐）：GET＝打了星號的頁面 id；POST { id, on }＝打勾／取消 */
export async function GET() {
  try {
    return NextResponse.json({ ids: await getFavoriteIds() });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { id?: unknown; on?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id : "";
  if (!/^[0-9a-z-]{2,36}$/i.test(id) || typeof body?.on !== "boolean") return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    await setFavorite(id, body.on);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
