"use client";
import { useMemo, useState } from "react";
import { Marked } from "@/components/Marked";
import { ExplanationText } from "@/components/Ruby";
import type { MockMistake } from "@/lib/mockExamData";

type Result = { pick: number; saved: "saving" | "ok" | "fail" };

/** 模擬卷錯題重做：選了馬上對答案、寫一筆作答紀錄 */
export function MockRetry({ items }: { items: MockMistake[] }) {
  const sections = useMemo(() => [...new Set(items.map((q) => q.section))], [items]);
  const [filter, setFilter] = useState<string | null>(null);
  const [res, setRes] = useState<Record<string, Result>>({});
  const shown = filter ? items.filter((q) => q.section === filter) : items;
  const right = Object.entries(res).filter(([id, r]) => items.find((q) => q.id === id)?.answer === r.pick).length;

  const answer = (q: MockMistake, pick: number) => {
    if (res[q.id]) return;
    setRes((m) => ({ ...m, [q.id]: { pick, saved: "saving" } }));
    fetch("/api/mock", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: q.id, pick }) })
      .then((r) => setRes((m) => ({ ...m, [q.id]: { pick, saved: r.ok ? "ok" : "fail" } })))
      .catch(() => setRes((m) => ({ ...m, [q.id]: { pick, saved: "fail" } })));
  };

  const seen = new Set<string>();
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-1.5 text-sm">
        {[null, ...sections].map((s) => (
          <button
            key={s ?? "all"}
            type="button"
            onClick={() => setFilter(s)}
            className={`rounded-full px-3 py-1 ${filter === s ? "bg-ink text-bg" : "border border-line text-muted"}`}
          >
            {s ?? "全部"} {s ? items.filter((q) => q.section === s).length : items.length}
          </button>
        ))}
        {Object.keys(res).length > 0 && (
          <span className="ml-auto text-xs text-muted tabular-nums">
            這次 {right}/{Object.keys(res).length} 題答對
          </span>
        )}
      </div>
      <ol className="space-y-3">
        {shown.map((q) => {
          const k = `${q.paper}|${q.group}`;
          const showMaterial = (q.passage || q.audio) && !(q.group && seen.has(k));
          if (q.group) seen.add(k);
          const r = res[q.id];
          return (
            <li key={q.id}>
              {showMaterial && (
                <div className="card mb-2 space-y-2 px-4 py-3">
                  {q.audio && <audio controls preload="none" src={q.audio} className="w-full" />}
                  {q.passage && (
                    <details open={!q.audio}>
                      <summary className="cursor-pointer text-xs text-muted">文章</summary>
                      <p className="mt-1 text-[15px] leading-loose whitespace-pre-wrap" lang="ja">
                        <Marked text={q.passage} />
                      </p>
                    </details>
                  )}
                </div>
              )}
              <div className="card px-4 py-3">
                <div className="text-xs text-muted" lang="ja">
                  {q.paper}・{q.section}・{q.part}・{q.no}
                </div>
                <p className="mt-1 text-[15px] leading-relaxed whitespace-pre-wrap" lang="ja">
                  <Marked text={q.prompt} />
                </p>
                <div className={`mt-2 grid gap-1.5 ${q.options.every((o) => !o) ? "grid-cols-4" : "grid-cols-1 sm:grid-cols-2"}`}>
                  {q.options.map((o, i) => {
                    const n = i + 1;
                    const tone = !r ? "border-line" : n === q.answer ? "border-ok bg-ok-soft" : n === r.pick ? "border-bad bg-bad-soft" : "border-line opacity-60";
                    return (
                      <button
                        key={i}
                        type="button"
                        disabled={!!r}
                        onClick={() => answer(q, n)}
                        className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-left text-[15px] ${tone}`}
                        lang="ja"
                      >
                        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-card-2 text-xs font-bold text-ink-2">{n}</span>
                        {o}
                      </button>
                    );
                  })}
                </div>
                {r && (
                  <div className="mt-2 text-sm">
                    <p className={r.pick === q.answer ? "font-semibold text-ok" : "font-semibold text-bad"}>
                      {r.pick === q.answer ? "答對了，移出錯題" : `答錯，正解是 ${q.answer}`}
                      {r.saved === "fail" && <span className="ml-2 font-normal text-muted">（沒寫進作答紀錄）</span>}
                    </p>
                    {q.explanation && (
                      <p className="mt-1 text-xs leading-[2.2] whitespace-pre-wrap text-muted">
                        <ExplanationText text={q.explanation} />
                      </p>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}
