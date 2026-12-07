import { describe, expect, it } from "vitest";
import { addDays, diffDays, formatJP, todayISO } from "./dates";
import {
  dailySample,
  firstUnlearnedGrammar,
  matchGrammar,
  n3Progress,
  n3NextLevel,
  quizNextInterval,
  quizUpdate,
  vocabUpdate,
  weekGrammar,
} from "./srs";
import { GRAMMAR_ORDER } from "./config";

describe("dates", () => {
  it("handles month boundaries", () => {
    expect(addDays("2026-10-30", 3)).toBe("2026-11-02");
    expect(diffDays("2026-10-08", "2026-12-18")).toBe(71);
  });
  it("formats in Japanese", () => {
    expect(formatJP("2026-10-27")).toBe("10/27（火）");
  });
  it("uses the given timezone", () => {
    // 2026-10-26 23:30 UTC = 10/27 08:30 in Tokyo
    expect(todayISO("Asia/Tokyo", new Date("2026-10-26T23:30:00Z"))).toBe("2026-10-27");
  });
});

describe("quiz bank SRS", () => {
  it("never-tested question goes from D+1 to D+3 when correct", () => {
    expect(quizNextInterval(null, "2026-10-10", true)).toBe(3);
  });
  it("climbs the ladder from the previous interval", () => {
    expect(quizNextInterval("2026-10-01", "2026-10-04", true)).toBe(7);
    expect(quizNextInterval("2026-10-01", "2026-10-08", true)).toBe(14);
    expect(quizNextInterval("2026-10-01", "2026-10-15", true)).toBe(30);
    expect(quizNextInterval("2026-09-01", "2026-10-01", true)).toBe(30);
  });
  it("resets to D+1 when wrong", () => {
    expect(quizNextInterval("2026-09-01", "2026-10-01", false)).toBe(1);
  });
  it("schedules from today, not from the old due date", () => {
    expect(quizUpdate("2026-10-27", null, "2026-09-07", true)).toEqual({
      lastTested: "2026-10-27",
      result: "✅ 對",
      nextReview: "2026-10-30",
    });
  });
});

describe("vocab familiarity", () => {
  it("wrong answer marks 忘記 and counts", () => {
    expect(vocabUpdate("熟悉", 5, 1, false)).toEqual({ status: "忘記", rightCount: 5, wrongCount: 2 });
  });
  it("忘記 recovers to 學習中, 學習中 needs 3 correct to become 熟悉", () => {
    expect(vocabUpdate("忘記", 0, 2, true).status).toBe("學習中");
    expect(vocabUpdate("學習中", 1, 0, true).status).toBe("學習中");
    expect(vocabUpdate("學習中", 2, 0, true).status).toBe("熟悉");
  });
  it("熟悉 needs 6 correct in total to become 精通", () => {
    expect(vocabUpdate("熟悉", 4, 0, true).status).toBe("熟悉");
    expect(vocabUpdate("熟悉", 5, 0, true).status).toBe("精通");
    expect(vocabUpdate("精通", 9, 0, true).status).toBe("精通");
  });
});

