import { describe, expect, it } from "vitest";
import { examBizLessons, examChapters, examLessons, parseLessons, parseSource, sourceQuery, noteBizLessons } from "./reviewSource";
import type { ReviewSource } from "./types";

describe("parseLessons", () => {
  it("accepts lists and ranges", () => expect(parseLessons("3,1-2,99")).toEqual([1, 2, 3]));
  it("ignores junk", () => expect(parseLessons("a,,")).toEqual([]));
});

describe("parseSource / sourceQuery", () => {
  it("round-trips a bank filter", () => {
    const s: ReviewSource = { src: "bank", level: "初中級", lessons: [1, 3], qtype: "C 翻譯", scope: "all", count: 10 };
    expect(parseSource(new URLSearchParams(sourceQuery(s)))).toEqual(s);
  });
  it("round-trips an English level and topic", () => {
    const s: ReviewSource = { src: "vocab", lang: "en", level: null, lessons: [], count: 30, cefr: "B1", topic: "旅行", qmode: "fill" };
    expect(parseSource(new URLSearchParams(sourceQuery(s)))).toEqual(s);
    expect(parseSource(new URLSearchParams("src=vocab&lang=en&cefr=Z9&topic=x"))).toEqual({ src: "vocab", lang: "en", level: null, lessons: [], count: 20, qmode: "choice" });
  });
  it("allows listening mode for Japanese only", () => {
    const s: ReviewSource = { src: "vocab", lang: "ja", level: "初中級", lessons: [2], count: 20, qmode: "listen" };
    expect(parseSource(new URLSearchParams(sourceQuery(s)))).toEqual(s);
    expect(parseSource(new URLSearchParams("src=vocab&lang=en&qmode=listen"))).toMatchObject({ qmode: "choice" });
  });
  it("round-trips favourites (vocab, kanji, N3)", () => {
    const ja: ReviewSource = { src: "vocab", lang: "ja", level: null, lessons: [], count: 50, fav: true, qmode: "fill" };
    expect(parseSource(new URLSearchParams(sourceQuery(ja)))).toEqual(ja);
    const en: ReviewSource = { src: "vocab", lang: "en", level: null, lessons: [], count: 50, fav: true, qmode: "choice" };
    expect(parseSource(new URLSearchParams(sourceQuery(en)))).toEqual(en);
    const kanji: ReviewSource = { src: "kanji", chapters: [], count: 50, fav: true };
    expect(parseSource(new URLSearchParams(sourceQuery(kanji)))).toEqual(kanji);
    expect(parseSource(new URLSearchParams("src=n3fav&count=30"))).toEqual({ src: "n3fav", count: 30 });
    // 收藏頁的篩選（課次、等級、級）跟著帶到練習
    const lesson: ReviewSource = { src: "vocab", lang: "ja", level: null, lessons: [], count: 50, fav: true, qmode: "choice", group: "初級 L3" };
    expect(parseSource(new URLSearchParams(sourceQuery(lesson)))).toEqual(lesson);
    const n3: ReviewSource = { src: "n3fav", count: 50, group: "N2+" };
    expect(parseSource(new URLSearchParams(sourceQuery(n3)))).toEqual(n3);
    // 收藏沒有聽寫（不保證有音檔）：改成選擇
    expect(parseSource(new URLSearchParams("src=vocab&lang=ja&fav=1&qmode=listen"))).toMatchObject({ fav: true, qmode: "choice" });
  });
  it("keeps the old mode=mistakes link working", () => expect(parseSource(new URLSearchParams("mode=mistakes"))).toEqual({ src: "mistakes" }));
  it("defaults to due and rejects unknown values", () => {
    expect(parseSource(new URLSearchParams(""))).toEqual({ src: "due" });
    expect(parseSource(new URLSearchParams("src=bank&level=x&qtype=y&count=999"))).toMatchObject({ level: null, qtype: null, count: 50 });
  });
});

describe("examLessons", () => {
  it("reads lesson ranges from exam scopes", () => {
    expect(examLessons("1〜3課 語彙・文法")).toEqual([1, 2, 3]);
    expect(examLessons("6〜10課 読解")).toEqual([6, 7, 8, 9, 10]);
    expect(examLessons("ビジネス 2・7課")).toEqual([]);
    expect(examLessons("「私の失敗」（5課）")).toEqual([]);
    expect(examLessons("HSJⅡ 1・2章")).toEqual([]);
  });
});

describe("examChapters", () => {
  it("maps kanji test scopes to chapters", () => {
    expect(examChapters("HSJⅡ 1・2章")).toEqual(["HSJⅡ 1章", "HSJⅡ 2章"]);
    expect(examChapters("口頭表現／HSJⅡ 7・8章".split("／")[1])).toEqual(["HSJⅡ 7章", "HSJⅡ 8章"]);
    expect(examChapters("1〜3課 語彙・文法")).toEqual([]);
  });

  it("ビジネス：考試範圍→課號，網址來回", () => {
    expect(examBizLessons("ビジネス 2・7課")).toEqual([2, 7]);
    expect(examBizLessons("ビジネス日本語 2・7・9課（ロールプレイ・記述）")).toEqual([2, 7, 9]);
    expect(examBizLessons("ビジネス日本語（ロールプレイ・記述）")).toEqual([]);
    expect(examBizLessons("6〜10課 読解")).toBeNull();
    const s: ReviewSource = { src: "bank", level: null, lessons: [], qtype: null, scope: "all", count: 50, biz: [2, 7, 9] };
    expect(parseSource(new URLSearchParams(sourceQuery(s)))).toEqual(s);
    expect(parseSource(new URLSearchParams("src=bank&scope=all&count=50"))).not.toHaveProperty("biz");
  });
});

describe("noteBizLessons", () => {
  it("reads lesson numbers after ビジネス without matching 12課 as 2課", () => {
    expect(noteBizLessons("期末複習 12/7｜ビジネス 2課 p.8")).toEqual([2]);
    expect(noteBizLessons("ビジネス 12課")).toEqual([12]);
    expect(noteBizLessons("ビジネス日本語 2・7課")).toEqual([2, 7]);
    expect(noteBizLessons("L2 語彙")).toEqual([]);
  });
});

describe("examChapters: HSJⅡ 9 章以後", () => {
  it("returns both chapters for HSJⅡ 9・10章 and covers up to 18", () => {
    expect(examChapters("HSJⅡ 9・10章")).toEqual(["HSJⅡ 9章", "HSJⅡ 10章"]);
    expect(examChapters("HSJⅡ 17・18章")).toEqual(["HSJⅡ 17章", "HSJⅡ 18章"]);
  });
});
