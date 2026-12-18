import "server-only";
// N3 模擬試験：讀 Notion 的題目、交卷寫作答紀錄
import { DS } from "./config";
import { today } from "./data";
import { mockWrongIds, pageIdFromUrl, parseMockOptions, type MockQuestion } from "./mockExam";
import { date, files, getPage, hasNotion, mapLimit, notion, numOrNull, queryAll, select, text, w, type Page } from "./notion";

const useMock = () => !hasNotion() && process.env.MOCK === "1";

const toQuestion = (p: Page): MockQuestion => ({
  id: p.id,
  no: text(p, "題號"),
  section: select(p, "科目") ?? "",
  part: text(p, "大題"),
  order: numOrNull(p, "順序") ?? 0,
  prompt: text(p, "題目"),
  options: parseMockOptions(text(p, "選項")),
  answer: numOrNull(p, "正解"),
  passage: text(p, "文章"),
  group: text(p, "組"),
  audio: files(p, "音檔").length ? `/api/mock-audio/${p.id}` : null,
  explanation: text(p, "解析"),
});

const MOCK_PAPER: MockQuestion[] = [
  { id: "m1", no: "問題1-1", section: "文字・語彙", part: "問題1 漢字読み", order: 1, prompt: "駅の【近く】にスーパーがあります。", options: ["ちかく", "ぢかく", "きんく", "こんく"], answer: 1, passage: "", group: "", audio: null, explanation: "近く＝ちかく" },
  { id: "m2", no: "問題1-2", section: "文字・語彙", part: "問題1 漢字読み", order: 2, prompt: "【両親】に電話した。", options: ["りょうおや", "りょうしん", "りょしん", "りょうじん"], answer: 2, passage: "", group: "", audio: null, explanation: "" },
  { id: "m3", no: "問題1-1", section: "文法・読解", part: "問題1 文法形式の判断", order: 3, prompt: "雨が降らない（　）、帰りましょう。", options: ["うちに", "あいだ", "までに", "ところ"], answer: 1, passage: "", group: "", audio: null, explanation: "〜ないうちに：在…之前" },
  { id: "m4", no: "問題4-1", section: "文法・読解", part: "問題4 内容理解（短文）", order: 4, prompt: "この人がいちばん言いたいことは何か。", options: ["早く寝たほうがいい", "朝ご飯は大切だ", "運動は体にいい", "水をたくさん飲もう"], answer: 2, passage: "毎朝ご飯を食べると、一日元気に過ごせます。忙しくても、朝ご飯だけは食べましょう。", group: "4-1", audio: null, explanation: "" },
  { id: "m5", no: "問題1-1", section: "聴解", part: "問題1 課題理解", order: 5, prompt: "男の人はこのあと何をしますか。", options: ["コピーをする", "会議室へ行く", "電話をかける", "資料を読む"], answer: 3, passage: "", group: "聴1-1", audio: null, explanation: "" },
];

/** 有哪幾卷、各幾題 */
export async function getMockPapers(): Promise<{ paper: string; count: number }[]> {
  if (useMock()) return [{ paper: "第1回", count: MOCK_PAPER.length }];
  const pages = await queryAll(DS.mockExam, undefined, undefined, 3000, ["卷"]);
  const by = new Map<string, number>();
  for (const p of pages) {
    const k = select(p, "卷");
    if (k) by.set(k, (by.get(k) ?? 0) + 1);
  }
  return [...by].map(([paper, count]) => ({ paper, count })).sort((a, b) => a.paper.localeCompare(b.paper, "ja", { numeric: true }));
}

export async function getMockPaper(paper: string): Promise<MockQuestion[]> {
  if (useMock()) return paper === "第1回" ? MOCK_PAPER : [];
  const pages = await queryAll(DS.mockExam, { property: "卷", select: { equals: paper } }, [{ property: "順序", direction: "ascending" }], 500);
  return pages.map(toQuestion);
}

const sameDs = (p: Page, ds: string) => p.parent.type === "data_source_id" && p.parent.data_source_id.replace(/-/g, "") === ds.replace(/-/g, "");

/** 聴解音檔：Notion 當下有效的網址 */
export async function mockAudioUrl(id: string): Promise<string | null> {
  const p = await getPage(id);
  if (!sameDs(p, DS.mockExam)) return null;
  return files(p, "音檔")[0]?.url ?? null;
}

