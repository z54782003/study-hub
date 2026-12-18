// 複習頁出題來源 ⇄ URL query string（伺服器和瀏覽器共用）
import { KANJI_CHAPTERS } from "./config";
import { FORMS, FORM_LABEL } from "./conjugate";
import type { ReviewSource } from "./types";

export const GROUPS = ["G1", "G2", "G3"] as const;

export const LEVELS = ["初級", "初中級"] as const;
/** 英文單字卡：CEFR 等級，等級內依「主題」分組（沒填主題的放「其他」） */
export const CEFRS = ["B1", "B2"] as const;
export const EN_TOPICS = ["日常", "旅行", "商業", "科技", "面試", "TOEIC", "IELTS", "財會"] as const;
export const EN_OTHER = "其他";
/** ビジネス日本語講義有題目的課（題庫「備註」寫「ビジネス N課」）；有新課的題就加進來 */
export const BIZ_LESSONS = [2, 7, 9] as const;
export const QTYPES = ["A 單字選擇", "B 文法填空", "C 翻譯", "D 聽寫"] as const;
/** できる日本語：初級 15 課、初中級 15 課 */
export const LESSON_COUNT = 15;

const clampCount = (n: number) => (Number.isFinite(n) && n > 0 ? Math.min(Math.round(n), 50) : 20);

/** 「1,2,3」「1-3」都可以 */
export function parseLessons(s: string | null): number[] {
  if (!s) return [];
  const out = new Set<number>();
  for (const part of s.split(",")) {
    const m = part.trim().match(/^(\d+)(?:-(\d+))?$/);
    if (!m) continue;
    const lo = Number(m[1]);
    const hi = m[2] ? Number(m[2]) : lo;
    for (let i = Math.min(lo, hi); i <= Math.max(lo, hi); i++) if (i >= 1 && i <= LESSON_COUNT) out.add(i);
  }
  return [...out].sort((a, b) => a - b);
}

export function parseSource(q: URLSearchParams): ReviewSource {
  const src = q.get("src") ?? q.get("mode");
  const level = LEVELS.find((l) => l === q.get("level")) ?? null;
  const lessons = parseLessons(q.get("lessons"));
  const count = clampCount(Number(q.get("count") ?? 20));
  if (src === "mistakes") return { src: "mistakes" };
  if (src === "bank") {
    const qtype = QTYPES.find((t) => t === q.get("qtype")) ?? null;
    // biz＝ビジネス日本語的題（題庫「備註」含「ビジネス」，有課號就再限「N課」）；不走課堂筆記的課次
    const biz = q.has("biz") ? bizLessons(q.get("biz")) : undefined;
    return { src: "bank", level, lessons, qtype, scope: q.get("scope") === "all" ? "all" : "weak", count, ...(biz ? { biz } : {}) };
  }
  if (src === "vocab") {
    // 一回合只考一種：選擇（預設，不用 AI）或填空（AI 批改）
    // listen＝聽寫（只有日文，用單字庫的發音檔）
    const raw = q.get("qmode");
    const qmode = raw === "fill" ? ("fill" as const) : raw === "listen" && q.get("lang") !== "en" ? ("listen" as const) : ("choice" as const);
    // section＝課本索引的小節（「1-1 アルバイトを探す」）；只在單一課時有意義
    const section = lessons.length === 1 ? q.get("section")?.slice(0, 60) || undefined : undefined;
    // fav＝只出收藏（⭐）的字
    // g＝收藏頁的篩選（日文＝課次、英文＝CEFR）
    if (q.get("fav") === "1") {
      const group = q.get("g")?.slice(0, 40);
      return { src: "vocab", lang: q.get("lang") === "en" ? "en" : "ja", level: null, lessons: [], count, fav: true, qmode: qmode === "listen" ? "choice" : qmode, ...(group ? { group } : {}) };
    }
    // confuse＝常搞混的單字（作答紀錄裡選錯、寫錯的日文單字）
    if (q.get("confuse") === "1") return { src: "vocab", lang: "ja", level: null, lessons: [], count, confuse: true, qmode: qmode === "listen" ? "choice" : qmode };
    if (q.get("lang") === "en") {
      const cefr = CEFRS.find((c) => c === q.get("cefr"));
      const topic = [...EN_TOPICS, EN_OTHER].find((t) => t === q.get("topic"));
      return { src: "vocab", lang: "en", level: null, lessons: [], count, ...(cefr ? { cefr } : {}), ...(cefr && topic ? { topic } : {}), qmode };
    }
    return { src: "vocab", lang: "ja", level, lessons, count, ...(section ? { section } : {}), qmode };
  }
  if (src === "verb") {
    const list = (k: string) => (q.get(k) ?? "").split(",").filter(Boolean);
    const forms = list("forms").filter((f) => (FORMS as readonly string[]).includes(f));
    const groups = list("groups").filter((g) => (GROUPS as readonly string[]).includes(g));
    return { src: "verb", forms: forms.length ? forms : ["意向"], groups, judge: q.get("judge") === "1", count };
  }
  if (src === "kanji") {
    const chapters = (q.get("chapters") ?? "").split(",").filter((c) => KANJI_CHAPTERS.includes(c));
    return { src: "kanji", chapters, count, ...(q.get("fav") === "1" ? { fav: true } : {}) };
  }
  if (src === "n3fav") {
    const group = q.get("g")?.slice(0, 40);
    return { src: "n3fav", count, ...(group ? { group } : {}) };
  }
  return { src: "due" };
}

