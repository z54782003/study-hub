import { NextResponse } from "next/server";
import { logJournal, today } from "@/lib/data";
import { parseJournalPatch } from "@/lib/journal";
import { getJournal, saveJournal } from "@/lib/journalData";

/** 複習結束：勾 🇯🇵 Class Review、累加 Study hours（{ minutes }） */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { minutes?: unknown } | null;
  const minutes = typeof body?.minutes === "number" && body.minutes > 0 ? Math.min(body.minutes, 240) : 0;
  try {
    await logJournal(minutes);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

/** 日記卡：{ date, mood?, sleep?, highlight?, lesson?, habits? }，那天還沒有日記就建一筆 */
export async function PATCH(req: Request) {
  const parsed = parseJournalPatch(await req.json().catch(() => null));
  if (typeof parsed === "string") return NextResponse.json({ error: parsed }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, entry: await saveJournal(parsed.date, parsed.patch) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

/** 今天的日記（右下角「＋ → 寫日記」用） */
export async function GET() {
  try {
    return NextResponse.json({ entry: await getJournal(today()) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
