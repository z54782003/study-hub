"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import { TaskForm } from "./TaskForm";

export type Task = {
  id: string;
  title: string;
  sub?: string;
  href?: string;
  external?: boolean;
  /** 右側小標（例如「24 張」） */
  tag?: string;
  /** 由資料判斷已完成（例如複習已清空），不需手動勾 */
  autoDone?: boolean;
  /** 學習計畫這個階段的必做 */
  must?: boolean;
  /** 打勾寫回 Notion 的 Tasks（不存在裝置上）：done＝目前是不是 Done，prev＝取消時改回的 Status */
  remote?: { id: string; done: boolean; prev: string | null };
};
/** 字串＝分隔線（例如「13:00–16:10 上課」，上課時間在 config 的 TERMS） */
export type TaskRow = Task | string;

// 手動打勾的狀態只存在這台裝置（per-viewer 便利功能）；真正的學習紀錄都寫回 Notion。
const key = (date: string, id: string) => `done:${date}:${id}`;

function TaskLink({ t, className, children }: { t: Task; className: string; children: React.ReactNode }) {
  if (!t.href) return <div className={className}>{children}</div>;
  if (t.external)
    return (
      <a href={t.href} target="_blank" rel="noreferrer" className={className}>
        {children}
      </a>
    );
  return (
    <Link href={t.href} className={className}>
      {children}
    </Link>
  );
}


/**
 * 今日頁的「待辦」：學習必做、Life Planner 的待辦、有空再做的學習項目合成一個清單（2026-11-29）。
 * 點圓圈打勾（學習項目存在這台裝置；Tasks 寫回 Notion）、點文字進功能；「＋ 新增」寫進 Life Planner Tasks。
 */
export function TaskList({ date, rows, addDay, footer }: { date: string; rows: TaskRow[]; addDay?: string; footer?: React.ReactNode }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  // 寫回 Notion 的任務：打勾狀態（還沒動過就照伺服器給的）、寫入中、失敗訊息
  const [remoteDone, setRemoteDone] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [failed, setFailed] = useState<Record<string, string>>({});
  const all = rows;
  const ids = all.flatMap((r) => (typeof r === "string" ? [] : [r.id])).join(",");
  useEffect(() => {
    const next: Record<string, boolean> = {};
    try {
      for (const id of ids.split(",")) next[id] = localStorage.getItem(key(date, id)) === "1";
    } catch {}
    setChecked(next);
  }, [date, ids]);

  const isTask = (r: TaskRow): r is Task => typeof r !== "string";
  const isDone = (t: Task) => (t.remote ? (remoteDone[t.id] ?? t.remote.done) : !!t.autoDone || !!checked[t.id]);

  const toggleRemote = async (t: Task) => {
    if (!t.remote || busy[t.id]) return;
    const on = !isDone(t);
    // 先打勾，寫失敗再改回來
    setRemoteDone((c) => ({ ...c, [t.id]: on }));
    setBusy((c) => ({ ...c, [t.id]: true }));
    setFailed(({ [t.id]: _, ...rest }) => rest);
    try {
      const r = await fetch("/api/tasks/done", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: t.remote.id, done: on, prev: t.remote.prev }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `HTTP ${r.status}`);
    } catch (e) {
      setRemoteDone((c) => ({ ...c, [t.id]: !on }));
      setFailed((c) => ({ ...c, [t.id]: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy((c) => ({ ...c, [t.id]: false }));
    }
  };

  const toggle = (id: string) => {
    const on = !checked[id];
    setChecked((c) => ({ ...c, [id]: on }));
    try {
      if (on) localStorage.setItem(key(date, id), "1");
      else localStorage.removeItem(key(date, id));
    } catch {}
  };

  const tasks = rows.filter(isTask);
  return (
    <section aria-label="待辦" className="card overflow-hidden">
      <div className="flex items-center gap-2 px-4 pt-3.5 pb-2">
        <h2 className="text-[15px] font-bold">待辦</h2>
        <span className="text-[13px] text-ink-2 tabular-nums">
          {tasks.filter(isDone).length} / {tasks.length} 完成
        </span>
        {addDay && (
          <button type="button" onClick={() => setAdding((a) => !a)} className="ml-auto flex h-9 items-center rounded-full bg-accent-soft px-3 text-sm font-bold text-accent">
            {adding ? "取消" : "＋ 新增"}
          </button>
        )}
      </div>
      {adding && addDay && (
        <div className="mx-4 mb-2 rounded-xl bg-card-2 p-2.5">
          <TaskForm
            day={addDay}
            onDone={() => {
              setAdding(false);
              router.refresh();
            }}
          />
        </div>
      )}
      <ul className="border-t border-line">
        {rows.map((r) => {
          if (typeof r === "string")
            return (
              <li key={r} className="flex items-center gap-2.5 border-b border-line bg-card-2 px-4 py-2 text-xs font-semibold text-muted">
                <span className="h-px flex-1 bg-line" />
                {r}
                <span className="h-px flex-1 bg-line" />
              </li>
            );
          const done = isDone(r);
          return (
            <li key={r.id} className="flex items-center gap-0.5 border-b border-line py-1 pr-4 pl-1 last:border-b-0">
              <button
                type="button"
                onClick={() => (r.remote ? toggleRemote(r) : toggle(r.id))}
                disabled={r.remote ? busy[r.id] : r.autoDone}
                aria-pressed={done}
                aria-label={`${done ? "取消完成" : "標為完成"}：${r.title}`}
                className="grid size-11 shrink-0 place-items-center"
              >
                <span className={`grid size-[22px] place-items-center rounded-full ${done ? "bg-ok text-card" : "border-2 border-line"} ${busy[r.id] ? "opacity-50" : ""}`}>
                  {done && <Icon name="check" size={14} stroke={3.2} />}
                </span>
              </button>
              <TaskLink t={r} className="flex min-h-[52px] min-w-0 flex-1 items-center gap-2">
                <span className="min-w-0 flex-1">
                  <span className={`block text-[15px] leading-snug font-semibold ${done ? "text-muted line-through" : ""}`}>
                    {r.must && !done && <span className="mr-1.5 rounded bg-accent px-1 py-px align-[2px] text-[10px] font-bold text-on-accent">必做</span>}
                    {r.title}
                  </span>
                  {failed[r.id] ? (
                    <span role="alert" className="block text-xs text-bad">寫回 Notion 失敗：{failed[r.id]}</span>
                  ) : (
                    r.sub && <span className={`block text-xs leading-snug whitespace-pre-line ${r.sub.startsWith("逾期") && !done ? "font-semibold text-bad" : "text-muted"}`}>{r.sub}</span>
                  )}
                </span>
                {r.tag && !done && <span className="tag bg-due-soft text-due">{r.tag}</span>}
                {r.external && <Icon name="external" size={16} stroke={2} className="shrink-0 text-muted" label="外部連結" />}
              </TaskLink>
            </li>
          );
        })}
      </ul>
      {footer && <div className="border-t border-line px-4 py-2.5">{footer}</div>}
    </section>
  );
}