export function sourceQuery(s: ReviewSource): string {
  const q = new URLSearchParams({ src: s.src });
  if (s.src === "bank" || s.src === "vocab") {
    if (s.level) q.set("level", s.level);
    if (s.lessons.length) q.set("lessons", s.lessons.join(","));
    q.set("count", String(s.count));
  }
  if (s.src === "bank") {
    if (s.qtype) q.set("qtype", s.qtype);
    q.set("scope", s.scope);
    if (s.biz) q.set("biz", s.biz.join(","));
  }
  if (s.src === "vocab") {
    q.set("lang", s.lang);
    if (s.section) q.set("section", s.section);
    if (s.cefr) q.set("cefr", s.cefr);
    if (s.topic) q.set("topic", s.topic);
    if (s.qmode) q.set("qmode", s.qmode);
    if (s.fav) q.set("fav", "1");
    if (s.confuse) q.set("confuse", "1");
    if (s.group) q.set("g", s.group);
  }
  if (s.src === "verb") {
    q.set("forms", s.forms.join(","));
    if (s.groups.length) q.set("groups", s.groups.join(","));
    if (s.judge) q.set("judge", "1");
    q.set("count", String(s.count));
  }
  if (s.src === "kanji") {
    if (s.chapters.length) q.set("chapters", s.chapters.join(","));
    q.set("count", String(s.count));
    if (s.fav) q.set("fav", "1");
  }
  if (s.src === "n3fav") {
    q.set("count", String(s.count));
    if (s.group) q.set("g", s.group);
  }
  return q.toString();
}

export function sourceLabel(s: ReviewSource): string {
  if (s.src === "due") return "今日到期";
  if (s.src === "mistakes") return "錯題重測";
  if (s.src === "n3fav") return `收藏・N3 單字${s.group ? `・${s.group}` : ""}`;
  if (s.src === "kanji" && s.fav) return `收藏・漢字${s.chapters.length ? `・${s.chapters.join("、")}` : ""}`;
  if (s.src === "vocab" && s.fav) return `收藏・${s.lang === "en" ? "英文" : "日文"}單字${s.group ? `・${s.group}` : ""}${s.qmode === "fill" ? "（填空）" : "（選擇）"}`;
  if (s.src === "vocab" && s.confuse) return `常搞混的單字${s.qmode === "fill" ? "（填空）" : "（選擇）"}`;
  if (s.src === "kanji") return `漢字・${s.chapters.length ? s.chapters.join("、") : "全部"}`;
  if (s.src === "verb") return `動詞の形・${s.forms.map((f) => FORM_LABEL[f as keyof typeof FORM_LABEL] ?? f).join("・")}`;
  const lessons = s.lessons.length ? `L${s.lessons.join("・")}` : "全部課";
  const qm = s.src === "vocab" ? (s.qmode === "fill" ? "（填空）" : s.qmode === "listen" ? "（聽寫）" : "（選擇）") : "";
  if (s.src === "vocab") return (s.lang === "en" ? ["英文單字", s.cefr, s.topic].filter(Boolean).join("・") : `單字測驗・${s.level ?? ""} ${lessons}${s.section ? `・${s.section}` : ""}`) + qm;
  if (s.biz) return `ビジネス${s.biz.length ? ` ${s.biz.join("・")}課` : ""}${s.qtype ? `・${s.qtype}` : ""}`;
  return `題庫・${s.level ?? "全部"} ${lessons}${s.qtype ? `・${s.qtype}` : ""}`;
}

/** 考試範圍「1〜3課 語彙・文法」「4〜6課」「ビジネス 2・7課」→ 課號；看不出來回傳空陣列 */
export function examLessons(scope: string): number[] {
  if (/ビジネス/.test(scope.split("／")[0])) return [];
  const m = scope.match(/(\d+)\s*[〜~～-]\s*(\d+)\s*課/);
  if (m) return parseLessons(`${m[1]}-${m[2]}`);
  const single = scope.match(/^(\d+(?:・\d+)*)課/);
  return single ? parseLessons(single[1].split("・").join(",")) : [];
}

/** ビジネス的課號「2,7,9」（ビジネス講義不只 15 課，不用 parseLessons 的上限） */
export function bizLessons(s: string | null): number[] {
  return [...new Set((s ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0 && n < 100))].sort((a, b) => a - b);
}

/** 考試範圍「ビジネス 2・7課」「ビジネス 9課」→ [2,7]／[9]；只有「ビジネス日本語（…）」沒寫課就回傳空陣列＝全部ビジネス題 */
export function examBizLessons(scope: string): number[] | null {
  if (!/ビジネス/.test(scope)) return null;
  const m = scope.match(/(\d+(?:・\d+)*)\s*課/);
  return m ? bizLessons(m[1].split("・").join(",")) : [];
}

/** 題庫「備註」裡寫的ビジネス課號：「ビジネス 2課」「ビジネス 2・7課」→ [2]／[2,7]（12課 不會被當成 2課） */
export function noteBizLessons(note: string): number[] {
  const out = new Set<number>();
  for (const m of note.matchAll(/ビジネス[^0-9０-９課]*([\d・]+)\s*課/g)) for (const n of m[1].split("・")) if (n) out.add(Number(n));
  return [...out].sort((a, b) => a - b);
}

/** 「HSJⅡ 1・2章」「HSJⅠ 8・9章」→ 漢字庫的章名 */
export function examChapters(scope: string): string[] {
  const m = scope.match(/HSJ\s*([ⅠⅡ])\s*([\d・、,]+)章/);
  if (!m) return [];
  return m[2]
    .split(/[・、,]/)
    .filter(Boolean)
    .map((n) => `HSJ${m[1]} ${Number(n)}章`)
    .filter((c) => KANJI_CHAPTERS.includes(c));
}
