import "server-only";
import { DS } from "./config";
import { ALL_HABITS, emptyEntry, withAutoJournal, type HealthPatch, type JournalEntry, type JournalPatch } from "./journal";
import { checkbox, date, getPage, hasNotion, notion, numOrNull, queryAll, select, text, updatePage, w, type Page } from "./notion";

const useMock = () => !hasNotion() && process.env.MOCK === "1";

function toEntry(p: Page): JournalEntry {
  return {
    id: p.id,
    date: date(p, "Date") ?? p.created_time.slice(0, 10),
    mood: select(p, "Mood"),
    sleep: numOrNull(p, "Sleep hours"),
    highlight: text(p, "Highlight"),
    lesson: text(p, "Lesson"),
    studyHours: numOrNull(p, "Study hours"),
    steps: numOrNull(p, "Steps"),
    habits: Object.fromEntries(ALL_HABITS.map((h) => [h.key, checkbox(p, h.key)])),
    url: p.url,
  };
}

// 假資料：這個月有幾天寫過
const mockEntries = new Map<string, JournalEntry>();
function mockSeed(day: string) {
  if (mockEntries.size) return;
  const moods = ["🙂 Good", "😄 Great", "😐 Okay", "😕 Low", "🙂 Good", "😄 Great"];
  for (let i = 1; i <= 6; i++) {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const e = emptyEntry(iso);
    mockEntries.set(iso, {
      ...e,
      id: `00000000-0000-4000-8000-0000000004${String(i).padStart(2, "0")}`,
      mood: moods[i - 1],
      sleep: 6 + (i % 3),
      highlight: i === 1 ? "期末考的聽解比想像中簡單" : "",
      habits: { ...e.habits, "💧 3L": i % 2 === 0, "📖 30m": i < 4, "🇯🇵 Class Review": i !== 3, "☀️ Up by 8:00": i % 3 !== 0 },
      url: "#",
    });
  }
}

async function findPage(day: string): Promise<Page | null> {
  const found = await queryAll(DS.journal, { property: "Date", date: { equals: day } }, [{ timestamp: "created_time", direction: "ascending" }] as never, 3);
  return found[0] ?? null;
}

// 同一實例內「查再建」去重：同一天同時來好幾個寫入，只建一頁
const inflight = new Map<string, Promise<Page>>();

/** 取得那天的日記頁（最早建的）；沒有就建一筆（標題 2026/11/29、Source＝Manual 跟 Notion 範本一樣） */
export async function getOrCreateJournalPage(day: string): Promise<Page> {
  const running = inflight.get(day);
  if (running) return running;
  const p = (async () => {
    const found = await findPage(day);
    if (found) return found;
    const created = await notion().pages.create({
      parent: { type: "data_source_id", data_source_id: DS.journal },
      properties: { Title: w.title(day.replaceAll("-", "/")), Date: w.date(day), Source: w.select("Manual") } as never,
    });
    return getPage(created.id);
  })().finally(() => inflight.delete(day));
  inflight.set(day, p);
  return p;
}

export async function getJournal(day: string): Promise<JournalEntry> {
  if (useMock()) {
    mockSeed(day);
    return mockEntries.get(day) ?? emptyEntry(day);
  }
  const p = await findPage(day);
  return p ? toEntry(p) : emptyEntry(day);
}

/** from ≤ 日期 ≤ to 的日記，key＝日期（同一天有好幾筆用最早建的） */
export async function getJournalRange(from: string, to: string): Promise<Record<string, JournalEntry>> {
  if (useMock()) {
    mockSeed(to);
    return Object.fromEntries([...mockEntries].filter(([d]) => d >= from && d <= to));
  }
  const pages = await queryAll(
    DS.journal,
    { and: [{ property: "Date", date: { on_or_after: from } }, { property: "Date", date: { on_or_before: to } }] },
    [{ timestamp: "created_time", direction: "ascending" }] as never,
    200,
  );
  const out: Record<string, JournalEntry> = {};
  for (const p of pages) {
    const e = toEntry(p);
    out[e.date] ??= e;
  }
  return out;
}

function patchProps(patch: JournalPatch): Record<string, unknown> {
  const props: Record<string, unknown> = {};
  if (patch.mood !== undefined) props.Mood = patch.mood ? w.select(patch.mood) : { select: null };
  if (patch.sleep !== undefined) props["Sleep hours"] = { number: patch.sleep };
  if (patch.highlight !== undefined) props.Highlight = w.text(patch.highlight);
  if (patch.lesson !== undefined) props.Lesson = w.text(patch.lesson);
  for (const [k, v] of Object.entries(patch.habits ?? {})) props[k] = w.checkbox(v);
  return props;
}

/** 改那一天的日記；還沒有就建一筆 */
export async function saveJournal(day: string, patch: JournalPatch): Promise<JournalEntry> {
  if (useMock()) {
    const e = await getJournal(day);
    const p = withAutoJournal(patch, e);
    const next: JournalEntry = { ...e, ...p, id: e.id ?? crypto.randomUUID(), habits: { ...e.habits, ...p.habits }, highlight: p.highlight ?? e.highlight, lesson: p.lesson ?? e.lesson };
    mockEntries.set(day, next);
    return next;
  }
  const page = await getOrCreateJournalPage(day);
  const props = patchProps(withAutoJournal(patch, toEntry(page)));
  await updatePage(page.id, props);
  return toEntry(await getPage(page.id));
}

/** App 自動勾的習慣（TED 播完 → 🎧 TED） */
export async function tickJournal(day: string, key: "🎧 TED" | "🇯🇵 Class Review"): Promise<void> {
  if (useMock()) return;
  const page = await getOrCreateJournalPage(day);
  if (checkbox(page, key)) return;
  await updatePage(page.id, { [key]: w.checkbox(true) });
}

/** 複習結束：勾 🇯🇵 Class Review，並把時數加進 Study hours（同一天的更新排隊，避免連點漏加） */
let studyChain: Promise<unknown> = Promise.resolve();
export function addStudyHours(day: string, minutes: number): Promise<void> {
  const run = studyChain.then(async () => {
    const page = await getOrCreateJournalPage(day);
    const hours = Math.round(((numOrNull(page, "Study hours") ?? 0) + minutes / 60) * 10) / 10;
    await updatePage(page.id, { "🇯🇵 Class Review": w.checkbox(true), "Study hours": w.number(hours) });
  });
  studyChain = run.catch(() => {});
  return run;
}

/** 健康 App（iPhone 捷徑）：睡眠、步數寫進那天的日記，沒有就建一筆 */
export async function saveHealth(h: HealthPatch): Promise<JournalEntry> {
  const props: Record<string, unknown> = {};
  if (h.sleep !== undefined) props["Sleep hours"] = { number: h.sleep };
  if (h.steps !== undefined) props.Steps = { number: h.steps };
  if (useMock()) {
    const e = await getJournal(h.date);
    const next = { ...e, id: e.id ?? crypto.randomUUID(), sleep: h.sleep ?? e.sleep, steps: h.steps ?? e.steps };
    mockEntries.set(h.date, next);
    return next;
  }
  const page = await getOrCreateJournalPage(h.date);
  await updatePage(page.id, props);
  return toEntry(await getPage(page.id));
}
