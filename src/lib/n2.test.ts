import { describe, expect, it } from "vitest";
import { firstUnlearnedN2, parseN2Examples, type N2Item } from "./n2";

const item = (title: string, order: number | null, status: string | null): N2Item => ({
  id: title, title, order, connect: "", meaning: "", examples: [], confusable: "", note: "", status, last: null, url: "#",
});

describe("N2 grammar", () => {
  it("picks the first unlearned item by order", () => {
    const items = [item("〜わけだ", 3, null), item("〜うちに", 1, "學習中"), item("〜ものの", 2, "未學"), item("〜ざるを得ない", null, null)];
    expect(firstUnlearnedN2(items)?.title).toBe("〜ものの");
    expect(firstUnlearnedN2([item("a", 1, "熟悉")])).toBeNull();
  });
  it("splits example lines into Japanese and Chinese", () => {
    expect(parseN2Examples("・雨（あめ）が降（ふ）っているうちに帰ろう｜趁還在下雨…\n\n2. 見るだけ")).toEqual([
      { ja: "雨（あめ）が降（ふ）っているうちに帰ろう", zh: "趁還在下雨…" },
      { ja: "見るだけ", zh: "" },
    ]);
  });
});