describe("N3", () => {
  it("level transitions", () => {
    expect(n3NextLevel("未學", true)).toBe("學習中");
    expect(n3NextLevel("學習中", true)).toBe("熟悉");
    expect(n3NextLevel("熟悉", true)).toBe("精通");
    expect(n3NextLevel("精通", false)).toBe("忘記");
  });
  it("progress counts the words before today's batch as learned", () => {
    const nos = [18, 19, 28, 206.5, 300, 301];
    expect(n3Progress(nos, 18, 25)).toEqual({ learned: 0, total: 6, left: 6, days: 1 });
    expect(n3Progress(nos, 206.5, 2)).toEqual({ learned: 3, total: 6, left: 3, days: 2 });
    expect(n3Progress(nos, null, 25)).toEqual({ learned: 6, total: 6, left: 0, days: 0 });
  });
  it("next grammar is the first one in the order not learned yet", () => {
    const order = ["〜うちに", "〜かのように", "〜からこそ"];
    const row = (title: string, status: string | null, last: string | null = null) => ({ title, status, last });
    expect(firstUnlearnedGrammar(order, [])).toBe("〜うちに");
    expect(firstUnlearnedGrammar(order, [row("〜うちに／〜ないうちに", "學習中", "2027-01-07"), row("〜かのように（な）", "未學")])).toBe("〜かのように");
    expect(firstUnlearnedGrammar(order, [row("〜うちに", "忘記"), row("〜かのように", "熟悉"), row("〜からこそ", "精通")])).toBeNull();
    // 跳著學過的不影響：照順序第一個沒學的
    expect(firstUnlearnedGrammar(order, [row("〜からこそ", "學習中")])).toBe("〜うちに");
  });
  it("weekend reviews the grammar touched this week", () => {
    const order = ["〜うちに", "〜かのように", "〜からこそ"];
    const rows = [
      { title: "〜うちに", status: "熟悉", last: "2027-01-08" }, // 上週五
      { title: "〜かのように", status: "學習中", last: "2027-01-11" }, // 週一
      { title: "〜からこそ", status: "忘記", last: "2027-01-15" }, // 週五
    ];
    expect(weekGrammar(order, rows, "2027-01-16")).toEqual(["〜かのように", "〜からこそ"]);
    expect(weekGrammar(order, rows, "2027-01-17")).toEqual(["〜かのように", "〜からこそ"]);
  });
  it("matches every grammar in the order list to exactly one real Notion title", () => {
    // 2026-10-26 從「N3 文法補強」資料庫讀到的實際標題
    const titles = [
      "〜からこそ", "〜うちに／〜ないうちに", "〜かわりに／〜反面", "〜ぎみ", "〜ば〜ほど／〜につれて／〜にしたがって",
      "〜わけにはいかない／〜ないわけにはいかない", "〜どころか／〜どころではない", "〜ていく／〜てくる", "〜しかない",
      "〜きる／〜きれない", "〜かのように（な）", "〜ず（に）", "〜っぽい", "〜からといって", "〜たとたん（に）", "〜たて",
      "使役受身（〜させられる）", "〜べき／〜べきではない", "謙讓語動詞表", "〜ながら（逆接）／〜つつ", "〜以上は／〜上で／〜上に",
      "〜ふりをする", "〜最中に", "〜おかげで／〜せいで", "〜に慣れる", "〜向け", "〜こともある", "〜として／〜とともに",
      "〜まま／〜きり／〜っぱなし", "〜に対して／〜に関して／〜について", "尊敬語動詞表", "〜によって／〜による／〜によると",
      "〜たばかり", "〜につき", "〜ものだ／〜ものではない", "〜ようとする", "〜ということだ", "〜的（な）", "〜出す",
      "〜わけだ／〜わけがない／〜わけではない", "〜ことはない", "〜において／〜における", "〜たびに／〜ついでに／〜とおりに",
      "〜恐れがある", "〜て初めて", "〜はず（だ／がない／だった）", "〜次第", "お〜になる／〜（ら）れる／お〜する", "〜がち",
      "〜に違いない／〜に決まっている", "〜さえ／〜こそ／〜すら", "〜を始め（として）",
    ];
    for (const name of GRAMMAR_ORDER) {
      expect(titles.filter((t) => matchGrammar(name, t)), name).toHaveLength(1);
    }
    expect(matchGrammar("〜うちに", "〜がち")).toBe(false);
  });
  it("daily sample is stable for the same seed", () => {
    const items = Array.from({ length: 30 }, (_, i) => ({ id: String(i) }));
    expect(dailySample(items, 10, "2026-10-27")).toEqual(dailySample(items, 10, "2026-10-27"));
    expect(dailySample(items, 10, "2026-10-27")).toHaveLength(10);
  });

  it("quizUpdate：同一天再答對不升級，答錯照樣回 D+1", () => {
    // 早上答對：D+1 階 → D+3
    expect(quizUpdate("2026-12-07", "2026-12-06", "2026-12-07", true).nextReview).toBe("2026-12-10");
    // 晚上同一題又答對：維持 12/10，不跳到 D+7
    expect(quizUpdate("2026-12-07", "2026-12-07", "2026-12-10", true)).toEqual({ lastTested: "2026-12-07", result: "✅ 對", nextReview: "2026-12-10" });
    expect(quizUpdate("2026-12-07", "2026-12-07", "2026-12-10", false).nextReview).toBe("2026-12-08");
  });
});
