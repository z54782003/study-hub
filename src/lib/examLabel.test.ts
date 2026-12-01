import { describe, expect, it } from "vitest";
import { examParts, shortExamName } from "./examLabel";

describe("shortExamName", () => {
  it("縮短常見的考試名稱", () => {
    expect(shortExamName("動詞の形テスト／ビジネス日本語アチーブ")).toBe("動詞の形・ビジネス");
    expect(shortExamName("アチーブテスト／作文")).toBe("アチーブ・作文");
    expect(shortExamName("期末試験／漢字テスト")).toBe("期末試験・漢字");
    expect(shortExamName("作文")).toBe("作文");
  });
});

describe("examParts", () => {
  it("名稱和範圍一一對應，ビジネス 範圍去掉重複的字", () => {
    expect(examParts({ name: "動詞の形テスト／ビジネス日本語アチーブ", scope: "受身形／ビジネス 2・7課" })).toEqual([
      { label: "動詞の形テスト", scope: "受身形" },
      { label: "ビジネス日本語テスト", scope: "2・7課" },
    ]);
    expect(examParts({ name: "漢字テスト", scope: "HSJⅡ 5・6章" })).toEqual([{ label: "漢字テスト", scope: "HSJⅡ 5・6章" }]);
  });
  it("數量對不上時範圍放最後一個", () => {
    expect(examParts({ name: "期末試験／漢字テスト", scope: "全部" })).toEqual([
      { label: "期末試験", scope: "" },
      { label: "漢字テスト", scope: "全部" },
    ]);
  });
});
