// 日記（Life Planner 的 📔 Journal）的純邏輯；讀寫 Notion 在 journalData.ts。
import type { EmoName } from "@/components/Emo";
import { isDay } from "./dates";

/** 自己勾的習慣（Notion 欄位名稱 → 顯示名稱） */
export const HABITS = [
  { key: "☀️ Up by 8:00", label: "8 點前起床", icon: "☀️", short: "早起", emo: "sun" as EmoName },
  { key: "🌙 Bed by 00:00", label: "12 點前睡", icon: "🌙", short: "早睡", emo: "moon" as EmoName },
  { key: "💧 3L", label: "喝水 3L", icon: "💧", short: "喝水", emo: "drop" as EmoName },
  { key: "🏃🏻 30m", label: "運動 30 分", icon: "🏃🏻", short: "運動", emo: "run" as EmoName },
  { key: "📖 30m", label: "閱讀 30 分", icon: "📖", short: "閱讀", emo: "book" as EmoName },
  { key: "✍🏻 Journal", label: "寫日記", icon: "✍🏻", short: "日記", emo: "write" as EmoName },
] as const;
/** App 自動勾的（做完複習、TED 播完），日記卡只顯示 */
export const AUTO_HABITS = [
  { key: "🇯🇵 Class Review", label: "日文複習", icon: "🇯🇵", short: "日文", emo: "notebook" as EmoName },
  { key: "🎧 TED", label: "TED", icon: "🎧", short: "TED", emo: "headphones" as EmoName },
] as const;
export const ALL_HABITS = [...HABITS, ...AUTO_HABITS];

export const MOODS = [
  { value: "😄 Great", emoji: "😄", label: "很好", emo: "grin" as EmoName },
  { value: "🙂 Good", emoji: "🙂", label: "不錯", emo: "smile" as EmoName },
  { value: "😐 Okay", emoji: "😐", label: "普通", emo: "neutral" as EmoName },
  { value: "😕 Low", emoji: "😕", label: "低落", emo: "confused" as EmoName },
  { value: "😣 Bad", emoji: "😣", label: "很糟", emo: "persevere" as EmoName },
] as const;
export const moodOf = (v: string | null) => MOODS.find((m) => m.value === v) ?? null;

export type JournalEntry = {
  id: string | null;
  date: string;
  mood: string | null;
  sleep: number | null;
  highlight: string;
  lesson: string;
  studyHours: number | null;
  /** 步數（健康 App，捷徑寫入） */
  steps: number | null;
  habits: Record<string, boolean>;
  url: string | null;
};

export const emptyEntry = (date: string): JournalEntry => ({
  id: null,
  date,
  mood: null,
  sleep: null,
  highlight: "",
  lesson: "",
  studyHours: null,
  steps: null,
  habits: Object.fromEntries(ALL_HABITS.map((h) => [h.key, false])),
  url: null,
});

export type JournalPatch = {
  mood?: string | null;
  sleep?: number | null;
  highlight?: string;
  lesson?: string;
  habits?: Record<string, boolean>;
};


/** API 收到的修改；不合法回傳錯誤訊息。自動勾的習慣（日文複習、TED）不能從這裡改。 */
export function parseJournalPatch(body: unknown): { date: string; patch: JournalPatch } | string {
  if (!body || typeof body !== "object") return "格式不對";
  const b = body as Record<string, unknown>;
  if (!isDay(b.date)) return "日期不對";
  const patch: JournalPatch = {};
  if ("mood" in b) {
    if (b.mood !== null && !MOODS.some((m) => m.value === b.mood)) return "心情不對";
    patch.mood = b.mood as string | null;
  }
  if ("sleep" in b) {
    if (b.sleep !== null && !(typeof b.sleep === "number" && b.sleep >= 0 && b.sleep <= 24)) return "睡眠時數不對";
    patch.sleep = b.sleep === null ? null : Math.round((b.sleep as number) * 2) / 2;
  }
  for (const k of ["highlight", "lesson"] as const) {
    if (k in b) {
      if (typeof b[k] !== "string") return "文字不對";
      patch[k] = (b[k] as string).slice(0, 1900);
    }
  }
  if ("habits" in b) {
    const h = b.habits as Record<string, unknown> | null;
    if (!h || typeof h !== "object") return "習慣不對";
    const out: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(h)) {
      if (!HABITS.some((x) => x.key === k) || typeof v !== "boolean") return "習慣不對";
      out[k] = v;
    }
    patch.habits = out;
  }
  if (!Object.keys(patch).length) return "沒有要改的";
  return { date: b.date, patch };
}

