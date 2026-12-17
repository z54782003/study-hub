import { describe, expect, it } from "vitest";
import { favGroup, favGroups, favTab } from "./favorites";

describe("favGroups", () => {
  it("orders Japanese lessons by book then number, ignoring words without a lesson", () => {
    const items = ["初中級 L2", "初級 L10", "ビジネス 7課", "初級 L2", "初級 L2", null].map((lesson) => ({ kind: "vocab", lang: "ja", lesson }));
    expect(favGroups("ja", items)).toEqual([
      { group: "初級 L2", n: 2 },
      { group: "初級 L10", n: 1 },
      { group: "初中級 L2", n: 1 },
      { group: "ビジネス 7課", n: 1 },
    ]);
  });
  it("uses CEFR for English, chapters for kanji and level for N3", () => {
    expect(favGroups("en", [{ kind: "vocab", lang: "en", cefr: "B2" }, { kind: "vocab", lang: "en", cefr: "B1" }]).map((g) => g.group)).toEqual(["B1", "B2"]);
    expect(favGroups("kanji", [{ kind: "kanji", chapter: "HSJⅡ 1章" }, { kind: "kanji", chapter: "HSJⅠ 9章" }]).map((g) => g.group)).toEqual(["HSJⅠ 9章", "HSJⅡ 1章"]);
    expect(favGroup({ kind: "n3", level: "N2+" })).toBe("N2+");
  });
  it("defaults unknown tabs to Japanese", () => expect(favTab("x")).toBe("ja"));
});
