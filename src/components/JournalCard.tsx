"use client";
import { useRef, useState } from "react";
import { AUTO_HABITS, HABITS, MOODS, type JournalEntry, type JournalPatch } from "@/lib/journal";

/** 今日頁的日記：心情、睡眠、習慣一點就存；Highlight／Lesson 點開才出現，離開欄位或停手 1 秒就存 */
export function JournalCard({ initial, past }: { initial: JournalEntry; past: boolean }) {
  const [entry, setEntry] = useState(initial);
  const [open, setOpen] = useState(!!(initial.highlight || initial.lesson));
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  // 一次只送一個請求（第一次會建新的日記頁，同時送兩個會建出兩筆）
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const send = (patch: JournalPatch) => {
    setState("saving");
    queue.current = queue.current.then(async () => {
      try {
        const r = await fetch("/api/journal", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ date: entry.date, ...patch }),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error ?? `HTTP ${r.status}`);
        // 只拿伺服器的 id、網址、自動打勾的結果，畫面上打的字不要被舊的蓋掉
        setEntry((e) => ({ ...e, id: data.entry.id, url: data.entry.url, habits: { ...e.habits, "✍🏻 Journal": data.entry.habits["✍🏻 Journal"] } }));
        setState("saved");
        setError(null);
      } catch (e) {
        setState("error");
        setError(e instanceof Error ? e.message : String(e));
      }
    });
  };

  const change = (patch: JournalPatch) => {
    setEntry((e) => ({ ...e, ...patch, habits: { ...e.habits, ...patch.habits } }));
    send(patch);
  };
  const typeText = (k: "highlight" | "lesson", v: string) => {
    setEntry((e) => ({ ...e, [k]: v }));
    clearTimeout(timers.current[k]);
    timers.current[k] = setTimeout(() => send({ [k]: v }), 1000);
  };
  const flush = (k: "highlight" | "lesson") => {
    if (!timers.current[k]) return;
    clearTimeout(timers.current[k]);
    delete timers.current[k];
    send({ [k]: entry[k] });
  };

  const sleep = entry.sleep;
  const setSleep = (v: number | null) => change({ sleep: v === null ? null : Math.min(Math.max(v, 0), 24) });

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-[15px] font-bold">{past ? "這天的日記" : "今天的日記"}</span>
        <span className="text-xs text-muted" aria-live="polite">
          {state === "saving" ? "儲存中…" : state === "saved" ? "已存到 Notion" : ""}
        </span>
        {entry.url && (
          <a href={entry.url} target="_blank" rel="noreferrer" className="ml-auto text-xs font-medium text-accent">
            Notion ↗
          </a>
        )}
      </div>

      <div role="radiogroup" aria-label="心情" className="grid grid-cols-5 gap-1.5">
        {MOODS.map((m) => {
          const on = entry.mood === m.value;
          return (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => change({ mood: on ? null : m.value })}
              className={`flex h-14 flex-col items-center justify-center rounded-xl border text-[11px] font-semibold ${on ? "border-accent bg-accent-soft text-accent" : "border-line text-muted"}`}
            >
              <span className={`text-[22px] leading-none ${on ? "" : "opacity-70 grayscale-[40%]"}`} aria-hidden>
                {m.emoji}
              </span>
              {m.label}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold">睡眠</span>
        <div className="ml-auto flex items-center rounded-xl border border-line">
          <button type="button" aria-label="少半小時" onClick={() => setSleep((sleep ?? 7.5) - 0.5)} className="grid size-11 place-items-center text-lg text-ink-2">
            −
          </button>
          <span className="w-16 text-center text-[15px] font-bold tabular-nums">{sleep === null ? "—" : `${sleep} 小時`}</span>
          <button type="button" aria-label="多半小時" onClick={() => setSleep(sleep === null ? 7 : sleep + 0.5)} className="grid size-11 place-items-center text-lg text-ink-2">
            ＋
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {HABITS.map((h) => {
          const on = !!entry.habits[h.key];
          return (
            <button
              key={h.key}
              type="button"
              aria-pressed={on}
              onClick={() => change({ habits: { [h.key]: !on } })}
              className={`flex h-11 items-center justify-center gap-1 rounded-xl border px-1 text-[13px] font-semibold ${on ? "border-ok bg-ok-soft text-ok" : "border-line text-ink-2"}`}
            >
              <span aria-hidden>{h.icon}</span>
              {h.label}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted">
        自動：
        {AUTO_HABITS.map((h) => `${h.label} ${entry.habits[h.key] ? "✓" : "—"}`).join("・")}
        {entry.studyHours ? `・讀書 ${entry.studyHours} 小時` : ""}
      </p>

      {open ? (
        <div className="space-y-2">
          {(
            [
              ["highlight", "今天最棒的事"],
              ["lesson", "今天卡到的事"],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="block">
              <span className="label">{label}</span>
              <textarea
                value={entry[k]}
                onChange={(e) => typeText(k, e.target.value)}
                onBlur={() => flush(k)}
                rows={2}
                className="mt-1 w-full resize-none rounded-xl border border-line bg-bg px-3 py-2 text-base outline-none focus:border-accent"
              />
            </label>
          ))}
        </div>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="h-11 w-full rounded-xl border border-dashed border-line text-sm font-semibold text-ink-2">
          寫一句（最棒的事／卡到的事）
        </button>
      )}

      {state === "error" && <p className="text-sm font-semibold text-bad">沒有存到：{error}</p>}
    </div>
  );
}
