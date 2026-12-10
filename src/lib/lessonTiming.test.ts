import { describe, expect, it } from "vitest";
import { lessonRows, type TranscriptPart } from "./lessonAudio";
import { lineHash, matchCues, normalizeLine, trackLines, type TimingEntry } from "./lessonTiming";

describe("normalizeLine / lineHash", () => {
  it("拿掉振假名讀音、標點，片假名換平假名", () => {
    expect(normalizeLine("はい、店長（てんちょう）の山田（やまだ）です。")).toBe("はい店長の山田です");
    expect(normalizeLine("アルバイト")).toBe("あるばいと");
    expect(normalizeLine("１０時（じ）に")).toBe("10時に");
  });
  it("補振假名、改標點不影響雜湊碼；改字就不同", () => {
    expect(lineHash("店長の山田です。")).toBe(lineHash("店長（てんちょう）の山田（やまだ）です"));
    expect(lineHash("店長の山田です")).not.toBe(lineHash("店長の山川です"));
  });
});

describe("matchCues", () => {
  const lines = [{ speaker: "A", text: "一" }, { speaker: null, text: "＊＊＊" }, { speaker: "B", text: "二" }, { speaker: "A", text: "三" }];
  const entries: TimingEntry[] = [
    [lineHash("一"), 0, 1],
    [lineHash("二"), 1, 2],
    [lineHash("三"), 2, 3],
  ];
  it("照順序對雜湊碼，分隔行沒有秒數", () => {
    expect(matchCues(lines, entries)).toEqual([{ start: 0, end: 1 }, null, { start: 1, end: 2 }, { start: 2, end: 3 }]);
  });
  it("Notion 中間插了一句：新句子沒有秒數，後面照樣對得上", () => {
    const more = [lines[0], { speaker: "B", text: "新しい" }, lines[2], lines[3]];
    expect(matchCues(more, entries)).toEqual([{ start: 0, end: 1 }, null, { start: 1, end: 2 }, { start: 2, end: 3 }]);
  });
  it("句子改了就不能點，沒有秒數資料全部 null", () => {
    expect(matchCues([{ speaker: "A", text: "一番" }], entries)).toEqual([null]);
    expect(matchCues(lines, undefined)).toEqual([null, null, null, null]);
  });
});

describe("trackLines", () => {
  const transcript: TranscriptPart[] = [
    { heading: "聞いてみよう", scenes: [{ title: "1", lines: [{ speaker: "A", text: "全文1" }] }, { title: "2", lines: [{ speaker: "B", text: "全文2" }] }] },
    {
      heading: "チャレンジ",
      scenes: [
        { title: "ST1 1", lines: [{ speaker: "A", text: "場面1" }] },
        { title: "ST1 やってみよう 1", lines: [{ speaker: "A", text: "や1" }] },
        { title: "ST1 やってみよう 2", lines: [{ speaker: "A", text: "や2" }] },
      ],
    },
  ];
  const rows = lessonRows(1, ["A01", "A02", "A08"]);
  it("全文＝聞いてみよう各場面接起來", () => {
    expect(trackLines(rows.find((r) => r.key === "A01")!, transcript).map((l) => l.text)).toEqual(["全文1", "全文2"]);
  });
  it("チャレンジ對到同名的スクリプト；一軌好幾段用＊＊＊接起來", () => {
    expect(trackLines(rows.find((r) => r.key === "A02")!, transcript).map((l) => l.text)).toEqual(["場面1"]);
    expect(trackLines(rows.find((r) => r.key === "A08")!, transcript).map((l) => l.text)).toEqual(["や1", "＊＊＊", "や2"]);
  });
});
