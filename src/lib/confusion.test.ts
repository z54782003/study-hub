import { describe, expect, it } from "vitest";
import { confusionKind } from "./choices";
import { groupConfusions, kindStats, pageIdFromUrl, splitReference } from "./confusion";

const url = (n: string) => `https://www.notion.so/Word-${n.repeat(32)}`;

describe("confusion", () => {
  it("names what went wrong with a reading", () => {
    expect(confusionKind("しゃしん", "しやしん")).toBe("大小字");
    expect(confusionKind("しゃしん", "じゃしん")).toBe("清濁音");
    expect(confusionKind("がっこう", "がっこ")).toBe("長音");
    expect(confusionKind("がっこう", "がこう")).toBe("促音");
    expect(confusionKind("まるい", "まれい")).toBe("母音");
    expect(confusionKind("しぜん", "じせん")).toBe("清濁音"); // 兩處都是清濁音
    expect(confusionKind("ガッコウ", "がっこ")).toBe("長音"); // 片假名也比
    expect(confusionKind("あめ", "かさ")).toBe("讀音");
    expect(confusionKind("あめ", "雨")).toBe("意思");
  });
  it("reads page ids and references", () => {
    expect(pageIdFromUrl(url("a"))).toBe("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
    expect(pageIdFromUrl("https://www.notion.so/x")).toBeNull();
    expect(splitReference("なん／なに 什麼")).toEqual({ reading: "なん", meaning: "什麼" });
    expect(splitReference("business 商業")).toEqual({ reading: "", meaning: "business 商業" });
  });
  it("groups by word, most mistakes first", () => {
    const rows = [
      { day: "2026-12-01", word: "写真", answer: "しやしん", reference: "しゃしん 照片", url: url("a"), listen: false },
      { day: "2026-12-03", word: "写真", answer: "しやしん", reference: "しゃしん 照片", url: url("a"), listen: false },
      { day: "2026-12-02", word: "学校", answer: "がっこ", reference: "がっこう 學校", url: url("b"), listen: true },
      { day: "2026-12-04", word: "あめ", answer: "", reference: "あめ 雨", url: url("c"), listen: false },
    ];
    const g = groupConfusions(rows);
    expect(g.map((w) => [w.word, w.count, w.last])).toEqual([
      ["写真", 2, "2026-12-03"],
      ["学校", 1, "2026-12-02"],
    ]);
    expect(g[0].wrong).toEqual([{ text: "しやしん", kind: "大小字", count: 2 }]);
    expect(kindStats(g)).toEqual([
      { kind: "大小字", count: 2 },
      { kind: "長音", count: 1 },
    ]);
  });
});
