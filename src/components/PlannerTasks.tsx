"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "./Icon";
import { AREAS, areaLabel, type PlannerTask } from "@/lib/tasks";

type Group = { area: string; items: PlannerTask[] };

const dueText = (due: string | null, day: string) => {
  if (!due) return null;
  if (due === day) return "今天";
  const diff = Math.round((Date.parse(`${due}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86400000);
  return diff < 0 ? `逾期 ${-diff} 天` : diff === 1 ? "明天" : `${due.slice(5).replace("-", "/")}`;
};

/** 今日頁的 Life Planner 待辦（學習以外的 Area）：打勾寫回 Notion、可以直接新增 */
export function PlannerTasks({ day, groups, later }: { day: string; groups: Group[]; later: PlannerTask[] }) {
  const router = useRouter();
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ title: "", area: "🏠 Life", due: day, priority: "" });
  const [saving, setSaving] = useState(false);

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

  const add = async () => {
    if (!form.title.trim() || saving) return;
    setSaving(true);
    setError(null);
    try {
      const r = await fetch("/api/tasks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(form) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `HTTP ${r.status}`);
      setForm((f) => ({ ...f, title: "" }));
      setAdding(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const total = groups.reduce((n, g) => n + g.items.filter((t) => !isDone(t)).length, 0);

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
        <div className="space-y-2 rounded-xl bg-card-2 p-2.5">
          <input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && add()}
            placeholder="要做什麼？"
            aria-label="待辦內容"
            enterKeyHint="done"
            autoFocus
            className="h-11 w-full rounded-lg border border-line bg-bg px-3 text-base outline-none focus:border-accent"
          />
          <div className="grid grid-cols-[1fr_1fr_auto] gap-1.5">
            <select aria-label="Area" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} className="h-10 min-w-0 rounded-lg border border-line bg-bg px-2 text-sm">
              {AREAS.map((a) => (
                <option key={a} value={a}>
                  {areaLabel(a)}
                </option>
              ))}
            </select>
            <input type="date" aria-label="到期日" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} className="h-10 min-w-0 rounded-lg border border-line bg-bg px-2 text-sm" />
            <button type="button" onClick={add} disabled={!form.title.trim() || saving} className="h-10 rounded-lg bg-accent px-4 text-sm font-bold text-on-accent disabled:opacity-40">
              {saving ? "…" : "加入"}
            </button>
          </div>
          <div className="flex gap-1" role="group" aria-label="優先順序">
            {[
              ["", "一般"],
              ["High", "重要"],
            ].map(([v, label]) => (
              <button
                key={v}
                type="button"
                aria-pressed={form.priority === v}
                onClick={() => setForm({ ...form, priority: v })}
                className={`h-8 rounded-full border px-3 text-xs font-semibold ${form.priority === v ? "border-ink bg-ink text-bg" : "border-line text-ink-2"}`}
              >
                {label}
              </button>
            ))}
            <span className="ml-auto self-center text-[11px] text-muted">日期清空＝沒有期限</span>
          </div>
        </div>
      )}

      {groups.map((g) => (
        <div key={g.area}>
          <div className="mb-0.5 text-xs font-bold text-muted">{areaLabel(g.area)}</div>
          <ul>
            {g.items.map((t) => {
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
        </div>
      ))}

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
                {t.area && <span className="ml-auto shrink-0 text-xs text-muted">{areaLabel(t.area)}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}

      {error && <p className="text-sm font-semibold text-bad">沒有存到：{error}</p>}
    </div>
  );
}