export type HealthPatch = { date: string; sleep?: number; steps?: number; warning?: string };

/** 沒寫單位的數字：≤ 24 當小時、≤ 1440 當分鐘、再大當秒（捷徑的「持續時間」單位不一定） */
const unitless = (n: number) => (n <= 24 ? n : n <= 24 * 60 ? n / 60 : n / 3600);

/**
 * 捷徑送來的睡眠 → 小時。收：數字、數字字串、「7:20」「7:20:15」、「7 hr 20 min」「7時間20分」「7小時20分鐘」、
 * 好幾筆（陣列或一行一筆，加總；睡眠分好幾段時捷徑會給一串）。看不懂回傳 NaN。
 * 2026-12-10：12/7～12/9 睡眠、步數都沒寫進去，懷疑捷徑送了非數字的時間，以前整筆退回。
 */
export function sleepHours(v: unknown): number | undefined {
  const parts: unknown[] = Array.isArray(v) ? v : typeof v === "string" ? v.split(/\r?\n/) : [v];
  let hours = 0;
  let raw = 0;
  let any = false;
  for (const p of parts) {
    if (p === null || p === undefined || (typeof p === "string" && !p.trim())) continue;
    any = true;
    if (typeof p === "number") {
      raw += p;
      continue;
    }
    if (typeof p !== "string") return NaN;
    const t = p.trim().replace(/[，,]/g, "");
    if (/^\d+(\.\d+)?$/.test(t)) {
      raw += Number(t);
      continue;
    }
    const clock = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(t);
    if (clock) {
      hours += Number(clock[1]) + Number(clock[2]) / 60 + Number(clock[3] ?? 0) / 3600;
      continue;
    }
    let matched = false;
    for (const [, n, u] of t.matchAll(/(\d+(?:\.\d+)?)\s*(小時|時間|hours?|hrs?|h|分鐘|分|minutes?|mins?|m|秒|seconds?|secs?|s)(?![a-z])/gi)) {
      matched = true;
      const x = Number(n);
      const unit = u.toLowerCase();
      hours += /^(小時|時間|h)/.test(unit) ? x : /^(分|m)/.test(unit) ? x / 60 : x / 3600;
    }
    if (!matched) return NaN;
  }
  if (!any) return undefined;
  return hours + (raw ? unitless(raw) : 0);
}

/** 步數：數字、「8,432」、好幾筆（陣列或一行一筆）加總 */
function stepCount(v: unknown): number | undefined {
  const parts: unknown[] = Array.isArray(v) ? v : typeof v === "string" ? v.split(/\r?\n/) : [v];
  let sum = 0;
  let any = false;
  for (const p of parts) {
    if (p === null || p === undefined || (typeof p === "string" && !p.trim())) continue;
    const n = typeof p === "number" ? p : typeof p === "string" ? Number(p.replace(/[,，\s]|步|steps?/gi, "")) : NaN;
    any = true;
    sum += n;
  }
  return any ? sum : undefined;
}

/**
 * iPhone 捷徑（健康 App）送來的資料：{ date?, sleep?, steps? }。
 * sleep 是小時；送分鐘、秒、「7:20」「7 hr 20 min」也會換成小時。數字可以是字串（捷徑常送字串）。
 * 睡眠看不懂時只存步數（以前整筆退回，步數也跟著不見），回傳的 warning 寫原因。
 */
