import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Emo } from "@/components/Emo";
import { addDays, formatJP } from "@/lib/dates";
import { monthGrid, shiftMonth } from "@/lib/history";
import { ALL_HABITS, MOOD_SHADE, habitCount, habitStreak, habitTotals, moodOf } from "@/lib/journal";
import { getJournalRange } from "@/lib/journalData";
import { monthRange } from "@/lib/financeData";

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

export async function JournalTab({ month, thisMonth, selected, now }: { month: string; thisMonth: string; selected: string; now: string }) {
  const { from, to } = monthRange(month);
  let entries: Awaited<ReturnType<typeof getJournalRange>>;
  try {
    // 連續天數要往前看：多讀到這個月 1 號前 60 天
    entries = await getJournalRange(addDays(from, -60), to < now ? to : now);
  } catch (e) {
    return (
      <p className="card p-4 text-[13px] leading-relaxed text-ink-2">
        讀不到 Life Planner 的 Journal。請在 Notion 的 Journal 資料庫加上這個 integration 的連線。
        <span className="mt-1 block text-xs text-muted">{e instanceof Error ? e.message : String(e)}</span>
      </p>
    );
  }
  const inMonth = Object.values(entries).filter((e) => e.date >= from && e.date <= to);
  const counts = Object.fromEntries(inMonth.map((e) => [e.date, habitCount(e)]));
  const grid = monthGrid(month, now, counts);
  const totals = habitTotals(inMonth);
  const endDay = month === thisMonth ? now : to;
  const sel = entries[selected];
  const mood = moodOf(sel?.mood ?? null);
  const url = (p: { m?: string; d?: string }) => `/history?tab=journal&m=${p.m ?? month}&d=${p.d ?? selected}`;
  const [y, mo] = month.split("-").map(Number);
  const prev = url({ m: shiftMonth(month, -1), d: `${shiftMonth(month, -1)}-01` });
  const next = month < thisMonth ? url({ m: shiftMonth(month, 1), d: `${shiftMonth(month, 1)}-01` }) : null;
  const written = inMonth.filter((e) => e.mood || e.highlight || e.lesson).length;

  return (
    <div className="space-y-4">
      <section className="card p-4">
        <div className="mb-3 flex items-center">
          <Link href={prev} scroll={false} data-keep-scroll aria-label="上個月" className="grid size-11 place-items-center text-accent">
            <Icon name="back" stroke={2.2} />
          </Link>
          <h2 className="flex-1 text-center text-[17px] font-bold tabular-nums">
            {y} 年 {mo} 月<span className="ml-2 text-xs font-medium text-muted">寫了 {written} 天</span>
          </h2>
          {next ? (
            <Link href={next} scroll={false} data-keep-scroll aria-label="下個月" className="grid size-11 place-items-center text-accent">
              <Icon name="chevron" stroke={2.2} />
            </Link>
          ) : (
            <span className="size-11" />
          )}
        </div>
        <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-muted">
          {WEEKDAYS.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <div className="mt-1.5 grid grid-cols-7 gap-1.5">
          {grid.flat().map((c, i) => {
            if (!c) return <span key={i} />;
            const e = entries[c.day];
            const m = moodOf(e?.mood ?? null);
            if (c.future)
              return (
                <span key={c.day} className="grid aspect-square place-items-center rounded-lg text-[13px] text-muted/60 tabular-nums">
                  {Number(c.day.slice(8))}
                </span>
              );
            return (
              <Link
                key={c.day}
                href={url({ d: c.day })}
                scroll={false} data-keep-scroll
                aria-label={`${c.day}${m ? ` 心情${m.label}` : ""} 習慣 ${c.count} 個`}
                aria-current={c.day === selected ? "date" : undefined}
                className={`relative grid aspect-square place-items-center rounded-lg text-[13px] font-semibold tabular-nums ${e?.mood ? MOOD_SHADE[e.mood] : "bg-card-2 text-ink"} ${
                  c.day === selected ? "ring-2 ring-ink ring-offset-1 ring-offset-card" : ""
                } ${c.day === now ? "underline underline-offset-2" : ""}`}
              >
                {m ? <Emo name={m.emo} size={22} /> : Number(c.day.slice(8))}
                {c.count > 0 && <span aria-hidden className="absolute right-1 bottom-0.5 text-[9px] font-bold opacity-70">{c.count}</span>}
              </Link>
            );
          })}
        </div>
        <p className="mt-2 text-right text-[11px] text-muted">格子顏色＝心情、右下數字＝勾了幾個習慣</p>
      </section>

      <section aria-label="習慣" className="card p-4">
        <h2 className="text-[15px] font-bold">習慣</h2>
        <ul className="mt-2 divide-y divide-line text-sm">
          {ALL_HABITS.map((h) => {
            const s = habitStreak(entries, h.key, endDay);
            return (
              <li key={h.key} className="flex items-center gap-2 py-2">
                <Emo name={h.emo} size={22} className="text-muted" />
                <span className="min-w-0 flex-1 font-semibold">{h.label}</span>
                <span className="text-xs text-muted tabular-nums">這個月 {totals[h.key]} 天</span>
                <span className={`w-16 text-right text-xs font-bold tabular-nums ${s >= 3 ? "text-ok" : "text-muted"}`}>{s ? `連續 ${s} 天` : "—"}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-label={formatJP(selected)}>
        <h2 className="mb-2 font-semibold">{formatJP(selected)}</h2>
        {sel ? (
          <div className="card space-y-2 p-4 text-sm">
            <p>
              {mood ? (
                <>
                  <Emo name={mood.emo} size={20} className="mr-1" />
                  {mood.label}
                </>
              ) : (
                "沒填心情"
              )}
              {sel.sleep != null && <span className="ml-3 text-ink-2">睡 {sel.sleep} 小時</span>}
              {sel.steps != null && <span className="ml-3 text-ink-2">{sel.steps.toLocaleString("en-US")} 步</span>}
              {sel.studyHours ? <span className="ml-3 text-ink-2">讀書 {sel.studyHours} 小時</span> : null}
            </p>
            <p className="flex flex-wrap gap-1.5">
              {ALL_HABITS.filter((h) => sel.habits[h.key]).map((h) => (
                <span key={h.key} className="tag inline-flex items-center gap-1 bg-ok-soft text-ok">
                  <Emo name={h.emo} size={16} /> {h.label}
                </span>
              ))}
            </p>
            {sel.highlight && (
              <p>
                <span className="label mr-2">日記</span>
                {sel.highlight}
              </p>
            )}
            {sel.lesson && (
              <p>
                <span className="label mr-2">卡到的事</span>
                {sel.lesson}
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted">這天沒有日記。</p>
        )}
        <Link href={selected === now ? "/" : `/?d=${selected}`} className="card mt-3 flex min-h-12 items-center gap-2.5 px-4 text-sm font-semibold">
          <Icon name="pencil" className="shrink-0 text-muted" />
          {sel ? "修改這天的日記" : "補寫這天的日記"}
          <Icon name="chevron" size={16} stroke={2.2} className="ml-auto text-muted" />
        </Link>
      </section>
      <p className="text-center text-[11px] text-muted">
        心情、習慣圖示：<a href="https://openmoji.org" target="_blank" rel="noreferrer" className="underline">OpenMoji</a>（CC BY-SA 4.0）
      </p>
    </div>
  );
}
