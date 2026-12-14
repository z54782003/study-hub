import { describe, expect, it } from "vitest";
import { audioKey, DISC_TRACKS, lessonRows, lessonTracks, parseIndexPage, parseTranscript, trackNumber } from "./lessonAudio";

describe("lessonTracks", () => {
  it("numbers lesson 1 from 001: full, ST1 scenes, tasks, ST2, tasks, reading", () => {
    const t = lessonTracks(1);
    expect(t).toHaveLength(18);
    expect(t[0]).toEqual({ no: 1, kind: "full", label: "聞いてみよう（全文）" });
    expect(t[1]).toMatchObject({ no: 2, st: 1, label: "チャレンジ 1" });
    expect(t[7]).toMatchObject({ no: 8, kind: "task", st: 1 });
    expect(t[11]).toMatchObject({ no: 12, st: 2, label: "チャレンジ 1-1" });
    expect(t[17]).toMatchObject({ no: 18, kind: "read" });
  });

  it("continues numbering across lessons (long full dialogues land on the right files)", () => {
    expect(lessonTracks(2)[0].no).toBe(19);
    expect(lessonTracks(3)[0].no).toBe(40);
    expect(lessonTracks(4)[0].no).toBe(55);
    expect(lessonTracks(5)[0].no).toBe(69);
    expect(lessonTracks(6)[0].no).toBe(84);
    expect(lessonTracks(7)[0].no).toBe(95);
    expect(lessonTracks(8)[0].no).toBe(109);
    expect(lessonTracks(8).at(-1)).toMatchObject({ no: 124, kind: "read" });
    expect(lessonTracks(9)[0].no).toBe(125);
    expect(lessonTracks(10)[0].no).toBe(142);
    expect(lessonTracks(15).at(-1)).toMatchObject({ no: 234, kind: "read" });
    expect(lessonTracks(16)).toEqual([]);
  });
});

describe("trackNumber", () => {
  it("reads the number from the file name in a signed URL", () => {
    expect(trackNumber("https://s3.example.com/a/b/030_v3.mp3?X-Amz=1")).toBe(30);
    expect(trackNumber("https://s3.example.com/a/b/124_v2.mp3")).toBe(124);
    expect(trackNumber("https://s3.example.com/a/b/book.pdf")).toBeNull();
  });
});

describe("parseIndexPage", () => {
  it("reads the full dialogue, the short text and the scene scripts from a 課本索引 page", () => {
    const parts = parseIndexPage([
      { type: "heading_2", text: "1-1｜場面（p.16）" },
      { type: "paragraph", text: "練習：Ａ：これは出さない。", bold: "練習" },
      { type: "heading_2", text: "できる！＋話読聞書（p.26）" },
      { type: "paragraph", text: "任務：ほかの段落。" },
      { type: "paragraph", text: "短文「自己紹介」（可背誦範本）：短文です。", bold: "短文「自己紹介」（可背誦範本）" },
      { type: "heading_2", text: "もう一度聞こう（p.28，CD A01）" },
      { type: "paragraph", text: "電話で：Ａ：もしもし。／…／Ｂ：はい。", bold: "電話で" },
      { type: "heading_2", text: "📘 文法ノート" },
      { type: "paragraph", text: "自習用。" },
      { type: "heading_2", text: "チャレンジ スクリプト" },
      { type: "heading_3", text: "ST1 1" },
      { type: "paragraph", text: "Ａ：こんにちは。" },
    ]);
    expect(parts).toEqual([
      { heading: "話読聞書", scenes: [{ title: "自己紹介", lines: [{ speaker: null, text: "短文です。" }] }] },
      {
        heading: "聞いてみよう",
        scenes: [
          {
            title: "電話で",
            lines: [
              { speaker: "Ａ", text: "もしもし。" },
              { speaker: null, text: "⋮" },
              { speaker: "Ｂ", text: "はい。" },
            ],
          },
        ],
      },
      { heading: "チャレンジ", scenes: [{ title: "ST1 1", lines: [{ speaker: "Ａ", text: "こんにちは。" }] }] },
    ]);
  });
});

describe("parseTranscript 中文翻譯", () => {
  it("「人名：台詞｜翻譯」拆出 zh；もう一度聞こう 用／分句時每句各自帶翻譯", () => {
    const parts = parseIndexPage([
      { type: "heading_2", text: "もう一度聞こう" },
      { type: "paragraph", text: "玄関で：西川母：はーい。｜來了。／ワン：こんにちは。｜你好。", bold: "玄関で" },
      { type: "paragraph", text: "（頁面排版：左欄「空港で」；此處依故事順序排列。）" },
    ]);
    expect(parts[0].scenes[0].lines).toEqual([
      { speaker: "西川母", text: "はーい。", zh: "來了。" },
      { speaker: "ワン", text: "こんにちは。", zh: "你好。" },
    ]);
    expect(parseTranscript([{ type: "paragraph", text: "中村：こんにちは。" }])[0].scenes[0].lines[0]).toEqual({ speaker: "中村", text: "こんにちは。" });
  });
});

