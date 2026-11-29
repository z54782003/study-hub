import { NextResponse } from "next/server";
import { today } from "@/lib/data";
import { parseNewTask } from "@/lib/tasks";
import { addPlannerTask } from "@/lib/tasksData";

/** 新增 Life Planner 待辦：{ title, area, due?, priority? } */
export async function POST(req: Request) {
  const input = parseNewTask(await req.json().catch(() => null));
  if (typeof input === "string") return NextResponse.json({ error: input }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, task: await addPlannerTask(input, today()) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
