import { NextResponse } from "next/server";
import { mockAudioUrl } from "@/lib/mockExamData";

export const dynamic = "force-dynamic";

/** 模擬試験的聴解音檔：轉到 Notion 當下有效的網址（考試要兩個多小時，頁面上不放會過期的網址） */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{32,36}$/i.test(id)) return new NextResponse("bad request", { status: 400 });
  try {
    const url = await mockAudioUrl(id);
    if (!url) return new NextResponse("not found", { status: 404 });
    return NextResponse.redirect(url, { status: 302, headers: { "cache-control": "no-store" } });
  } catch (e) {
    return new NextResponse(e instanceof Error ? e.message : String(e), { status: 502 });
  }
}
