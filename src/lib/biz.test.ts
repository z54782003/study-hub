import { describe, expect, it } from "vitest";
import { bizLessonLabel, bizSpeechText, bizVocabLesson, isDiscussionDrill, isReviewDrill, parseBizPage } from "./biz";

describe("parseBizPage", () => {
  const c = parseBizPage([
    { type: "heading_2", text: "🎯 目標" },
    { type: "bulleted_list_item", text: "「社員食堂」の説明ができる" },
    { type: "heading_2", text: "📒 單字表" },
    { type: "table_row", text: "", cells: ["單字", "讀音", "中文"] },
    { type: "table_row", text: "", cells: ["社員", "しゃいん", "公司員工"] },
    { type: "heading_2", text: "スクリプト" },
    { type: "heading_3", text: "スクリプト1（p.7）" },
    { type: "paragraph", text: "田中（たなか）：ヤンさん、今日（きょう）のお昼（ひる）。｜楊小姐，今天中午" },
    { type: "paragraph", text: "ヤン：ああ、田中さん。" },
    { type: "heading_2", text: "練習" },
    { type: "heading_3", text: "p.4 2.①" },
    { type: "bulleted_list_item", text: "注文してから、食券を買う。｜答：×｜解：先在券売機買食券才點餐。" },
    { type: "bulleted_list_item", text: "（　）に言葉を書いてください。" },
    { type: "heading_2", text: "💼 ビジネス重點" },
    { type: "bulleted_list_item", text: "「社食」是公司內的員工餐廳。" },
    { type: "heading_2", text: "重點句型" },
    { type: "bulleted_list_item", text: "まず〜て、それから〜" },
    { type: "heading_2", text: "ロールプレイ" },
    { type: "paragraph", text: "ペアで話しましょう。｜兩人一組練習。" },
    { type: "heading_3", text: "角色卡 A（p.12）" },
    { type: "bulleted_list_item", text: "あなたは新入社員です。先輩に相談してください。" },
    { type: "paragraph", text: "A：ちょっとよろしいでしょうか。｜可以打擾一下嗎？" },
    { type: "heading_2", text: "記述" },
    { type: "heading_3", text: "おもしろい社食のアイディア" },
    { type: "bulleted_list_item", text: "何の会社ですか。" },
    { type: "paragraph", text: "範例：ゲーム会社の社食です。" },
    { type: "heading_3", text: "応募のメール" },
    { type: "paragraph", text: "範例：" },
    { type: "paragraph", text: "採用担当者様" },
    { type: "paragraph", text: "初めまして。" },
  ]);

  it("reads goals, words and patterns", () => {
    expect(c.goals).toEqual(["「社員食堂」の説明ができる"]);
    expect(c.words).toEqual([{ word: "社員", reading: "しゃいん", zh: "公司員工" }]);
    expect(c.patterns).toEqual(["まず〜て、それから〜"]);
    expect(c.bizNotes).toEqual(["「社食」是公司內的員工餐廳。"]);
  });
  it("keeps text before the first role card as the role-play intro", () => {
    expect(c.roleplayIntro).toEqual(["ペアで話しましょう。｜兩人一組練習。"]);
    expect(c.roleplays[0].title).toBe("角色卡 A（p.12）");
  });
  it("classifies review and discussion drills", () => {
    expect(isReviewDrill({ title: "p.6 復習用教材 1. 漢字を読みましょう", items: [] })).toBe(true);
    expect(isReviewDrill({ title: "p.4 授業用教材 1-①", items: [] })).toBe(false);
    expect(isDiscussionDrill({ title: "p.5 3.", items: [{ q: "① どの会社がいいですか。", a: null }] })).toBe(true);
    expect(isDiscussionDrill(c.drills[0])).toBe(false);
  });
  it("reads script scenes with speakers and translations", () => {
    expect(c.scripts).toEqual([
      {
        title: "スクリプト1（p.7）",
        lines: [
          { speaker: "田中（たなか）", text: "ヤンさん、今日（きょう）のお昼（ひる）。", zh: "楊小姐，今天中午" },
          { speaker: "ヤン", text: "ああ、田中さん。" },
        ],
      },
    ]);
  });
  it("splits drill answers", () => {
    expect(c.drills[0].items).toEqual([
      { q: "注文してから、食券を買う。", a: "×", note: "先在券売機買食券才點餐。" },
      { q: "（　）に言葉を書いてください。", a: null },
    ]);
  });
  it("separates role-play instructions from example lines", () => {
    expect(c.roleplays[0].prompts).toEqual(["あなたは新入社員です。先輩に相談してください。"]);
    expect(c.roleplays[0].lines).toEqual([{ speaker: "A", text: "ちょっとよろしいでしょうか。", zh: "可以打擾一下嗎？" }]);
  });
  it("collects multi-paragraph examples", () => {
    expect(c.writings[1]).toEqual({ title: "応募のメール", prompts: [], example: "採用担当者様\n初めまして。" });
  });
  it("reads writing prompts and examples", () => {
    expect(c.writings[0]).toEqual({ title: "おもしろい社食のアイディア", prompts: ["何の会社ですか。"], example: "ゲーム会社の社食です。" });
  });
});

