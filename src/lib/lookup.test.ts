import { describe, expect, it } from "vitest";
import { byRank, cleanQuery, isJapanese, matchingExamples, matchRank, vocabCardHref } from "./lookup";

describe("lookup", () => {
  it("整理查詢字串", () => {
    expect(cleanQuery("　 食べる  ")).toBe("食べる");
  });

  it("判斷日文", () => {
    expect(isJapanese("たべる")).toBe(true);
    expect(isJapanese("駅")).toBe(true);
    expect(isJapanese("apple")).toBe(false);
  });

  it("完全一樣 > 開頭一樣 > 其他；意思用、分開的也算完全一樣", () => {
    expect(matchRank("駅", ["駅", "えき", "車站"])).toBe(0);
    expect(matchRank("車站", ["駅", "えき", "車站、站"])).toBe(0);
    expect(matchRank("えき", ["駅前", "えきまえ", "車站前"])).toBe(1);
    expect(matchRank("站", ["駅前", "えきまえ", "車站前"])).toBe(2);
    const items = [{ w: "駅前" }, { w: "最寄り駅" }, { w: "駅" }];
    expect(byRank("駅", items, (x) => [x.w]).map((x) => x.w)).toEqual(["駅", "駅前", "最寄り駅"]);
    const mixed = [
      { w: "lower", m: "降低" },
      { w: "降りる", m: "下車" },
    ];
    expect(byRank("降", mixed, (x) => [x.w], (x) => [x.m]).map((x) => x.w)).toEqual(["降りる", "lower"]);
    const tie = [{ w: "食べ過ぎる" }, { w: "食べ放題" }, { w: "食べる" }];
    expect(byRank("食べ", tie, (x) => [x.w]).map((x) => x.w)).toEqual(["食べる", "食べ放題", "食べ過ぎる"]);
  });

  it("單字卡網址", () => {
    expect(vocabCardHref({ id: "p1", lang: "ja", lesson: "初中級 L10" })).toBe(`/ja/words?level=${encodeURIComponent("初中級")}&lesson=10&sec=all&w=p1`);
    expect(vocabCardHref({ id: "p1", lang: "ja", lesson: "未分類" })).toBeNull();
    expect(vocabCardHref({ id: "p2", lang: "en", lesson: null, cefr: "B2" })).toBe("/en/words?level=B2&sec=all&w=p2");
    expect(vocabCardHref({ id: "p2", lang: "en", lesson: null, cefr: null })).toBeNull();
  });

  it("漢字例詞：查字本身全部顯示，查詞只留那個詞", () => {
    const ex = [
      { word: "降ります", reading: "おります", zh: "下車" },
      { word: "以降", reading: "いこう", zh: "以後" },
    ];
    expect(matchingExamples("降", "降", ex)).toHaveLength(2);
    expect(matchingExamples("以降", "降", ex).map((e) => e.word)).toEqual(["以降"]);
  });
});
