import { describe, expect, it } from "vitest";
import { choiceQuestion, kanjiChoices, nearReadings, otherReadings } from "./choices";
import type { N3WordItem, VocabItem } from "./types";

const vocab = (id: string, word: string, reading: string, meaning: string, lang: "ja" | "en" = "ja") =>
  ({ kind: "vocab", id, word, reading, meaning, lang, examples: [] }) as unknown as VocabItem;

describe("nearReadings", () => {
  it("makes three different look-alike readings", () => {
    const r = nearReadings("しゃしん");
    expect(r).toHaveLength(3);
    expect(new Set(r).size).toBe(3);
    expect(r).not.toContain("しゃしん");
    // 都是只改一兩個地方的讀法
    for (const x of r) expect(Math.abs([...x].length - 4)).toBeLessThanOrEqual(2);
  });
  it("includes the small/large kana swap", () => {
    expect(nearReadings("しゃしん", "x").concat(nearReadings("しゃしん", "y"), nearReadings("しゃしん", "z"))).toContain("しやしん");
  });
});

describe("choiceQuestion", () => {
  it("asks for the reading of a kanji word", () => {
    const q = choiceQuestion(vocab("a", "写真", "しゃしん", "照片"), []);
    expect(q?.ask).toBe("選出正確的讀音");
    expect(q?.options).toContain("しゃしん");
    expect(q?.options).toHaveLength(4);
  });
  it("asks for the meaning of an English word, using other words as distractors", () => {
    const pool = [vocab("e1", "lift", "/lɪft/", "電梯", "en"), vocab("e2", "boot", "/buːt/", "後車廂", "en"), vocab("e3", "flat", "/flæt/", "公寓；平的", "en"), vocab("e4", "lorry", "/ˈlɔːri/", "卡車", "en")];
    const q = choiceQuestion(pool[2], pool);
    expect(q?.answer).toBe("公寓");
    expect(q?.options.sort()).toEqual(["公寓", "卡車", "後車廂", "電梯"].sort());
  });
  it("short readings with few kana edits still get four options (same-row vowel swaps)", () => {
    for (const [w, r] of [["丸い", "まるい"], ["屋根", "やね"], ["紙", "かみ"], ["蚊", "か"], ["火", "ひ"]]) {
      const q = choiceQuestion(vocab(w, w, r, "x"), []);
      expect(q?.options).toHaveLength(4);
      expect(new Set(q?.options).size).toBe(4);
      expect(q?.options).toContain(r);
    }
  });
  it("falls back to fill-in when there are too few other words", () => {
    expect(choiceQuestion(vocab("k", "ネギ", "ねぎ", "蔥"), [])).toBeNull();
  });
  it("works for N3 words", () => {
    const n3 = { kind: "n3", id: "n", word: "経験", reading: "けいけん", meaning: "經驗" } as unknown as N3WordItem;
    expect(choiceQuestion(n3, [])?.options).toContain("けいけん");
  });
});

describe("kanjiChoices", () => {
  const k = (id: string, kanji: string, meaning: string, examples: { word: string; reading: string; zh: string }[] = []) =>
    ({ kind: "kanji", id, kanji, on: "", kun: "", meaning, examples, hint: "", confusable: "", chapter: null, status: null }) as const;
  const pool = [k("a", "休", "休息"), k("b", "歌", "歌；唱"), k("c", "山", "山")];
  it("asks the reading of every example word, but skips a meaning written with the same kanji", () => {
    const item = k("t", "体", "身體", [
      { word: "体", reading: "からだ", zh: "身體" },
      { word: "体重", reading: "たいじゅう", zh: "體重" },
    ]);
    const steps = kanjiChoices(item, [item, ...pool]);
    expect(steps.map((s) => [s.prompt, s.answer])).toEqual([
      ["体", "からだ"],
      ["体重", "たいじゅう"],
    ]);
  });
  it("asks the meaning when it differs from the Chinese character", () => {
    const item = k("t", "当", "命中；抽中", [{ word: "本当", reading: "ほんとう", zh: "真的" }]);
    const steps = kanjiChoices(item, [item, ...pool]);
    expect(steps.map((s) => [s.prompt, s.answer])).toEqual([
      ["本当", "ほんとう"],
      ["当", "命中"],
    ]);
    for (const s of steps) {
      expect(s.options).toHaveLength(4);
      expect(s.options).toContain(s.answer);
    }
  });
  it("gives nothing when there are no examples and not enough other meanings", () => {
    expect(kanjiChoices(k("t", "体", "身體"), [])).toEqual([]);
  });
});

describe("課本讀音為準：其他讀法不當錯的選項，寫在解析", () => {
  it("otherReadings 拿讀音欄第一個以外的讀法", () => {
    expect(otherReadings("なん／なに")).toEqual(["なに"]);
    expect(otherReadings("ばっかり（口語）／ばかり")).toEqual(["ばかり"]);
    expect(otherReadings("しゃしん")).toEqual([]);
  });
  it("ばっかり／ばかり：選項不出 ばかり，答案是 ばっかり，note 寫也念", () => {
    // 不排除的話，ばっかり 拿掉促音就是 ばかり
    expect(["x", "y", "z", "w"].flatMap((seed) => nearReadings("ばっかり", seed))).toContain("ばかり");
    for (const id of ["a", "b", "c", "d", "e"]) {
      const q = choiceQuestion(vocab(id, "許り", "ばっかり／ばかり", "只是"), []);
      expect(q?.answer).toBe("ばっかり");
      expect(q?.options).not.toContain("ばかり");
      expect(q?.note).toBe("也念 ばかり；這裡以課本的「ばっかり」為準");
    }
    expect(choiceQuestion(vocab("a", "写真", "しゃしん", "照片"), [])?.note).toBeUndefined();
  });
});