describe("biz labels", () => {
  it("maps book and number to vocab lesson and label", () => {
    expect(bizVocabLesson("初中級", 2)).toBe("ビジネス 2課");
    expect(bizVocabLesson("入門編", 1)).toBe("入門編 第1回");
    expect(bizLessonLabel("入門編", 3)).toBe("第3回");
  });
});

describe("bizSpeechText", () => {
  it("reads placeholder marks aloud", () => {
    expect(bizSpeechText("〇〇と申します。△か月前に□□から")).toBe("まるまると申します。さんかくか月前にしかくしかくから");
  });
});

describe("lectureItems", () => {
  it("puts each listening script before its drill group and orders by page", async () => {
    const { lectureItems } = await import("./biz");
    const scene = (t: string) => ({ title: t, lines: [] });
    const drill = (t: string) => ({ title: t, items: [{ q: "（　）a", a: "○" }] });
    const items = lectureItems({
      goals: [], words: [], patterns: [], bizNotes: [], roleplayIntro: [], roleplays: [], writings: [],
      scripts: [scene("聴解用スクリプト1（p.7）"), scene("聴解用スクリプト2（p.8）")],
      drills: [drill("p.4 授業用教材 1-①"), drill("p.4 授業用教材 1-②"), drill("p.4 授業用教材 2-①"), drill("p.5 3."), drill("p.6 復習用教材 1."), { title: "p.5 討論", items: [{ q: "どう？", a: null }] }],
      other: ["会社のルール（p.19 読み物）", "本文"],
    });
    expect(items.map((x) => (x.kind === "script" ? x.scene.title : x.kind === "drill" ? x.drill.title : x.title))).toEqual([
      "聴解用スクリプト1（p.7）", "p.4 授業用教材 1-①", "p.4 授業用教材 1-②", "聴解用スクリプト2（p.8）", "p.4 授業用教材 2-①", "p.5 3.", "会社のルール（p.19 読み物）",
    ]);
  });
});

describe("lectureItems placement marker", () => {
  it("honours ｜…の前 in the script title", async () => {
    const { lectureItems } = await import("./biz");
    const drill = (t: string) => ({ title: t, items: [{ q: "（　）a", a: "○" }] });
    const items = lectureItems({
      goals: [], words: [], patterns: [], bizNotes: [], roleplayIntro: [], roleplays: [], writings: [], other: [],
      scripts: [{ title: "聴解用スクリプト1（p.14）", lines: [] }, { title: "聴解用スクリプト2（p.15）｜1-③の前", lines: [] }],
      drills: [drill("p.11 授業用教材 1-①"), drill("p.11 授業用教材 1-②"), drill("p.11 授業用教材 1-③")],
    });
    expect(items.map((x) => (x.kind === "script" ? x.scene.title : x.kind === "drill" ? x.drill.title : x.title))).toEqual([
      "聴解用スクリプト1（p.14）", "p.11 授業用教材 1-①", "p.11 授業用教材 1-②", "聴解用スクリプト2（p.15）", "p.11 授業用教材 1-③",
    ]);
  });
});

describe("fillBlanks", () => {
  it("fills blanks in order", async () => {
    const { fillBlanks } = await import("./biz");
    expect(fillBlanks("（　）社食は安い", "×")).toEqual({ parts: [{ blank: "（　）", fill: "×" }, { text: "社食は安い" }], rest: null });
    expect(fillBlanks("ええと、＿＿＿、30分（　）？", "今週／時間ある").parts.filter((p) => "blank" in p)).toEqual([
      { blank: "＿＿＿", fill: "今週" },
      { blank: "（　）", fill: "時間ある" },
    ]);
    expect(fillBlanks("わたしは［社員］です。", "社員（しゃいん）").parts[1]).toEqual({ blank: "［社員］", fill: "社員（しゃいん）" });
    // 讀音括號不是空格
    expect(fillBlanks("日本語（にほんご）（　）試験", "能力（のうりょく）").parts).toEqual([
      { text: "日本語（にほんご）" }, { blank: "（　）", fill: "能力（のうりょく）" }, { text: "試験" },
    ]);
    expect(fillBlanks("在留資格", "在留資格（ざいりゅうしかく）")).toEqual({ parts: [{ text: "在留資格" }], rest: "在留資格（ざいりゅうしかく）" });
  });
});
