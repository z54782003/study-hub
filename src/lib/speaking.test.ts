import { describe, expect, it } from "vitest";
import { answerSegments, answerSpeech, bookOf, isBook, lessonNo, parseAnswers, splitLine } from "./speaking";

describe("parseAnswers", () => {
  it("splits items on blank lines and reads the label", () => {
    const t = "①（自編）\nＡ：シフトの希望はいつまでに出したらいいですか。\nＢ：15日までに出すことになっています。\n\n②\nＡ：ごみはいつ出したらいいですか。\n";
    expect(parseAnswers(t)).toEqual([
      { label: "①", own: true, lines: ["Ａ：シフトの希望はいつまでに出したらいいですか。", "Ｂ：15日までに出すことになっています。"] },
      { label: "②", own: false, lines: ["Ａ：ごみはいつ出したらいいですか。"] },
    ]);
  });
  it("keeps text on the label line", () => {
    expect(parseAnswers("① Ａ：はい。")).toEqual([{ label: "①", own: false, lines: ["Ａ：はい。"] }]);
    expect(parseAnswers("")).toEqual([]);
  });
});

describe("splitLine", () => {
  it("separates speaker and marks alternatives", () => {
    expect(splitLine("Ｂ：お願いします。")).toEqual({ speaker: "Ｂ", text: "お願いします。", alt: false });
    expect(splitLine("（或）Ｂ：お願いします。")).toEqual({ speaker: "Ｂ", text: "お願いします。", alt: true });
    expect(splitLine("あっ！")).toEqual({ speaker: "", text: "あっ！", alt: false });
    expect(splitLine("店員（てんいん）：いらっしゃいませ。")).toEqual({ speaker: "店員（てんいん）", text: "いらっしゃいませ。", alt: false });
    expect(splitLine("病院（びょういん）の人（ひと）：はい。").speaker).toBe("病院（びょういん）の人（ひと）");
    expect(splitLine("ええと、これは何ですか：").speaker).toBe("");
  });
  it("orders lessons by number", () => {
    expect(lessonNo("初中級 L12")).toBe(12);
    expect(lessonNo("初級 L3")).toBe(3);
  });
  it("tells the two books apart", () => {
    expect(bookOf("初級 L3")).toBe("初級");
    expect(bookOf("初中級 L3")).toBe("初中級");
    expect(bookOf("中級 L1")).toBe(null);
    expect(isBook("初級")).toBe(true);
    expect(isBook(undefined)).toBe(false);
  });
});

describe("answerSegments", () => {
  it("keeps readings for Ruby and splits out optional parts", () => {
    expect(answerSegments("週末（に）、渋谷（しぶや）で映画を見ます。")).toEqual([
      { text: "週末", optional: false },
      { text: "（に）", optional: true },
      { text: "、渋谷（しぶや）で映画を見ます。", optional: false },
    ]);
    expect(answerSegments("週末（しゅうまつ）（に）")).toEqual([
      { text: "週末（しゅうまつ）", optional: false },
      { text: "（に）", optional: true },
    ]);
    expect(answerSegments("でも、（ファッション）雑誌を")).toEqual([
      { text: "でも、", optional: false },
      { text: "（ファッション）", optional: true },
      { text: "雑誌を", optional: false },
    ]);
  });
  it("treats a one-kana particle after a single kanji as optional unless it is a real word", () => {
    expect(answerSegments("海（へ）行かない？")[1]).toEqual({ text: "（へ）", optional: true });
    expect(answerSegments("荷（に）が重い")).toEqual([{ text: "荷（に）が重い", optional: false }]);
  });
  it("keeps a reading that sounds like a particle when okurigana follows", () => {
    for (const t of ["コーヒーが出（で）ません。", "スプーンを取（と）ってください。", "バスに乗（の）って", "人が減（へ）ってきました", "ここに貼（は）ってください", "ごみはうちへ持（も）って帰る"])
      expect(answerSegments(t), t).toEqual([{ text: t, optional: false }]);
    expect(answerSegments("何かいい方法（を）知らない？")[1]).toEqual({ text: "（を）", optional: true });
    expect(answerSpeech("コーヒーが出（で）ません。")).toContain("出");
  });
  it("handles readings inside an optional part", () => {
    expect(answerSegments("（私（わたし）は）学生（がくせい）です。")).toEqual([
      { text: "（私（わたし）は）", optional: true },
      { text: "学生（がくせい）です。", optional: false },
    ]);
  });
  it("drops optional parts from speech", () => {
    expect(answerSpeech("海（うみ）（へ）行（い）かない？")).toBe("海（うみ）行（い）かない？");
  });
});
