import { describe, expect, it } from "vitest";
import { keyPoints, noteCallouts, parseNoteGrammar, type NoteBlock, type Seg } from "./noteGrammar";

const segs = (...parts: (string | [string])[]): Seg[] => parts.map((x) => (typeof x === "string" ? { text: x, bold: false } : { text: x[0], bold: true }));
const p = (type: string, ...parts: (string | [string])[]): NoteBlock => ({ type, segs: segs(...parts) });
const table = (header: boolean, ...rows: string[][]): NoteBlock => ({ type: "table", segs: [], header, rows: rows.map((r) => r.map((c) => segs(c))) });
const text = (l: Seg[]) => l.map((s) => s.text).join("");

describe("class note grammar", () => {
  it("keeps 句型・說明・例・易錯 under the 文法 heading and drops the rest", () => {
    const g = parseNoteGrammar([
      p("heading_2", "上課流程"),
      p("paragraph", ["① 不是文法"]),
      p("heading_2", "文法（全部）"),
      p("paragraph", ["① 〜ために、〜（目的）"]),
      p("bulleted_list_item", "句型：V辞書形＋ために"),
      p("bulleted_list_item", "說明：", ["目的「為了〜」"], "。"),
      p("bulleted_list_item", "例：ケーキを作るために卵を買います。／健康のために歩きます。／三つ目。"),
      p("bulleted_list_item", "⚠️易錯：", ["×上手するために"]),
      p("bulleted_list_item", "🎙️逐字（日）：「ためにです」"),
      p("bulleted_list_item", "📘出處：本冊 p.48"),
      p("heading_2", "單字・表現（全部）"),
      p("paragraph", ["② 不算"]),
    ]);
    expect(g).toHaveLength(1);
    expect(g[0].title).toBe("〜ために、〜（目的）");
    expect(g[0].pattern.map(text)).toEqual(["V辞書形＋ために"]);
    expect(g[0].explain).toEqual([segs(["目的「為了〜」"], "。")]);
    expect(g[0].examples.map((e) => text(e.ja))).toEqual(["ケーキを作るために卵を買います。", "健康のために歩きます。"]);
    expect(g[0].mistakes).toEqual([segs(["×上手するために"])]);
  });

  it("reads nested bullets and examples from the table after 「例：」", () => {
    const g = parseNoteGrammar([
      p("heading_2", "文法"),
      p("paragraph", "① 〜んですが"),
      { ...p("bulleted_list_item", "說明："), children: [p("bulleted_list_item", "開場白"), p("bulleted_list_item", "だ→な")] },
      p("bulleted_list_item", "例："),
      table(true, ["例句", "出處"], ["歯が痛いんですが、〜。", "老師"], ["ちょっと聞きたいんですが。", "老師"], ["三つ目。", "—"]),
      { ...p("bulleted_list_item", "⚠️易錯："), children: [p("bulleted_list_item", "①後面才是重點")] },
      p("paragraph", "② 〜なら"),
      p("bulleted_list_item", "例："),
      table(true, ["問", "推薦（〜なら）", "理由", "出處"], ["スキーがしたいんですが。", "スキーなら北海道がいいですよ。", "雪がいい。", "老師"], ["—", "温泉なら別府がいいですよ。", "—", "老師"]),
      p("paragraph", "③ 〜までに"),
      p("bulleted_list_item", "例："),
      table(true, ["例句", "說明"], ["金曜日までに出してください。", "最晚星期五"]),
    ]);
    expect(g[0].explain.map(text)).toEqual(["開場白", "だ→な"]);
    expect(g[0].examples.map((e) => text(e.ja))).toEqual(["歯が痛いんですが、〜。", "ちょっと聞きたいんですが。"]);
    expect(g[0].mistakes.map(text)).toEqual(["①後面才是重點"]);
    expect(g[1].examples.map((e) => text(e.ja))).toEqual(["スキーがしたいんですが。 → スキーなら北海道がいいですよ。", "温泉なら別府がいいですよ。"]);
    // 問答都有的列優先
    const q = parseNoteGrammar([p("heading_2", "文法"), p("paragraph", "① x"), p("bulleted_list_item", "例："), table(true, ["問", "答"], ["—", "只有答。"], ["問。", "答。"])]);
    expect(q[0].examples.map((e) => text(e.ja))).toEqual(["問。 → 答。", "只有答。"]);
    expect(g[2].examples).toEqual([{ ja: segs("金曜日までに出してください。"), note: "最晚星期五" }]);
  });
});

