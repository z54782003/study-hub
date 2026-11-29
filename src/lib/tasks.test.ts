import { describe, expect, it } from "vitest";
import { parseNewTask, todayGroups, upcoming, type PlannerTask } from "./tasks";

const t = (p: Partial<PlannerTask>): PlannerTask => ({ id: "x", title: "", area: "🏠 Life", due: null, status: "Queued", priority: null, url: "", ...p });

describe("parseNewTask", () => {
  it("合法的", () => {
    expect(parseNewTask({ title: " 繳電費 ", area: "💰 Finance", due: "2026-11-30", priority: "High" })).toEqual({ title: "繳電費", area: "💰 Finance", due: "2026-11-30", priority: "High" });
    expect(parseNewTask({ title: "買菜", area: "🏠 Life", due: "" })).toEqual({ title: "買菜", area: "🏠 Life", due: null, priority: null });
  });
  it("擋掉不合法的", () => {
    expect(parseNewTask({ title: "  ", area: "🏠 Life" })).toBe("要寫待辦內容");
    expect(parseNewTask({ title: "a", area: "Work" })).toBe("Area 不對");
    expect(parseNewTask({ title: "a", area: "🏠 Life", due: "明天" })).toBe("日期不對");
  });
});

describe("今天的待辦", () => {
  const day = "2026-11-29";
  const list = [
    t({ id: "late", title: "逾期", due: "2026-11-27", area: "💰 Finance" }),
    t({ id: "today", title: "今天", due: day, priority: "Low" }),
    t({ id: "high", title: "今天高", due: day, priority: "High" }),
    t({ id: "prog", title: "進行中", status: "In progress" }),
    t({ id: "later", title: "下週", due: "2026-12-03" }),
    t({ id: "far", title: "很久以後", due: "2027-01-10" }),
  ];
  it("到期、Today、In progress 才放進今天；依 Area 排、組內逾期和高優先在前", () => {
    const g = todayGroups(list, day, [t({ id: "done", title: "做完了", status: "Done", area: "🏠 Life" })]);
    expect(g.map((x) => x.area)).toEqual(["🏠 Life", "💰 Finance"]);
    expect(g[0].items.map((x) => x.id)).toEqual(["high", "today", "prog", "done"]);
  });
  it("之後 7 天", () => {
    expect(upcoming(list, day).map((x) => x.id)).toEqual(["later"]);
  });
});
