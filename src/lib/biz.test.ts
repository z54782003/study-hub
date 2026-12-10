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