const rich = (s: string) => ({ rich_text: s ? [{ text: { content: s.slice(0, 1900) } }] : [] });

const opt = (q: MockQuestion, n: number | undefined) => (n ? `${n} ${q.options[n - 1] ?? ""}`.trim() : "（沒作答）");

/** 一題寫一筆作答紀錄（類型＝模擬試験） */
function writeAttempt(paper: string, q: MockQuestion, pick: number | undefined, day: string) {
  return notion().pages.create({
    parent: { type: "data_source_id", data_source_id: DS.attempts },
    properties: {
      題目: w.title(`${paper} ${q.section} ${q.no}`.slice(0, 200)),
      日期: w.date(day),
      類型: w.select("模擬試験"),
      語言: w.select("🇯🇵 日文"),
      結果: w.select(pick === q.answer ? "✅ 對" : "❌ 錯"),
      批改方式: w.select("自動比對"),
      我的答案: rich(opt(q, pick)),
      正確答案: rich(opt(q, q.answer ?? undefined)),
      來源頁面: { url: `https://www.notion.so/${q.id.replace(/-/g, "")}` },
    } as never,
  });
}

/** 交卷：每題在作答紀錄寫一筆（類型＝模擬試験，沒作答的也寫，算錯） */
export async function submitMock(paper: string, picks: Record<string, number>): Promise<number> {
  if (useMock()) return 0;
  const questions = (await getMockPaper(paper)).filter((q) => q.answer != null);
  const day = today();
  await mapLimit(questions, 3, (q) => writeAttempt(paper, q, picks[q.id], day));
  return questions.length;
}

export type MockMistake = MockQuestion & { paper: string };

/**
 * 模擬卷錯題：作答紀錄裡類型＝模擬試験、每題最後一次是錯的。
 * 文章和音檔放在同一組（同卷同組）的第一題，錯題本身沒有的就從那裡帶過來。
 */
export async function getMockMistakes(): Promise<MockMistake[]> {
  if (useMock()) return MOCK_PAPER.filter((q) => q.id !== "m1").map((q) => ({ ...q, paper: "第1回" }));
  const [attempts, pages] = await Promise.all([
    // 還沒交過模擬卷時「類型」沒有「模擬試験」這個選項，Notion 會報錯：當成沒有作答
    queryAll(DS.attempts, { property: "類型", select: { equals: "模擬試験" } }, [{ property: "日期", direction: "descending" }], 5000, ["日期", "結果", "來源頁面"]).catch(
      (e: unknown) => {
        if (e instanceof Error && /select option .*模擬試験.* not found/.test(e.message)) return [];
        throw e;
      },
    ),
    queryAll(DS.mockExam, undefined, [{ property: "順序", direction: "ascending" }], 3000),
  ]);
  const rows = attempts.flatMap((p) => {
    const id = pageIdFromUrl(text(p, "來源頁面"));
    return id ? [{ id, day: date(p, "日期") ?? "", created: p.created_time, ok: select(p, "結果") === "✅ 對" }] : [];
  });
  const wrong = new Set(mockWrongIds(rows));
  const all = pages.map((p) => ({ ...toQuestion(p), paper: select(p, "卷") ?? "" }));
  const material = new Map<string, { passage: string; audio: string | null }>();
  for (const q of all) {
    const k = `${q.paper}|${q.group}`;
    if (q.group && !material.has(k) && (q.passage || q.audio)) material.set(k, { passage: q.passage, audio: q.audio });
  }
  return all
    .filter((q) => wrong.has(q.id) && q.answer != null)
    .map((q) => {
      const m = q.group ? material.get(`${q.paper}|${q.group}`) : undefined;
      return { ...q, passage: q.passage || m?.passage || "", audio: q.audio ?? m?.audio ?? null };
    });
}

/** 錯題重做：一題寫一筆作答紀錄，回傳對不對 */
export async function recordMockAnswer(id: string, pick: number): Promise<boolean> {
  if (useMock()) return true;
  const p = await getPage(id);
  if (!sameDs(p, DS.mockExam)) throw new Error("不是模擬試験的題目");
  const q = toQuestion(p);
  await writeAttempt(select(p, "卷") ?? "", q, pick, today());
  return pick === q.answer;
}
