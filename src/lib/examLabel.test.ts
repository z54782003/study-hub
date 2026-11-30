import { describe, expect, it } from "vitest";
import { shortExamName } from "./examLabel";

describe("shortExamName", () => {
  it("縮短常見的考試名稱", () => {
    expect(shortExamName("動詞の形テスト／ビジネス日本語アチーブ")).toBe("動詞の形・ビジネス");
    expect(shortExamName("アチーブテスト／作文")).toBe("アチーブ・作文");
    expect(shortExamName("期末試験／漢字テスト")).toBe("期末試験・漢字");
    expect(shortExamName("作文")).toBe("作文");
  });
});
