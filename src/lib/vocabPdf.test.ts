import { describe, expect, it } from "vitest";
import { dbToWord, extraWords, fillFromDb, parseIndexTitle, parseSectionHeading, rowToWord, rubyHtml, vocabPdfHtml } from "./vocabPdf";

describe("vocabPdf", () => {
  it("小節標題拆成編號、標題、頁碼", () => {
    expect(parseSectionHeading("13-1｜町で見かけた子どもたち（p.178–181）")).toEqual({ no: "13-1", title: "町で見かけた子どもたち", pages: "p.178–181" });
    expect(parseSectionHeading("補｜話読聞書・もう一度聞こう（p.186・188）")).toEqual({ no: "補", title: "話読聞書・もう一度聞こう", pages: "p.186・188" });
  });

  it("索引頁標題拿掉前綴與頁碼", () => {
    expect(parseIndexTitle("初中級課本索引｜L13 親の気持ち・子の気持ち（p.177–188）")).toEqual({ title: "親の気持ち・子の気持ち", pages: "p.177–188" });
  });

  it("索引表一列：搭配的「／」不拆、⚠ 和課本原句", () => {
    const w = rowToWord({ 單字: "面接", 讀音: "めんせつ", 標籤: "名", 中文: "面試", 搭配: "面接に来る／行く", 相關: "履歴書", "⚠注意": "中文少說「面接」", 課本原句: "—（課本僅插圖）" })!;
    expect(w.collocations).toEqual(["面接に来る／行く"]);
    expect(w.notes).toEqual(["中文少說「面接」"]);
    expect(w.sentence).toBeUndefined();
    expect(rowToWord({ 單字: "" })).toBeNull();
  });

  it("單字庫一頁：詞性＋活用＋自他當標籤，搭配・用法拆開", () => {
    const w = dbToWord({
      word: "思い出す",
      reading: "おもいだす",
      meaning: "想起來（他動詞）",
      pos: "v. 動詞",
      conj: "五段",
      usage: "・搭配：昔（むかし）のことを思（おも）い出（だ）す：想起以前的事\n・⚠️相關：忘（わす）れる\n・⚠️不能用在…",
      example: "",
    });
    expect(w.tags).toEqual(["動", "I類", "他"]);
    expect(w.meaning).toBe("想起來");
    expect(w.collocations).toEqual(["昔（むかし）のことを思（おも）い出（だ）す：想起以前的事"]);
    expect(w.related).toEqual(["忘（わす）れる"]);
    expect(w.notes).toEqual(["不能用在…"]);
  });

  it("索引表缺讀音、中文用單字庫補；表上沒有的字算課堂補充", () => {
    const row = rowToWord({ 單字: "希望・する", 讀音: "", 中文: "" })!;
    const db = { word: "希望する", reading: "きぼう", meaning: "希望", pos: null, conj: null, usage: "", example: "" };
    expect(fillFromDb(row, db)).toMatchObject({ reading: "きぼう", meaning: "希望" });
    const extra = { ...db, word: "公欠届" };
    expect(extraWords([{ no: "1-1", title: "", pages: "", words: [row] }], [db, extra]).map((w) => w.word)).toEqual(["公欠届"]);
  });

  it("外來語的語源照單字卡從單字庫取，括號裡的中文淡色", () => {
    const row = rowToWord({ 單字: "ホームページ", 讀音: "ホームページ", 中文: "網頁、官網" })!;
    const db = { word: "ホームページ", reading: "ホームページ", meaning: "網頁", pos: null, conj: null, usage: "・搭配：ホームページを見（み）る：看網站\n・語源：英語 homepage（首頁）；日文泛指網站", example: "" };
    const w = fillFromDb(row, db);
    expect(w.related).toEqual(["語源：英語 homepage（首頁）；日文泛指網站"]);
    expect(fillFromDb(w, db).related).toHaveLength(1);
    const html = vocabPdfHtml([{ book: "初中級", lesson: 1, title: "", pages: "", total: 1, sections: [{ no: "1-1", title: "", pages: "", words: [w] }] }], { footer: "x" });
    expect(html).toContain('<span class="lb">語源</span><span>英語 homepage</span><span class="zh">（首頁）</span>');
  });

  it("振假名變 <ruby>，其他字跳脫", () => {
    expect(rubyHtml("情報誌（じょうほうし）<b>")).toBe("<ruby>情報誌<rt>じょうほうし</rt></ruby>&lt;b&gt;");
  });

  it("HTML 每課一個 section，編號連續", () => {
    const w = rowToWord({ 單字: "方", 讀音: "かた", 標籤: "名・尊敬", 中文: "位" })!;
    const html = vocabPdfHtml(
      [{ book: "初中級", lesson: 1, title: "新しい一歩", pages: "p.15–28", total: 2, sections: [{ no: "1-1", title: "アルバイトを探す", pages: "p.16–21", words: [w, w] }] }],
      { footer: "できる日本語 初中級｜每課單字表" },
    );
    expect(html).toContain("第1課");
    expect(html).toContain('class="tag t-keigo">尊敬');
    expect(html).toContain('<span class="no">2</span>');
  });
});