export function parseHealth(body: unknown, today: string): HealthPatch | string {
  if (!body || typeof body !== "object") return "格式不對";
  const b = body as Record<string, unknown>;
  const date = b.date === undefined || b.date === "" ? today : b.date;
  if (!isDay(date)) return "日期不對（要 YYYY-MM-DD）";
  const out: HealthPatch = { date };
  const sleep = sleepHours(b.sleep);
  let sleepBad = false;
  if (sleep !== undefined) {
    if (!Number.isFinite(sleep) || sleep < 0 || sleep > 24) sleepBad = true;
    else if (sleep > 0) out.sleep = Math.round(sleep * 10) / 10;
  }
  const steps = stepCount(b.steps);
  if (steps !== undefined) {
    if (!Number.isFinite(steps) || steps < 0 || steps > 200000) return "步數不對";
    out.steps = Math.round(steps);
  }
  if (sleepBad) {
    if (out.steps === undefined) return `睡眠看不懂：${JSON.stringify(b.sleep).slice(0, 80)}`;
    out.warning = `睡眠看不懂，只存了步數：${JSON.stringify(b.sleep).slice(0, 80)}`;
  }
  if (out.sleep === undefined && out.steps === undefined) return "沒有睡眠或步數";
  return out;
}

/**
 * 早上跑的捷徑（2026-12-10 起改成起床後跑：晚上 23:30 手機鎖著讀不到健康資料）：
 * 沒帶日期、中午 12 點前送來的，睡眠＝昨晚的覺，寫今天；步數＝捷徑抓的昨天整天，寫昨天。
 * 帶了 date 的照 date，不拆。
 */
export function splitMorningHealth(h: HealthPatch, hadDate: boolean, hour: number, yesterday: string): HealthPatch[] {
  if (hadDate || hour >= 12 || h.steps === undefined) return [h];
  const { steps, ...rest } = h;
  const out: HealthPatch[] = [{ date: yesterday, steps }];
  if (rest.sleep !== undefined) out.unshift(rest);
  return out;
}

/** 寫了 Highlight 或 Lesson 就自動勾「寫日記」 */
export function withAutoJournal(patch: JournalPatch, entry: JournalEntry): JournalPatch {
  const wrote = (patch.highlight ?? entry.highlight).trim() || (patch.lesson ?? entry.lesson).trim();
  if (wrote && !entry.habits["✍🏻 Journal"] && patch.habits?.["✍🏻 Journal"] === undefined) return { ...patch, habits: { ...patch.habits, "✍🏻 Journal": true } };
  return patch;
}

export const habitCount = (e: JournalEntry) => ALL_HABITS.filter((h) => e.habits[h.key]).length;

/** 某個習慣到 day 為止連續幾天（今天還沒勾不算斷，從昨天往回數） */
export function habitStreak(entries: Record<string, JournalEntry>, key: string, day: string): number {
  const prev = (d: string) => {
    const x = new Date(`${d}T00:00:00Z`);
    x.setUTCDate(x.getUTCDate() - 1);
    return x.toISOString().slice(0, 10);
  };
  let d = entries[day]?.habits[key] ? day : prev(day);
  let n = 0;
  while (entries[d]?.habits[key]) {
    n++;
    d = prev(d);
  }
  return n;
}

/** 這個月每個習慣勾了幾天 */
export function habitTotals(entries: JournalEntry[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const h of ALL_HABITS) out[h.key] = entries.filter((e) => e.habits[h.key]).length;
  return out;
}

/** 月曆格子的心情底色（依好→壞） */
export const MOOD_SHADE: Record<string, string> = {
  "😄 Great": "bg-ok text-card",
  "🙂 Good": "bg-ok-soft text-ok",
  "😐 Okay": "bg-card-2 text-ink",
  "😕 Low": "bg-due-soft text-due",
  "😣 Bad": "bg-bad-soft text-bad",
};
