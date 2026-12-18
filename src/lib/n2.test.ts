import { describe, expect, it } from "vitest";
import { firstUnlearnedN2, n2Due, parseN2Examples, type N2Item } from "./n2";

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
  it("lists learned items whose interval has passed, oldest first", () => {
    const at = (title: string, status: string | null, last: string | null) => ({ ...item(title, 1, status), last });
    const day = "2027-04-20";
    const items = [
      at("新", null, null),
      at("未學", "未學", "2027-04-01"),
      at("學習中・到期", "學習中", "2027-04-16"),
      at("學習中・還沒", "學習中", "2027-04-18"),
      at("忘記", "忘記", "2027-04-19"),
      at("熟悉", "熟悉", "2027-04-10"),
      at("精通", "精通", "2027-04-01"),
      at("今天複習過", "忘記", day),
      at("沒有日期", "熟悉", null),
    ];
    expect(n2Due(items, day).map((i) => i.title)).toEqual(["沒有日期", "熟悉", "學習中・到期", "忘記"]);
  });
});
