"use client";
import { useState } from "react";

/** 新增 Life Planner 待辦：內容、到期日（預設今天、可清空）、重要。今日頁待辦卡和右下角「＋」共用。 */
export function TaskForm({ day, onDone, autoFocus = true }: { day: string; onDone: (title: string) => void; autoFocus?: boolean }) {
  const [form, setForm] = useState({ title: "", area: "🏠 Life", due: day, priority: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = async () => {
    const title = form.title.trim();
    if (!title || saving) return;
    setSaving(true);
    setError(null);
    try {
      const r = await fetch("/api/tasks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(form) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `HTTP ${r.status}`);
      setForm((f) => ({ ...f, title: "" }));
      onDone(title);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2">
      <input
        value={form.title}
        onChange={(e) => setForm({ ...form, title: e.target.value })}
        onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && add()}
        placeholder="要做什麼？"
        aria-label="待辦內容"
        enterKeyHint="done"
        autoFocus={autoFocus}
        className="h-11 w-full rounded-lg border border-line bg-bg px-3 text-base outline-none focus:border-accent"
      />
      <div className="grid grid-cols-[1fr_auto] gap-1.5">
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
      {error && <p className="text-sm font-semibold text-bad">沒有存到：{error}</p>}
    </div>
  );
}
