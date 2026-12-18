import { describe, expect, it } from "vitest";
import { STAGES } from "./config";
import { debtForecast, grammarOn, hasUpcomingExam, remindersOn, termFor, n3WordsOn, n3WordsStart, needsDebtCheck, reviewParts, stageFor } from "./stages";

describe("stages", () => {
  it("are contiguous and in order", () => {
    for (let i = 1; i < STAGES.length; i++) {
      const prev = new Date(`${STAGES[i - 1].end}T00:00:00Z`);
      prev.setUTCDate(prev.getUTCDate() + 1);
      expect(prev.toISOString().slice(0, 10), STAGES[i].name).toBe(STAGES[i].start);
    }
  });
  it("picks the stage by date", () => {
    expect(stageFor("2026-11-16").no).toBe(1); // 改版當天，第一階段還沒開始
    expect(stageFor("2026-11-17").no).toBe(1);
    expect(stageFor("2026-12-18").no).toBe(1);
    expect(stageFor("2026-12-19").no).toBe(2);
    expect(stageFor("2027-01-06").no).toBe(2);
    expect(stageFor("2027-01-07").no).toBe(3);
    expect(stageFor("2027-04-08").no).toBe(4);
    expect(stageFor("2027-08-01").no).toBe(4); // 計畫結束後維持最後一階段
  });
  it("turns on N3 words in stage 2 once the backlog is cleared or on 1/1", () => {
    const s2 = stageFor("2026-12-20");
    expect(n3WordsOn(stageFor("2026-12-01"), "2026-12-01", true)).toBe(false);
    expect(n3WordsOn(s2, "2026-12-20", false)).toBe(false);
    expect(n3WordsOn(s2, "2026-12-20", true)).toBe(true);
    expect(n3WordsOn(s2, "2027-01-01", false)).toBe(true);
    expect(n3WordsOn(stageFor("2027-01-07"), "2027-01-07", false)).toBe(true);
    expect(needsDebtCheck(s2, "2026-12-20")).toBe(true);
    expect(needsDebtCheck(s2, "2027-01-01")).toBe(false);
    expect(needsDebtCheck(stageFor("2027-01-07"), "2027-01-07")).toBe(false);
  });
  it("decides what goes into the due review", () => {
    expect(reviewParts(stageFor("2026-11-20"), false)).toEqual({ quiz: "due", n3: false, grammar: false, n2: false });
    expect(reviewParts(stageFor("2026-12-20"), false)).toEqual({ quiz: "debt", n3: false, grammar: false, n2: false });
    expect(reviewParts(stageFor("2027-01-02"), true)).toEqual({ quiz: "debt", n3: true, grammar: false, n2: false });
    expect(reviewParts(stageFor("2027-01-07"), true)).toEqual({ quiz: "due", n3: true, grammar: true, n2: true });
    expect(reviewParts(stageFor("2027-05-01"), false)).toEqual({ quiz: "due", n3: true, grammar: true, n2: true });
  });
  it("explains when N3 words start", () => {
    expect(n3WordsStart("2026-11-20")).toBe("寒假清債題庫積壓清空或 1/1 開始，先到的那天");
    expect(n3WordsStart("2026-12-20")).toBe("題庫積壓清空或 1/1 開始，先到的那天");
    expect(n3WordsStart("2027-05-01")).toBe("單字量之後再定");
  });
  it("forecasts when the quiz backlog clears and N3 words start", () => {
    const s2 = stageFor("2026-12-19");
    expect(debtForecast("2026-12-19", 0, 20, s2)).toEqual({ left: 0, clearOn: "2026-12-19", n3From: "2026-12-19" });
    expect(debtForecast("2026-12-19", 15, 20, s2)).toEqual({ left: 15, clearOn: "2026-12-19", n3From: "2026-12-20" });
    expect(debtForecast("2026-12-19", 30, 20, s2).clearOn).toBe("2026-12-20");
    expect(debtForecast("2026-12-19", 20, 0, s2).clearOn).toBe("2026-12-20"); // 今天的 20 題做完了，明天開始
    expect(debtForecast("2026-12-19", 61, 20, s2).clearOn).toBe("2026-12-22");
    // 清不完的話 1/1 照樣開始
    expect(debtForecast("2026-12-19", 500, 20, s2)).toMatchObject({ clearOn: "2027-01-12", n3From: "2027-01-01" });
  });
  it("new grammar only from 2027-01-07", () => {
    expect(grammarOn(stageFor("2026-12-01"), "2026-12-01")).toBe(false);
    expect(grammarOn(stageFor("2027-01-06"), "2027-01-06")).toBe(false);
    expect(grammarOn(stageFor("2027-01-07"), "2027-01-07")).toBe(true);
    expect(grammarOn(stageFor("2027-05-01"), "2027-05-01")).toBe(false);
  });
  it("shows the mock-exam reminder in the last week of March 2027", () => {
    expect(remindersOn("2027-03-24")).toEqual([]);
    expect(remindersOn("2027-03-25").map((r) => r.text)).toEqual(["做 N3 模擬卷（決定 7 月報 N2 或 N3）"]);
    expect(remindersOn("2027-03-31")).toHaveLength(1);
    expect(remindersOn("2027-04-01")).toEqual([]);
  });
  it("finds the term and whether the exam table runs out", () => {
    expect(termFor("2026-11-17")?.classTime).toBe("13:00–16:10");
    expect(termFor("2026-12-25")).toBeNull(); // 寒假
    expect(termFor("2027-01-07")?.name).toBe("1 月期");
    expect(termFor("2027-04-08")?.name).toBe("4 月期");
    expect(hasUpcomingExam("2026-12-18")).toBe(true);
    expect(hasUpcomingExam("2026-12-19")).toBe(false);
  });
});
