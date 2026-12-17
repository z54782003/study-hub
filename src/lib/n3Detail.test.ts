import { describe, expect, it } from "vitest";
import { DETAIL_HEADING, detailLines, parseDetail, withoutDuplicateCollocations, type N3Detail } from "./n3Detail";

const sample: N3Detail = {
  usage: "表示經過一段時間得到的知識或技能。",
  forms: [],
  collocations: [
    { ja: "経験を積む", zh: "累積經驗" },
    { ja: "経験がある", zh: "有經驗" },
  ],
  examples: [{ ja: "海外で働いた経験があります。", kana: "かいがいではたらいたけいけんがあります。", zh: "我有在海外工作的經驗。" }],
  compare: "体験：親身體驗一次的事。",
};

describe("n3 detail", () => {
  it("round-trips through Notion paragraphs", () => {
    const blocks = [
      { type: "paragraph", text: "舊的備註" },
      { type: "heading_3", text: DETAIL_HEADING },
      ...detailLines(sample).map((text) => ({ type: "paragraph", text })),
    ];
    expect(parseDetail(blocks)).toEqual(sample);
  });
  it("keeps grammar forms and stops at the next heading", () => {
    const d = parseDetail([
      { type: "heading_3", text: "📘 詳解（AI）" },
      { type: "paragraph", text: "接續：動詞た形＋ばかり" },
      { type: "paragraph", text: "接續：名詞＋の＋ばかり" },
      { type: "heading_2", text: "筆記" },
      { type: "paragraph", text: "用法：不算" },
    ]);
    expect(d?.forms).toEqual(["動詞た形＋ばかり", "名詞＋の＋ばかり"]);
    expect(d?.usage).toBe("");
  });
  it("reads items put in one paragraph with line breaks", () => {
    const d = parseDetail([{ type: "heading_3", text: DETAIL_HEADING }, { type: "paragraph", text: detailLines(sample).join("\n") }]);
    expect(d).toEqual(sample);
  });
  it("treats unlabeled lines as more of the previous item", () => {
    const d = parseDetail([
      { type: "heading_3", text: DETAIL_HEADING },
      { type: "paragraph", text: "搭配：経験を積む＝累積經驗\n経験がある＝有經驗" },
      { type: "paragraph", text: "例句：A。｜a。｜甲。\nB。｜b。｜乙。" },
    ]);
    expect(d?.collocations).toEqual(sample.collocations);
    expect(d?.examples.map((e) => e.zh)).toEqual(["甲。", "乙。"]);
  });
  it("returns null without the heading", () => {
    expect(parseDetail([{ type: "paragraph", text: "用法：…" }])).toBeNull();
  });
});

describe("withoutDuplicateCollocations", () => {
  const d = (ja: string[]) => ({ usage: "", forms: [], collocations: ja.map((j) => ({ ja: j, zh: "" })), examples: [], compare: "" });
  it("全部和例詞重複就拿掉搭配", () => {
    const r = withoutDuplicateCollocations(d(["思（おも）います", "思（おも）い出（だ）します", "不思議（ふしぎ）"]), ["思います", "思い出します", "不思議"]);
    expect(r.collocations).toEqual([]);
  });
  it("部分重複只拿掉重複的", () => {
    const r = withoutDuplicateCollocations(d(["思（おも）います", "思（おも）い切（き）って"]), ["思います", "思い出します"]);
    expect(r.collocations.map((c) => c.ja)).toEqual(["思（おも）い切（き）って"]);
  });
});
