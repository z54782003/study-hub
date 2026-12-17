import { describe, expect, it } from "vitest";
import { audioFileName, audioText, contentHash, currentAudio, detailAudio, detailExampleHash, genHash, kanjiExampleAudio, kanjiExampleKey, kanjiExampleText, parseAudioFileName, usageAudioTexts, type AudioSource } from "./jaAudioFiles";

const src: AudioSource = { word: "速い", reading: "はやい", pitch: 2, ex1: "新幹線（しんかんせん）が速（はや）いです。", ex2: "", usage: "" };
const nameFor = (kind: "w" | "e1" | "e2", s = src) => audioFileName(kind, contentHash(kind, audioText(kind, s)!), genHash({ speaker: "x" }));

describe("audio file names", () => {
  it("round-trips the name", () => {
    const n = nameFor("e1");
    expect(n).toMatch(/^e1-[0-9a-f]{8}-[0-9a-f]{6}\.mp3$/);
    expect(parseAudioFileName(n)).toMatchObject({ kind: "e1" });
    expect(parseAudioFileName("w-zz.mp3")).toBeNull();
  });
  it("has no text for empty examples and 〜 words without a kana reading", () => {
    expect(audioText("e2", src)).toBeNull();
    expect(audioText("e1", { ...src, ex1: "—" })).toBeNull();
    expect(audioText("e1", { ...src, ex1: " … " })).toBeNull();
    expect(audioText("w", { ...src, word: "〜日", reading: "" })).toBeNull();
    // 有假名讀音的 〜 字也產（2026-12-02）
    expect(audioText("w", { ...src, word: "〜先", reading: "〜さき" })).not.toBeNull();
  });
  it("only uses files whose content still matches Notion", () => {
    const files = [
      { name: nameFor("w"), url: "https://n/w", expires: "2030-01-01T00:00:00Z" },
      { name: nameFor("e1"), url: "https://n/e1", expires: null },
      { name: "notes.pdf", url: "https://n/x", expires: null },
    ];
    expect(Object.keys(currentAudio("pid", src, files))).toEqual(["w", "e1"]);
    expect(currentAudio("pid", src, files).w).toEqual({ url: "https://n/w", expires: "2030-01-01T00:00:00Z", fallback: "/api/vocab-audio/pid/w" });
    // 改了聲調：單字的音檔不算數，例句的照用
    expect(Object.keys(currentAudio("pid", { ...src, pitch: 0 }, files))).toEqual(["e1"]);
    // 改了例句
    expect(Object.keys(currentAudio("pid", { ...src, ex1: "新しい例句です。" }, files))).toEqual(["w"]);
  });
  it("matches usage audio by the line it speaks", () => {
    const withUsage = { ...src, usage: "・搭配：足（あし）が速（はや）い：跑得快\nます形：…\n・⚠️相關：遅（おそ）い（慢）\n・⚠️速い 是速度快" };
    expect(usageAudioTexts(withUsage)).toEqual(["足（あし）が速（はや）い", "遅（おそ）い"]);
    const uName = (t: string) => audioFileName("u", contentHash("u", t), genHash({ speaker: "x" }));
    expect(parseAudioFileName(uName("x"))).toMatchObject({ kind: "u" });
    const files = [
      { name: uName("遅（おそ）い"), url: "https://n/u1", expires: null },
      { name: uName("舊的搭配"), url: "https://n/u0", expires: null },
    ];
    const a = currentAudio("pid", withUsage, files);
    expect(Object.keys(a)).toEqual(["u"]);
    expect(a.u).toEqual({ "遅（おそ）い": { url: "https://n/u1", expires: null, fallback: `/api/vocab-audio/pid/u-${contentHash("u", "遅（おそ）い")}` } });
  });
});

describe("漢字例詞的音檔", () => {
  it("只用詞和讀音都對得上的檔", () => {
    const examples = [
      { word: "本当", reading: "ほんとう" },
      { word: "当たります", reading: "あたります" },
    ];
    const name = (w: string, r: string) => audioFileName("k", contentHash("k", kanjiExampleText(w, r)), "abcdef");
    const files = [
      { name: name("本当", "ほんとう"), url: "https://n/1", expires: null },
      { name: name("当たります", "あたる"), url: "https://n/2", expires: null },
      { name: nameFor("w"), url: "https://n/w", expires: null },
    ];
    const audio = kanjiExampleAudio("pid", examples, files);
    expect(Object.keys(audio)).toEqual([kanjiExampleKey("本当", "ほんとう")]);
    expect(audio[kanjiExampleKey("本当", "ほんとう")].fallback).toMatch(/^\/api\/vocab-audio\/pid\/k-[0-9a-f]{8}$/);
  });
});

describe("detailAudio（漢字詳解例句）", () => {
  it("對得上目前例句的 d- 檔才用，例句改了就不用", () => {
    const ja = "日本（にほん）の電車（でんしゃ）は静（しず）かだと思（おも）います。";
    const files = [
      { name: `d-${detailExampleHash(ja)}-abcdef.mp3`, url: "https://x/1", expires: null },
      { name: `d-${detailExampleHash("舊的例句")}-abcdef.mp3`, url: "https://x/2", expires: null },
      { name: `k-${detailExampleHash(ja)}-abcdef.mp3`, url: "https://x/3", expires: null },
    ];
    const out = detailAudio("pid", [ja], files);
    expect(Object.keys(out)).toEqual([ja]);
    expect(out[ja].url).toBe("https://x/1");
    expect(out[ja].fallback).toBe(`/api/vocab-audio/pid/d-${detailExampleHash(ja)}`);
    expect(parseAudioFileName(files[0].name)?.kind).toBe("d");
  });
});