describe("dialogue-style examples", () => {
  it("keeps A：／B： lines under 例： as examples", () => {
    const g = parseNoteGrammar([
      p("heading_2", "文法"),
      p("paragraph", "① 〜ために"),
      p("bulleted_list_item", "句型：V＋ために"),
      p("bulleted_list_item", "例："),
      p("bulleted_list_item", "A：日本へ行くために貯金しています。"),
      p("bulleted_list_item", "B：いいですね。"),
      p("bulleted_list_item", "⚠️易錯：ために ≠ ように"),
    ]);
    expect(g[0].examples.map((e) => text(e.ja))).toEqual(["A：日本へ行くために貯金しています。", "B：いいですね。"]);
    expect(g[0].mistakes).toHaveLength(1);
  });
});

describe("keyPoints", () => {
  it("keeps the bold parts of each line and skips one- or two-character highlights", () => {
    const lines = [segs("接續：「ん」前面接", ["普通形"], "。", ["な形容詞要把「だ」→「な」"], "（病気", ["な"], "んですが）。"), segs("沒有粗體的一行"), segs("①", ["×広いと → ○広くて"], "。")];
    expect(keyPoints(lines).map(text)).toEqual(["普通形；な形容詞要把「だ」→「な」", "×広いと → ○広くて"]);
  });
  it("falls back to the full text when nothing is bold", () => {
    expect(keyPoints([segs("全部普通。")]).map(text)).toEqual(["全部普通。"]);
  });
});

describe("bulleted grammar points (2026-11 notes)", () => {
  it("reads ① written as a bullet with 句型・說明・例句 under it, and drops the source in the title", () => {
    const g = parseNoteGrammar([
      p("heading_2", "文法（全部）"),
      {
        ...p("bulleted_list_item", ["① 〜と言っていました（📕p.158 [1]／📗別冊 p.43 [1]）"]),
        children: [
          p("bulleted_list_item", "句型：普通形＋と言っていました"),
          p("bulleted_list_item", "說明：", ["轉達別人之前說過的話"], "。"),
          p("bulleted_list_item", "例句：休むと言っていましたよ。（📕チャレンジ1）／行くと言ってましたよ。／三つ目。"),
          p("bulleted_list_item", "🎙️老師原句：「前言ってたのを聞いて伝える」"),
        ],
      },
      { ...p("bulleted_list_item", ["② 命令形"]), children: [p("bulleted_list_item", "句型：い段→え段")] },
      p("bulleted_list_item", ["④ Vながら、〜（同時進行，📕p.159 [4]／📗別冊 p.44 [4]）"]),
      p("heading_2", "單字・表現"),
    ]);
    expect(g.map((x) => [x.no, x.title])).toEqual([
      ["①", "〜と言っていました"],
      ["②", "命令形"],
      ["④", "Vながら、〜（同時進行）"],
    ]);
    expect(g[0].pattern.map(text)).toEqual(["普通形＋と言っていました"]);
    expect(g[0].explain.map(text)).toEqual(["轉達別人之前說過的話。"]);
    expect(g[0].examples.map((e) => text(e.ja))).toEqual(["休むと言っていましたよ。（📕チャレンジ1）", "行くと言ってましたよ。"]);
    expect(g[1].pattern.map(text)).toEqual(["い段→え段"]);
  });

  it("reads the 今日重點 and 今日要注意 callouts", () => {
    const c = noteCallouts([
      { ...p("callout", ["今日重點"]), children: [p("bulleted_list_item", ["Vながら"], "：同時做兩個動作。")] },
      { ...p("callout", ["今日要注意（考前掃這格）"]), children: [p("bulleted_list_item", "ながら 接ます形")] },
      { ...p("callout", ["作業"]), children: [p("bulleted_list_item", "LMS")] },
      { ...p("callout"), children: [p("paragraph", ["今日重點"]), p("bulleted_list_item", "標題寫在第一行")] },
    ]);
    expect(c.map((x) => [x.title, x.warn, x.lines.map(text)])).toEqual([
      ["今日重點", false, ["Vながら：同時做兩個動作。"]],
      ["今日要注意", true, ["ながら 接ます形"]],
      ["今日重點", false, ["標題寫在第一行"]],
    ]);
  });
});
