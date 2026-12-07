"use client";
import { useRef, useState } from "react";
import { HABITS, MOODS, type JournalEntry, type JournalPatch } from "@/lib/journal";
import { Emo } from "./Emo";

/** 今日頁的日記：心情、睡眠、習慣一點就存；日記只有一格（Notion 的 Highlight），寫完按「送出」才存 */
export function JournalCard({ initial, past }: { initial: JournalEntry; past: boolean }) {
  const [entry, setEntry] = useState(initial);
  /** 已經存到 Notion 的日記文字（跟格子裡的不一樣＝還沒送出） */
  const [savedText, setSavedText] = useState(initial.highlight);
  const [textState, setTextState] = useState<"idle" | "saving" | "error">("idle");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  // 一次只送一個請求（第一次會建新的日記頁，同時送兩個會建出兩筆）
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  /** 還在排隊／送出的請求數（全部送完才顯示「已存」） */
  const inflight = useRef(0);

  const send = (patch: JournalPatch, onDone?: (ok: boolean) => void) => {
    setState("saving");
    inflight.current++;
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
        inflight.current--;
        if (inflight.current === 0) setState("saved");
        setError(null);
        onDone?.(true);
      } catch (e) {
        inflight.current--;
        setState("error");
        setError(e instanceof Error ? e.message : String(e));
        onDone?.(false);
      }
    });
  };

  const change = (patch: JournalPatch) => {
    const prev = entry as unknown as Record<string, unknown>;
    setEntry((e) => ({ ...e, ...patch, habits: { ...e.habits, ...patch.habits } }));
    // 存失敗就把這次改的欄位還原，畫面不會看起來已經做到了
    send(patch, (ok) => {
      if (ok) return;
      setEntry((e) => {
        const back: Record<string, unknown> = { ...e };
        for (const k of Object.keys(patch)) if (k !== "habits") back[k] = prev[k];
        const habits = { ...e.habits };
        for (const k of Object.keys(patch.habits ?? {})) habits[k] = entry.habits[k];
        return { ...(back as unknown as JournalEntry), habits };
      });
    });
  };
  const dirty = entry.highlight !== savedText;
  const submit = () => {
    if (!dirty || textState === "saving") return;
    const text = entry.highlight;
    setTextState("saving");
    send({ highlight: text }, (ok) => {
      setTextState(ok ? "idle" : "error");
      if (ok) setSavedText(text);
    });
  };

  const sleep = entry.sleep;
  const setSleep = (v: number | null) => change({ sleep: v === null ? null : Math.min(Math.max(v, 0), 24) });

  // 一行式輸入框：打字時自動長高（最多 6 行）
  const grow = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 6 * 24 + 18)}px`;
  };

  return (
    <div className="space-y-3 md:space-y-4">
      <div className="flex items-baseline gap-2">
        <h2 className="text-[17px] font-bold">{past ? "這天過得如何" : "今天過得如何"}</h2>
        <span className="text-xs text-muted" aria-live="polite">
          {state === "saving" ? "儲存中…" : state === "saved" ? "已存" : state === "error" ? "" : ""}
        </span>
        {entry.url && (
          <a href={entry.url} target="_blank" rel="noreferrer" className="ml-auto text-xs font-medium text-muted">
            Notion ↗
          </a>
        )}
      </div>

      {/* 心情：大表情一排，選中的放大、底下一條線 */}
      <div role="radiogroup" aria-label="心情" className="flex justify-between px-1">
        {MOODS.map((m) => {
          const on = entry.mood === m.value;
          return (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={m.label}
              onClick={() => change({ mood: on ? null : m.value })}
              className="flex size-10 flex-col items-center justify-center md:size-12"
            >
              <Emo
                name={m.emo}
                size={34}
                className={`max-md:size-7! transition ${on ? "scale-110 text-ink" : entry.mood ? "text-muted/40" : "text-muted"}`}
              />
              <span className={`mt-0.5 h-[3px] w-5 md:mt-1 rounded-full ${on ? "bg-accent" : "bg-transparent"}`} />
            </button>
          );
        })}
      </div>

      {/* 習慣：圓形圖示一排，做到了亮起來 */}
      <div className="grid grid-cols-6 gap-1" role="group" aria-label="習慣">
        {HABITS.map((h) => {
          const on = !!entry.habits[h.key];
          return (
            <button
              key={h.key}
              type="button"
              aria-pressed={on}
              aria-label={h.label}
              onClick={() => change({ habits: { [h.key]: !on } })}
              className="flex flex-col items-center gap-1"
            >
              <span
                aria-hidden
                className={`grid size-9 place-items-center rounded-full md:size-11 transition ${on ? "bg-ok-soft text-ok ring-2 ring-ok" : "bg-card-2 text-muted"}`}
              >
                <Emo name={h.emo} size={26} className="max-md:size-[21px]!" />
              </span>
              <span className={`text-[11px] font-semibold ${on ? "text-ok" : "text-muted"}`}>{h.short}</span>
            </button>
          );
        })}
      </div>

      {/* 睡眠（健康 App 自動帶入，也可以自己調）・步數 */}
      <div className="flex items-center gap-1 text-sm text-ink-2">
        <Emo name="sleep" size={20} className="text-muted" />
        <span className="ml-0.5 text-muted">睡眠</span>
        <button type="button" aria-label="少半小時" onClick={() => setSleep((sleep ?? 7.5) - 0.5)} className="grid size-8 place-items-center rounded-full text-muted">
          −
        </button>
        <span className="min-w-12 text-center font-semibold text-ink tabular-nums">{sleep === null ? "—" : `${sleep}h`}</span>
        <button type="button" aria-label="多半小時" onClick={() => setSleep(sleep === null ? 7 : sleep + 0.5)} className="grid size-8 place-items-center rounded-full text-muted">
          ＋
        </button>
        {entry.steps != null && (
          <>
            <span className="mx-2 text-line">|</span>
            <Emo name="steps" size={20} className="text-muted" />
            <span className="ml-1 font-semibold text-ink tabular-nums">{entry.steps.toLocaleString("en-US")}</span>
            <span className="ml-0.5 text-muted">步</span>
          </>
        )}
      </div>

      {/* 一行式日記，右邊直接送出 */}
      <div className="flex items-end gap-2">
        <textarea
          ref={grow}
          value={entry.highlight}
          onChange={(e) => {
            setEntry((x) => ({ ...x, highlight: e.target.value }));
            grow(e.target);
          }}
          rows={1}
          aria-label="日記"
          placeholder="今天發生了什麼？"
          className="min-h-10 flex-1 resize-none rounded-2xl border border-line bg-bg px-3.5 py-2 md:min-h-11 md:py-2.5 text-base leading-6 outline-none focus:border-accent"
        />
        <button
          type="button"
          onClick={submit}
          disabled={!dirty || textState === "saving"}
          aria-label="送出日記"
          className={`h-10 shrink-0 rounded-2xl px-4 md:h-11 text-sm font-bold ${dirty ? "bg-accent text-on-accent" : "bg-card-2 text-muted"}`}
        >
          {textState === "saving" ? "…" : dirty ? "送出" : savedText ? "✓" : "送出"}
        </button>
      </div>

      {state === "error" && <p className="text-sm font-semibold text-bad">沒有存到：{error}</p>}
    </div>
  );
}
