import type { CalendarEvent } from "./calendar";

export type Link = { title: string; url: string };

export type TodayData = {
  date: string;
  dateLabel: string;
  /** 從「紀錄」點進來看過去某一天（到期複習、TED、閱讀是現在的狀態，不顯示） */
  past: boolean;
  weekend: boolean;
  exams: { date: string; name: string; scope: string; daysLeft: number }[];
  homework: { text: string; due: string; url: string; daysLeft: number }[];
  /** null = 沒有設定 ICAL_URLS */
  calendar: CalendarEvent[] | null;
  /** 今天沒有行程時，往後 14 天內下一個有行程的日子 */
  nextCalendar: { date: string; events: CalendarEvent[] } | null;
  preview:
    | (Link & { lesson: string | null; exam: string | null; grammarTitle: string | null; grammar: string[]; grammarNote: string | null })
    | null;
  n3: { count: number; grammar: { name: string; url: string | null }[] } | null;
  classNote: (Link & { id: string; review: string | null; status: string | null; summary: string; homework: string }) | null;
  review: { quiz: number; n3: number; grammar: number };
  /** 初中級還沒複習（複習＝未複習）的課堂筆記；oldest＝最舊那篇的標題 */
  pendingNotes: { count: number; oldest: string } | null;
  /** 寒假清債：題庫積壓（到期的 ❌／未作答）還有幾題、預計哪天清完、N3 單字預計哪天開始 */
  debt?: { left: number; clearOn: string; n3From: string } | null;
  /** 4 月期：今天的 N2 文法 */
  n2?: { title: string; meaning: string } | null;
  ted: (Link & { progress: string | null }) | null;
  books: (Link & { type: string | null })[];
  /** Life Planner Tasks：日文／學習類、今天到期（daysLate 0）或逾期的 */
  todos: { id: string; title: string; url: string; area: string | null; daysLate: number; status: string | null }[];
  errors: string[];
};

export type QuizItem = {
  kind: "quiz";
  id: string;
  prompt: string;
  qtype: string | null;
  answer: string;
  explanation: string;
  lastResult: string | null;
  /** 最近一次答錯時寫的答案 */
  myAnswer: string;
  lastTested: string | null;
};

export type N3WordItem = {
  kind: "n3";
  id: string;
  word: string;
  reading: string;
  meaning: string;
  pos: string | null;
  note: string;
  level: string | null;
  status: string | null;
  source: "batch" | "due";
  /** VOICEVOX 發音檔（gen-audio --n3），沒有就瀏覽器發音 */
  audio?: AudioRef | null;
};

export type GrammarItem = {
  kind: "grammar";
  id: string;
  pattern: string;
  meaning: string;
  connection: string;
  confusable: string;
  status: string | null;
  /** N2 文法資料庫的文型（沒有就是 N3 文型） */
  n2?: boolean;
};

/** 📖 單字庫的字（日文依課次、英文依熟悉度） */
/** 預先產生的發音檔（Notion 單字庫「發音檔」欄）：url 一小時後失效，過期就走 fallback（App 的轉址路徑） */
export type AudioRef = { url: string; expires: string | null; fallback: string };

export type VocabItem = {
  kind: "vocab";
  id: string;
  word: string;
  reading: string;
  meaning: string;
  pos: string | null;
  usage: string;
  examples: { ja: string; zh: string; audio?: AudioRef }[];
  lesson: string | null;
  /** 英文的 CEFR（收藏頁篩選用） */
  cefr?: string | null;
  lang: "ja" | "en";
  /** 單字的發音檔；沒有（英文、帶「〜」、還沒產生、內容改過）就用瀏覽器發音 */
  audio?: AudioRef;
  /** 搭配・用法每一行的發音檔，key 是那一行要念的日文（usageLineSpeech）；沒有就用瀏覽器發音 */
  usageAudio?: Record<string, AudioRef>;
  status: string | null;
  right: number;
  wrong: number;
  /** 上次測驗（YYYY-MM-DD）：同一天再練同一範圍時，今天還沒考的先出 */
  lastTested?: string | null;
};

/** 動詞の形：conj＝寫出某一形，group＝判斷是 G1／G2／G3 */
export type VerbItem = {
  kind: "verb";
  id: string;
  dict: string;
  reading: string;
  meaning: string;
  cls: "五段" | "一段" | "サ変" | "カ変";
  mode: "conj" | "group";
  form: string;
  answer: { word: string; reading: string };
};

export type KanjiItem = {
  kind: "kanji";
  id: string;
  kanji: string;
  on: string;
  kun: string;
  meaning: string;
  /** 例詞：詞｜讀音｜中文；audio＝預先產生的 VOICEVOX 音檔（沒有就用瀏覽器發音） */
  examples: { word: string; reading: string; zh: string; audio?: AudioRef }[];
  hint: string;
  confusable: string;
  chapter: string | null;
  /** 上次複習（YYYY-MM-DD）：同一天再練時，今天還沒練的先出 */
  lastReviewed?: string | null;
  status: string | null;
};

export type ReviewItem = QuizItem | N3WordItem | GrammarItem | VocabItem | VerbItem | KanjiItem;

/** 複習頁的出題來源（對應 /api/review 的 query string） */
export type ReviewSource =
  | { src: "due" }
  | { src: "mistakes" }
  | { src: "bank"; level: string | null; lessons: number[]; qtype: string | null; scope: "weak" | "all"; count: number; biz?: number[] }
  | { src: "vocab"; lang: "ja" | "en"; level: string | null; lessons: number[]; count: number; section?: string; cefr?: string; topic?: string; qmode?: "choice" | "fill" | "listen"; fav?: boolean; group?: string; confuse?: boolean }
  | { src: "verb"; forms: string[]; groups: string[]; judge: boolean; count: number }
  | { src: "kanji"; chapters: string[]; count: number; fav?: boolean }
  /** 收藏的 N3 單字 */
  | { src: "n3fav"; count: number; group?: string };

export type GradeMethod = "自動比對" | "AI" | "自評";

export type AnswerPayload = {
  kind: ReviewItem["kind"];
  id: string;
  correct: boolean;
  /** 題庫題：使用者寫的答案、批改方式與 AI 評語（寫進作答紀錄） */
  answer?: string;
  method?: GradeMethod;
  feedback?: string;
  /** 動詞の形：題目與正確答案由前端產生，直接寫進作答紀錄 */
  prompt?: string;
  reference?: string;
};

export type GradeResult = {
  correct: boolean | null;
  method: GradeMethod;
  feedback: string;
  suggestion: string;
  /** AI 批改失敗的原因（顯示給使用者） */
  error?: string;
};