describe("parseTranscript", () => {
  it("splits sections, scenes and speaker lines", () => {
    const parts = parseTranscript([
      { type: "heading_2", text: "聞いてみよう" },
      { type: "heading_3", text: "場面" },
      { type: "paragraph", text: "Ａ：もしもし。" },
      { type: "paragraph", text: "⋮" },
      { type: "heading_2", text: "話読聞書" },
      { type: "paragraph", text: "短文。" },
    ]);
    expect(parts).toEqual([
      {
        heading: "聞いてみよう",
        scenes: [{ title: "場面", lines: [{ speaker: "Ａ", text: "もしもし。" }, { speaker: null, text: "⋮" }] }],
      },
      { heading: "話読聞書", scenes: [{ title: null, lines: [{ speaker: null, text: "短文。" }] }] },
    ]);
  });
});

describe("disc audio", () => {
  it("reads the disc track from the file name", () => {
    expect(audioKey("https://s3.example.com/a/b/7012019_DiscA_08.mp3?X-Amz=1")).toBe("A08");
    expect(audioKey("https://s3.example.com/a/b/7012019_DiscB_67.mp3")).toBe("B67");
    expect(audioKey("https://s3.example.com/a/b/7012019_DiscC_61.mp3")).toBe("C61");
    expect(audioKey("https://s3.example.com/a/b/030_v3.mp3")).toBe("030");
    expect(audioKey("https://s3.example.com/a/b/7024084_Script_Answer.pdf")).toBeNull();
  });
  it("covers lessons 1–15 in order, every old number once (164 is split over C02+C03)", () => {
    const all = Object.values(DISC_TRACKS).flat();
    expect([...new Set(all)]).toEqual(Array.from({ length: 234 }, (_, i) => i + 1));
    expect(all.filter((n) => n === 164)).toHaveLength(2);
    expect(Object.keys(DISC_TRACKS)).toHaveLength(194);
  });
  it("joins the parts of one disc track into one row", () => {
    const rows = lessonRows(1, Object.keys(DISC_TRACKS));
    expect(rows).toHaveLength(15);
    expect(rows[7]).toMatchObject({ key: "A08", kind: "task", st: 1, label: "やってみよう 1〜3" });
    expect(rows[8]).toMatchObject({ key: "A09", label: "やってみよう 4" });
    expect(rows.at(-1)).toMatchObject({ key: "A15", kind: "read" });
    expect(lessonRows(2, Object.keys(DISC_TRACKS)).find((r) => r.key === "A25")?.label).toBe("チャレンジ 2〜3");
  });
  it("splits one script over two disc tracks into 前半／後半 rows (L11 チャレンジ 1)", () => {
    const rows = lessonRows(11, Object.keys(DISC_TRACKS));
    expect(rows.slice(1, 6).map((r) => [r.key, r.label, r.part])).toEqual([
      ["C02", "チャレンジ 1（前半）", [1, 2]],
      ["C03", "チャレンジ 1（後半）", [2, 2]],
      ["C04", "チャレンジ 2", undefined],
      ["C05", "チャレンジ 3", undefined],
      ["C06", "やってみよう 1〜2", undefined],
    ]);
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
  });
  it("leaves lessons without audio as rows with no file", () => {
    const rows = lessonRows(11, []);
    expect(rows.length).toBe(lessonTracks(11).length);
    expect(rows.every((r) => r.key === null)).toBe(true);
  });
});

describe("話読聞書短文的朗讀（VOICEVOX）", () => {
  it("檔名 {書號}_Tanbun_{課}_{雜湊}.mp3 → T03／ST03", () => {
    expect(audioKey("https://s3.example.com/a/b/7012019_Tanbun_03_6967ff.mp3?X-Amz=1")).toBe("T03");
    expect(audioKey("https://s3.example.com/a/b/7008004_Tanbun_12_abc123.mp3")).toBe("ST12");
  });
  it("有音檔才在最後加一列「短文朗讀」，兩本都是", () => {
    expect(lessonRows(3, ["A15"]).some((r) => r.kind === "story")).toBe(false);
    const row = lessonRows(3, ["T03"]).at(-1)!;
    expect([row.kind, row.key, row.id]).toEqual(["story", "T03", "T03"]);
    expect(lessonRows(8, ["ST08"], "初級").at(-1)).toMatchObject({ kind: "story", key: "ST08" });
    expect(lessonRows(8, ["T08"], "初級").some((r) => r.kind === "story")).toBe(false);
  });
});
