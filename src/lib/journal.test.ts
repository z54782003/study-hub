import { describe, expect, it } from "vitest";
import { emptyEntry, habitStreak, habitTotals, parseHealth, parseJournalPatch, splitMorningHealth, withAutoJournal } from "./journal";

describe("parseJournalPatch", () => {
  it("合法的修改", () => {
    expect(parseJournalPatch({ date: "2026-11-29", mood: "🙂 Good", sleep: 6.7, habits: { "💧 3L": true } })).toEqual({
      date: "2026-11-29",
      patch: { mood: "🙂 Good", sleep: 6.5, habits: { "💧 3L": true } },
    });
  });
  it("可以清掉心情、睡眠", () => {
    expect(parseJournalPatch({ date: "2026-11-29", mood: null, sleep: null })).toEqual({ date: "2026-11-29", patch: { mood: null, sleep: null } });
  });
  it("自動勾的習慣、不認得的值都擋掉", () => {
    expect(parseJournalPatch({ date: "2026-11-29", habits: { "🎧 TED": true } })).toBe("習慣不對");
    expect(parseJournalPatch({ date: "2026-11-29", mood: "😀" })).toBe("心情不對");
    expect(parseJournalPatch({ date: "2026-11-29", sleep: 30 })).toBe("睡眠時數不對");
    expect(parseJournalPatch({ date: "11/29", mood: null })).toBe("日期不對");
    expect(parseJournalPatch({ date: "2026-11-29" })).toBe("沒有要改的");
  });
});

describe("寫日記自動打勾", () => {
  it("寫了 Highlight 就勾寫日記", () => {
    expect(withAutoJournal({ highlight: "考完了" }, emptyEntry("2026-11-29")).habits).toEqual({ "✍🏻 Journal": true });
  });
  it("空白不勾、已經勾了不重複、自己取消的照自己", () => {
    expect(withAutoJournal({ highlight: "  " }, emptyEntry("2026-11-29")).habits).toBeUndefined();
    const e = emptyEntry("2026-11-29");
    e.habits["✍🏻 Journal"] = true;
    expect(withAutoJournal({ lesson: "x" }, e).habits).toBeUndefined();
    expect(withAutoJournal({ lesson: "x", habits: { "✍🏻 Journal": false } }, emptyEntry("2026-11-29")).habits).toEqual({ "✍🏻 Journal": false });
  });
});

describe("習慣統計", () => {
  const on = (d: string, keys: string[]) => {
    const e = emptyEntry(d);
    for (const k of keys) e.habits[k] = true;
    return e;
  };
  const entries = Object.fromEntries(
    [on("2026-11-26", ["💧 3L"]), on("2026-11-27", ["💧 3L"]), on("2026-11-28", ["💧 3L", "📖 30m"]), on("2026-11-29", ["📖 30m"])].map((e) => [e.date, e]),
  );
  it("今天還沒勾不算斷", () => {
    expect(habitStreak(entries, "💧 3L", "2026-11-29")).toBe(3);
    expect(habitStreak(entries, "📖 30m", "2026-11-29")).toBe(2);
    expect(habitStreak(entries, "🏃🏻 30m", "2026-11-29")).toBe(0);
  });
  it("這個月勾了幾天", () => {
    expect(habitTotals(Object.values(entries))["💧 3L"]).toBe(3);
  });
});

describe("健康 App（捷徑）", () => {
  it("小時、步數、字串都收", () => {
    expect(parseHealth({ sleep: "7.24", steps: "8,432" }, "2026-11-29")).toEqual({ date: "2026-11-29", sleep: 7.2, steps: 8432 });
  });
  it("睡眠送分鐘自動換成小時", () => {
    expect(parseHealth({ date: "2026-11-28", sleep: 435 }, "2026-11-29")).toEqual({ date: "2026-11-28", sleep: 7.3 });
  });
  it("沒資料、亂資料擋掉", () => {
    expect(parseHealth({}, "2026-11-29")).toBe("沒有睡眠或步數");
    expect(parseHealth({ sleep: 0 }, "2026-11-29")).toBe("沒有睡眠或步數");
    expect(parseHealth({ steps: -3 }, "2026-11-29")).toBe("步數不對");
    expect(parseHealth({ date: "11/29", steps: 10 }, "2026-11-29")).toBe("日期不對（要 YYYY-MM-DD）");
  });
});

describe("捷徑送的各種睡眠格式", () => {
  const h = (sleep: unknown, steps?: unknown) => parseHealth({ date: "2026-12-09", sleep, steps }, "2026-12-10");
  it("時間格式、單位、好幾段加總", () => {
    expect(h("7:20")).toMatchObject({ sleep: 7.3 });
    expect(h("7:20:15")).toMatchObject({ sleep: 7.3 });
    expect(h("7 hr 20 min")).toMatchObject({ sleep: 7.3 });
    expect(h("7時間20分")).toMatchObject({ sleep: 7.3 });
    expect(h("6小時30分鐘")).toMatchObject({ sleep: 6.5 });
    expect(h("26,100 s")).toMatchObject({ sleep: 7.3 });
    expect(h([3600, 7200, 14400])).toMatchObject({ sleep: 7 });
    expect(h("90\n120\n230")).toMatchObject({ sleep: 7.3 });
    expect(h(["2 hr 10 min", "5 hr"])).toMatchObject({ sleep: 7.2 });
  });
  it("睡眠看不懂時照樣存步數", () => {
    const r = h("about seven", "8,432");
    expect(r).toMatchObject({ steps: 8432 });
    expect(r).not.toHaveProperty("sleep");
    expect((r as { warning?: string }).warning).toContain("睡眠看不懂");
    expect(typeof h("about seven")).toBe("string");
  });
  it("步數好幾筆加總", () => {
    expect(h(undefined, [1200, "3,400"])).toMatchObject({ steps: 4600 });
  });
});

describe("睡眠送秒", () => {
  it("26100 秒＝7.3 小時", () => {
    expect(parseHealth({ sleep: 26100 }, "2026-11-29")).toEqual({ date: "2026-11-29", sleep: 7.3 });
  });
});

describe("真實日期檢查", () => {
  it("rejects dates that only look like dates", () => {
    expect(parseHealth({ date: "2026-02-30", sleep: 7 }, "2026-11-29")).not.toMatchObject({ date: "2026-02-30" });
    expect(typeof parseJournalPatch({ date: "2026-13-01", mood: null })).toBe("string");
    expect(typeof parseJournalPatch({ date: "2026-02-30" })).toBe("string");
  });
});

describe("早上跑的捷徑", () => {
  const h = { date: "2026-12-10", sleep: 6.9, steps: 8000 };
  it("中午前沒帶日期：睡眠寫今天、步數寫昨天", () => {
    expect(splitMorningHealth(h, false, 8, "2026-12-09")).toEqual([
      { date: "2026-12-10", sleep: 6.9 },
      { date: "2026-12-09", steps: 8000 },
    ]);
  });
  it("帶了日期、或下午以後：照舊一筆", () => {
    expect(splitMorningHealth(h, true, 8, "2026-12-09")).toEqual([h]);
    expect(splitMorningHealth(h, false, 23, "2026-12-09")).toEqual([h]);
  });
  it("只有步數也照樣寫昨天", () => {
    expect(splitMorningHealth({ date: "2026-12-10", steps: 10 }, false, 7, "2026-12-09")).toEqual([{ date: "2026-12-09", steps: 10 }]);
  });
});
