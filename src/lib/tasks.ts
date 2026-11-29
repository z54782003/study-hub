// Life Planner 📅 Tasks（學習以外的 Area）的純邏輯；讀寫 Notion 在 tasksData.ts。

/** 學習類已經放在今日頁「有空再做」，待辦卡只放其他的 */
export const LEARNING_AREAS = ["🇯🇵 Japanese", "📚 Learning"];
/** Notion 上 Area 的選項（學習以外），新增時可選 */
export const AREAS = ["🏠 Life", "💰 Finance", "💪🏻 Health", "💼 Job Search", "🛍 Proxy Shopping"] as const;
export const OPEN_STATUSES = ["Queued", "Today", "In progress"];
export const PRIORITIES = ["High", "Medium", "Low"] as const;

export type PlannerTask = {
  id: string;
  title: string;
  area: string | null;
  due: string | null;
  status: string | null;
  priority: string | null;
  url: string;
};

export type NewTask = { title: string; area: string; due: string | null; priority: string | null };

const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

export function parseNewTask(body: unknown): NewTask | string {
  if (!body || typeof body !== "object") return "格式不對";
  const b = body as Record<string, unknown>;
  const title = typeof b.title === "string" ? b.title.trim().slice(0, 200) : "";
  if (!title) return "要寫待辦內容";
  if (!AREAS.includes(b.area as never) && !LEARNING_AREAS.includes(b.area as string)) return "Area 不對";
  const due = b.due == null || b.due === "" ? null : isDay(b.due) ? b.due : undefined;
  if (due === undefined) return "日期不對";
  const priority = b.priority == null || b.priority === "" ? null : PRIORITIES.includes(b.priority as never) ? (b.priority as string) : undefined;
  if (priority === undefined) return "優先順序不對";
  return { title, area: b.area as string, due, priority };
}

const PRIO_RANK: Record<string, number> = { High: 0, Medium: 1, Low: 2 };

/**
 * 今天要看的：沒完成、而且（到期日 ≤ 今天，或 Status 是 Today／In progress）；
 * 今天完成的也留著（可以取消）。依 Area 分組，組內逾期最久、優先順序高的在前。
 */
export function todayGroups(tasks: PlannerTask[], day: string, doneToday: PlannerTask[] = []) {
  const open = tasks.filter(
    (t) => t.status !== "Done" && t.status !== "Cancelled" && ((t.due && t.due <= day) || t.status === "Today" || t.status === "In progress"),
  );
  const all = [...open, ...doneToday.filter((d) => !open.some((o) => o.id === d.id))];
  const order = (t: PlannerTask) => [t.status === "Done" ? 1 : 0, t.due ?? "9999", PRIO_RANK[t.priority ?? ""] ?? 3] as const;
  all.sort((a, b) => {
    const [x, y] = [order(a), order(b)];
    return x[0] - y[0] || (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0) || x[2] - y[2];
  });
  const groups = new Map<string, PlannerTask[]>();
  for (const t of all) groups.set(t.area ?? "（沒有 Area）", [...(groups.get(t.area ?? "（沒有 Area）") ?? []), t]);
  const areaRank = (a: string) => {
    const i = (AREAS as readonly string[]).indexOf(a);
    return i < 0 ? 99 : i;
  };
  return [...groups].sort((a, b) => areaRank(a[0]) - areaRank(b[0])).map(([area, items]) => ({ area, items }));
}

/** 之後 7 天到期的（今天的卡片只顯示數量＋清單收合） */
export function upcoming(tasks: PlannerTask[], day: string, days = 7): PlannerTask[] {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  const until = d.toISOString().slice(0, 10);
  return tasks
    .filter((t) => t.status !== "Done" && t.status !== "Cancelled" && t.due && t.due > day && t.due <= until && t.status !== "Today" && t.status !== "In progress")
    .sort((a, b) => (a.due! < b.due! ? -1 : 1));
}

/** 顯示用：拿掉 Area 前面的 emoji 後的中文名稱 */
export const AREA_ZH: Record<string, string> = {
  "🏠 Life": "生活",
  "💰 Finance": "財務",
  "💪🏻 Health": "健康",
  "💼 Job Search": "求職",
  "🛍 Proxy Shopping": "代購",
  "🇯🇵 Japanese": "日文",
  "📚 Learning": "學習",
};
export const areaLabel = (a: string) => {
  const icon = a.split(" ")[0];
  return AREA_ZH[a] ? `${icon} ${AREA_ZH[a]}` : a;
};
