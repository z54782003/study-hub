"use client";
// 紀錄頁：選的那天依類型篩錯題。在手機上直接切（以前每點一次都整頁回伺服器重算，約 1 秒沒反應，2026-12-10）
import { useState } from "react";
import type { Attempt } from "@/lib/data";
import { Icon } from "@/components/Icon";
import { Ruby } from "@/components/Ruby";
import { hasReadings, normalizeReadings } from "@/lib/furigana";

export function DayAttempts({ items, initialKind }: { items: Attempt[]; initialKind: string | null }) {
  const byKind = Object.entries(
    items.reduce<Record<string, { n: number; ok: number }>>((m, a) => {
      const k = (m[a.kind || "其他"] ??= { n: 0, ok: 0 });
      k.n++;
      if (a.correct) k.ok++;
      return m;
    }, {}),
  );
  const [kind, setKind] = useState(byKind.some(([k]) => k === initialKind) ? initialKind : null);
  const pick = (k: string | null) => {
    setKind(k);
    const u = new URL(location.href);
    if (k) u.searchParams.set("k", k);
    else u.searchParams.delete("k");
    history.replaceState(history.state, "", u);
  };
  const wrong = items.filter((a) => !a.correct && (!kind || (a.kind || "其他") === kind));
  const pill = (on: boolean) => `flex h-9 items-center rounded-full border px-3 text-sm font-semibold ${on ? "border-ink bg-ink text-bg" : "border-line bg-card text-ink-2"}`;

  return (
    <>
      {byKind.length > 0 && (
        <nav aria-label="類型" className="mb-3 flex flex-wrap gap-1.5">
          <button type="button" onClick={() => pick(null)} aria-pressed={!kind} className={pill(!kind)}>
            全部
          </button>
          {byKind.map(([k, v]) => (
            <button key={k} type="button" onClick={() => pick(k)} aria-pressed={kind === k} className={pill(kind === k)}>
              {k} <span className="ml-1 tabular-nums opacity-70">{v.ok}/{v.n}</span>
            </button>
          ))}
        </nav>
      )}
      {items.length > 0 && wrong.length === 0 && <p className="text-sm text-muted">{kind ? `${kind}沒有錯題` : "這天沒有錯題"}</p>}
      {wrong.length > 0 && (
        <ul className="card divide-y divide-line overflow-hidden">
          {wrong.map((a) => (
            <li key={a.id}>
              <a href={a.url} target="_blank" rel="noreferrer" className="flex items-start gap-2 px-4 py-3 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="tag mr-2 bg-card-2 text-ink-2">{a.kind}</span>
                  <span className={hasReadings(normalizeReadings(a.title)) ? "leading-[2.2]" : ""} lang="ja"><Ruby text={normalizeReadings(a.title)} /></span>
                  {a.answer && (
                    <span className="mt-1 block text-bad" lang="ja">
                      ✗ {a.answer}
                    </span>
                  )}
                  {a.reference && (
                    <span className={`block text-ok ${hasReadings(normalizeReadings(a.reference)) ? "pt-1 leading-[2.2]" : ""}`} lang="ja">
                      ✓ <Ruby text={normalizeReadings(a.reference)} />
                    </span>
                  )}
                </span>
                <Icon name="external" size={16} stroke={2} className="mt-0.5 shrink-0 text-muted" label="在 Notion 開啟" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
