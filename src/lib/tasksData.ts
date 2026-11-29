import "server-only";
import { DS } from "./config";
import { addDays } from "./dates";
import type { NewTask, PlannerTask } from "./tasks";
import { date, getPage, hasNotion, notion, queryAll, select, text, w, type Page } from "./notion";

const useMock = () => !hasNotion() && process.env.MOCK === "1";

function toTask(p: Page): PlannerTask {
  return {
    id: p.id,
    title: text(p, "Name"),
    area: select(p, "Area"),
    due: date(p, "Due"),
    status: select(p, "Status"),
    priority: select(p, "Priority"),
    url: p.url,
  };
}

let mockTasks: PlannerTask[] | null = null;
function mockList(day: string): PlannerTask[] {
  mockTasks ??= [
    { id: "00000000-0000-4000-8000-000000000501", title: "繳電費", area: "💰 Finance", due: addDays(day, -1), status: "Queued", priority: "High", url: "#" },
    { id: "00000000-0000-4000-8000-000000000502", title: "買洗衣精", area: "🏠 Life", due: day, status: "Queued", priority: null, url: "#" },
    { id: "00000000-0000-4000-8000-000000000503", title: "更新履歷", area: "💼 Job Search", due: null, status: "In progress", priority: "Medium", url: "#" },
    { id: "00000000-0000-4000-8000-000000000505", title: "交日文作文", area: "🇯🇵 Japanese", due: day, status: "Queued", priority: "High", url: "#" },
    { id: "00000000-0000-4000-8000-000000000504", title: "代購：寄出 3 件", area: "🛍 Proxy Shopping", due: addDays(day, 3), status: "Queued", priority: null, url: "#" },
  ];
  return mockTasks;
}

/**
 * 全部 Area 的待辦（學習類也在這裡，2026-11-29 合成一個清單）：沒完成的（到期日在 day+7 以前、或 Status 是 Today／In progress、或沒有到期日但在進行中）
 * ＋今天完成的。分組、篩選在 tasks.ts。
 */
export async function getPlannerTasks(day: string): Promise<{ open: PlannerTask[]; doneToday: PlannerTask[] }> {
  if (useMock()) {
    const list = mockList(day);
    return { open: list.filter((t) => t.status !== "Done"), doneToday: list.filter((t) => t.status === "Done") };
  }
  const [open, done] = await Promise.all([
    queryAll(
      DS.tasks,
      {
        and: [
          { property: "Status", status: { does_not_equal: "Done" } },
          { property: "Status", status: { does_not_equal: "Cancelled" } },
          {
            or: [
              { property: "Due", date: { on_or_before: addDays(day, 7) } },
              { property: "Status", status: { equals: "Today" } },
              { property: "Status", status: { equals: "In progress" } },
            ],
          },
        ],
      } as never,
      [{ property: "Due", direction: "ascending" }],
      100,
    ),
    queryAll(DS.tasks, { and: [{ property: "Status", status: { equals: "Done" } }, { property: "Completed at", date: { equals: day } }] } as never, undefined, 50),
  ]);
  return { open: open.map(toTask), doneToday: done.map(toTask) };
}

/** 新增待辦（Status＝Queued、Source＝Manual） */
export async function addPlannerTask(t: NewTask, day: string): Promise<PlannerTask> {
  if (useMock()) {
    const row: PlannerTask = { id: crypto.randomUUID(), title: t.title, area: t.area, due: t.due, status: "Queued", priority: t.priority, url: "#" };
    mockList(day).push(row);
    return row;
  }
  const created = await notion().pages.create({
    parent: { type: "data_source_id", data_source_id: DS.tasks },
    properties: {
      Name: w.title(t.title),
      Area: w.select(t.area),
      Status: w.status("Queued"),
      Source: w.select("Manual"),
      ...(t.due ? { Due: w.date(t.due) } : {}),
      ...(t.priority ? { Priority: w.select(t.priority) } : {}),
    } as never,
  });
  return toTask(await getPage(created.id));
}

/** 假資料模式下打勾（真的資料走 data.ts 的 setPlannerTaskDone） */
export function mockSetDone(id: string, done: boolean, day: string) {
  const t = mockList(day).find((x) => x.id === id);
  if (t) t.status = done ? "Done" : "Queued";
}
