import { describe, expect, it } from "vitest";
import { clock, parseMockOptions, scoreArea, scoreMock, type MockQuestion } from "./mockExam";

const q = (id: string, section: string, part: string, answer: number | null): MockQuestion => ({
  id, no: id, section, part, order: 0, prompt: "", options: [], answer, passage: "", group: "", audio: null, explanation: "",
});

describe("mock exam", () => {
  it("parses option lines", () => {
    expect(parseMockOptions("1. かいしゃ\n２　がいしゃ\n(3) かいし\n④かいじゃ\n")).toEqual(["かいしゃ", "がいしゃ", "かいし", "かいじゃ"]);
    // 聴解：選項只用聽的，只寫號碼
    expect(parseMockOptions("1\n2\n3\n")).toEqual(["", "", ""]);
  });
  it("splits grammar and reading in the second section", () => {
    expect(scoreArea({ section: "文字・語彙", part: "問題1 漢字読み" })).toBe("言語知識");
    expect(scoreArea({ section: "文法・読解", part: "問題2 文の組み立て" })).toBe("言語知識");
    expect(scoreArea({ section: "文法・読解", part: "問題４ 内容理解（短文）" })).toBe("読解");
    expect(scoreArea({ section: "文法・読解", part: "情報検索（読解）" })).toBe("読解");
    expect(scoreArea({ section: "聴解", part: "問題1" })).toBe("聴解");
  });
  it("scores each area out of 60 and checks the pass lines", () => {
    const qs = [q("a", "文字・語彙", "問題1", 1), q("b", "文法・読解", "問題1", 2), q("c", "文法・読解", "問題4", 3), q("d", "聴解", "問題1", 4), q("e", "聴解", "問題2", 1), q("x", "聴解", "問題3", null)];
    const s = scoreMock(qs, { a: 1, b: 2, c: 3, d: 4, e: 2 });
    expect(s.areas.map((a) => [a.area, a.correct, a.total, a.score])).toEqual([
      ["言語知識", 2, 2, 60],
      ["読解", 1, 1, 60],
      ["聴解", 1, 2, 30],
    ]);
    expect(s).toMatchObject({ total: 150, pass: true });
    // 一科低於 19 分就不合格，總分再高也一樣
    expect(scoreMock(qs, { a: 1, b: 2, c: 3 }).pass).toBe(false);
  });
  it("formats the clock", () => {
    expect(clock(725)).toBe("12:05");
    expect(clock(-3)).toBe("0:00");
  });
});
