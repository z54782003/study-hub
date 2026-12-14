import { describe, expect, it } from "vitest";
import { audioKey, lessonRows, type TranscriptPart } from "./lessonAudio";
import { lineHash, lineUnits, matchCues, normalizeLine, phrases, trackLines, type TimingEntry } from "./lessonTiming";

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
  it("一段短句當初沒給秒數、後面又出現同一句：不跳去對後面那句，中間照樣對得上", () => {
    const ls = ["あ", "一", "二", "あ", "三"].map((text) => ({ speaker: null, text }));
    const es: TimingEntry[] = [
      [lineHash("一"), 1, 2],
      [lineHash("二"), 2, 3],
      [lineHash("あ"), 3, 4],
      [lineHash("三"), 4, 5],
    ];
    expect(matchCues(ls, es)).toEqual([null, { start: 1, end: 2 }, { start: 2, end: 3 }, { start: 3, end: 4 }, { start: 4, end: 5 }]);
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

describe("phrases", () => {
  it("按標點切，標點跟著前一段", () => {
    expect(phrases("あのう、アルバイトの雑誌（ざっし）を見（み）て、山田さんはいらっしゃいますか。")).toEqual([
      "あのう、",
      "アルバイトの雑誌（ざっし）を見（み）て、",
      "山田さんはいらっしゃいますか。",
    ]);
  });
  it("連續標點、全形空白跟著前一段；沒有字的「……」併到下一段；括號裡不切", () => {
    expect(phrases("ここ！　ここ！　見えますかー。")).toEqual(["ここ！　", "ここ！　", "見えますかー。"]);
    expect(phrases("……あのう、すみません")).toEqual(["……あのう、", "すみません"]);
    expect(phrases("（私（わたし）は、）学生です。")).toEqual(["（私（わたし）は、）学生です。"]);
    expect(phrases("⋮")).toEqual(["⋮"]);
  });
  it("lineUnits／matchCues 一段一個秒數", () => {
    const lines = [{ speaker: "A", text: "はい、そうです。" }, { speaker: null, text: "＊＊＊" }, { speaker: "B", text: "どうも。" }];
    expect(lineUnits(lines)).toEqual(["はい、", "そうです。", "＊＊＊", "どうも。"]);
    const entries: TimingEntry[] = [
      [lineHash("はい"), 0, 1],
      [lineHash("そうです"), 1, 2],
      [lineHash("どうも"), 3, 4],
    ];
    expect(matchCues(lines, entries)).toEqual([{ start: 0, end: 1 }, { start: 1, end: 2 }, null, { start: 3, end: 4 }]);
  });
});

describe("初級", () => {
  it("一軌一列，key 加 S；好幾段共用一軌就合成一列", () => {
    const rows = lessonRows(1, ["SA01", "SA02", "SA08"], "初級");
    expect(rows[0]).toMatchObject({ key: "SA01", kind: "full" });
    expect(rows[1]).toMatchObject({ key: "SA02", kind: "scene", st: 1, label: "チャレンジ 1" });
    expect(rows.find((r) => r.id === "SA03")?.key).toBeNull();
    expect(lessonRows(11, [], "初級").find((r) => r.id === "SC07")).toMatchObject({ kind: "task", label: "やってみよう 1〜2" });
  });
  it("audioKey 分得出兩本", () => {
    expect(audioKey("https://x/7008004_DiscB_05.mp3")).toBe("SB05");
    expect(audioKey("https://x/7012019_DiscB_05.mp3")).toBe("B05");
  });
});

describe("parseIndexPage（初級）", () => {
  it("もう一度聞こう 底下的生詞註記、貼錯的段落不算課文", async () => {
    const { parseIndexPage } = await import("./lessonAudio");
    const parts = parseIndexPage([
      { type: "heading_2", text: "もう一度聞こう（p.30）" },
      { type: "paragraph", text: "パク：こんにちは。／カルロス：あ、こんにちは。" },
      { type: "paragraph", text: "新詞：わあ（哇）" },
      { type: "paragraph", text: "單字：お願いします" },
      { type: "paragraph", text: "---n## 📘 文法ノート" },
    ]);
    expect(parts[0].scenes.flatMap((s) => s.lines).map((l) => l.text)).toEqual(["こんにちは。", "あ、こんにちは。"]);
  });
});

describe("短文朗讀的課文", () => {
  it("＝話読聞書的短文（不是チャレンジ底下的話読聞書スクリプト）", () => {
    const transcript: TranscriptPart[] = [
      { heading: "話読聞書", scenes: [{ title: "大切な人", lines: [{ speaker: null, text: "この人（ひと）は私（わたし）の友達（ともだち）です。", zh: "這個人是我的朋友。" }] }] },
      { heading: "チャレンジ", scenes: [{ title: "話読聞書", lines: [{ speaker: "Ａ", text: "こんにちは。" }] }] },
    ];
    expect(trackLines({ kind: "story", parts: [] }, transcript).map((l) => l.text)).toEqual(["この人（ひと）は私（わたし）の友達（ともだち）です。"]);
  });
});
