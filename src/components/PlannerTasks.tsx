"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "./Icon";
import { TaskForm } from "./TaskForm";
import type { PlannerTask } from "@/lib/tasks";

const dueText = (due: string | null, day: string) => {
  if (!due) return null;
  if (due === day) return "今天";
  const diff = Math.round((Date.parse(`${due}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86400000);
  return diff < 0 ? `逾期 ${-diff} 天` : diff === 1 ? "明天" : `${due.slice(5).replace("-", "/")}`;
};

/** 今日頁的 Life Planner 待辦（學習以外的 Area，不分類）：打勾寫回 Notion、可以直接新增（Area 一律寫生活） */
export function PlannerTasks({ day, items, later }: { day: string; items: PlannerTask[]; later: PlannerTask[] }) {
  const router = useRouter();
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const isDone = (t: PlannerTask) => done[t.id] ?? t.status === "Done";
  const toggle = async (t: PlannerTask) => {
    if (busy[t.id]) return;
    const on = !isDone(t);
    setDone((d) => ({ ...d, [t.id]: on }));
    setBusy((b) => ({ ...b, [t.id]: true }));
    setError(null);
    try {
      const r = await fetch("/api/tasks/done", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: t.id, done: on, prev: t.status === "Done" ? null : t.status }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `HTTP ${r.status}`);
    } catch (e) {
      setDone((d) => ({ ...d, [t.id]: !on }));
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy((b) => ({ ...b, [t.id]: false }));
    }
  };

  const total = items.filter((t) => !isDone(t)).length;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <Icon name="pin" className="text-muted" />
        <span className="text-[15px] font-bold">待辦</span>
        <span className="text-xs text-muted">{total ? `${total} 件` : "今天沒有"}</span>
        <button type="button" onClick={() => setAdding((a) => !a)} className="ml-auto flex h-9 items-center rounded-full bg-accent-soft px-3 text-sm font-bold text-accent">
          {adding ? "取消" : "＋ 新增"}
        </button>
      </div>

      {adding && (
        <div className="rounded-xl bg-card-2 p-2.5">
          <TaskForm
            day={day}
            onDone={() => {
              setAdding(false);
              router.refresh();
            }}
          />
        </div>
      )}

      <ul>
        {items.map((t) => {
          const on = isDone(t);
          const due = dueText(t.due, day);
          return (
            <li key={t.id} className="flex min-h-11 items-center gap-2">
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                aria-label={t.title}
                disabled={busy[t.id]}
                onClick={() => toggle(t)}
                className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${on ? "border-ok bg-ok text-card" : "border-line"}`}
              >
                {on && <Icon name="check" size={14} stroke={3} />}
              </button>
              <a href={t.url} target="_blank" rel="noreferrer" className={`min-w-0 flex-1 truncate text-sm ${on ? "text-muted line-through" : "font-semibold"}`}>
                {t.priority === "High" && !on && <span className="mr-1 text-bad">!</span>}
                {t.title}
              </a>
              {due && !on && <span className={`shrink-0 text-xs tabular-nums ${due.startsWith("逾期") ? "font-semibold text-bad" : "text-muted"}`}>{due}</span>}
              {!due && t.status === "In progress" && !on && <span className="shrink-0 text-xs text-accent">進行中</span>}
            </li>
          );
        })}
      </ul>

      {later.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs font-semibold text-muted">之後 7 天還有 {later.length} 件</summary>
          <ul className="mt-1 space-y-1">
            {later.map((t) => (
              <li key={t.id} className="flex gap-2 text-ink-2">
                <span className="w-11 shrink-0 text-xs tabular-nums text-muted">{t.due!.slice(5).replace("-", "/")}</span>
                <a href={t.url} target="_blank" rel="noreferrer" className="min-w-0 truncate">
                  {t.title}
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}

      {error && <p className="text-sm font-semibold text-bad">沒有存到：{error}</p>}
    </div>
  );
}
