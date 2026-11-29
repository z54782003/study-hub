// 日記（Life Planner 的 📔 Journal）的純邏輯；讀寫 Notion 在 journalData.ts。

/** 自己勾的習慣（Notion 欄位名稱 → 顯示名稱） */
export const HABITS = [
  { key: "☀️ Up by 8:00", label: "8 點前起床", icon: "☀️" },
  { key: "🌙 Bed by 00:00", label: "12 點前睡", icon: "🌙" },
  { key: "💧 3L", label: "喝水 3L", icon: "💧" },
  { key: "🏃🏻 30m", label: "運動 30 分", icon: "🏃🏻" },
  { key: "📖 30m", label: "閱讀 30 分", icon: "📖" },
  { key: "✍🏻 Journal", label: "寫日記", icon: "✍🏻" },
] as const;
/** App 自動勾的（做完複習、TED 播完），日記卡只顯示 */
export const AUTO_HABITS = [
  { key: "🇯🇵 Class Review", label: "日文複習", icon: "🇯🇵" },
  { key: "🎧 TED", label: "TED", icon: "🎧" },
] as const;
export const ALL_HABITS = [...HABITS, ...AUTO_HABITS];

export const MOODS = [
  { value: "😄 Great", emoji: "😄", label: "很好" },
  { value: "🙂 Good", emoji: "🙂", label: "不錯" },
  { value: "😐 Okay", emoji: "😐", label: "普通" },
  { value: "😕 Low", emoji: "😕", label: "低落" },
  { value: "😣 Bad", emoji: "😣", label: "很糟" },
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

const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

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
