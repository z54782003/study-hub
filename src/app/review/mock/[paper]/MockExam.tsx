"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ExplanationText } from "@/components/Ruby";
import { Marked } from "@/components/Marked";
import { clock, MOCK_SECTIONS, N3_PASS_TOTAL, N3_SECTION_MIN, scoreMock, type MockQuestion } from "@/lib/mockExam";

/** 進行中的狀態存在這台裝置：重新整理、切出去再回來都接著做，時間照樣在跑 */
type State = { step: number; ends: number | null; picks: Record<string, number>; submitted: boolean; log?: string };
const START: State = { step: -1, ends: null, picks: {}, submitted: false };

export function MockExam({ paper, questions }: { paper: string; questions: MockQuestion[] }) {
  const key = `mock-exam-${paper}`;
  const sections = useMemo(() => MOCK_SECTIONS.filter((s) => questions.some((q) => q.section === s.key)), [questions]);
  const [st, setSt] = useState<State>(START);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null");
      if (saved && typeof saved.step === "number") setSt(saved);
    } catch {}
  }, [key]);
  const save = (s: State) => {
    setSt(s);
    localStorage.setItem(key, JSON.stringify(s));
  };
  const done = st.step >= sections.length;
  const sec = st.step >= 0 && !done ? sections[st.step] : null;
  const startSection = (step: number, base: State = st) =>
    save({ ...base, step, ends: step < sections.length ? Date.now() + sections[step].minutes * 60_000 : null });

  // 計時：時間到自動交這一科
  useEffect(() => {
    if (!sec || !st.ends) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [sec, st.ends]);
  const left = st.ends ? Math.round((st.ends - now) / 1000) : 0;
  useEffect(() => {
    if (sec && st.ends && left <= 0) startSection(st.step + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left <= 0, sec?.key]);

  // 交卷：寫作答紀錄一次
  const score = useMemo(() => scoreMock(questions, st.picks), [questions, st.picks]);
  useEffect(() => {
    if (!done || st.submitted) return;
    const next = { ...st, submitted: true };
    save(next);
    fetch("/api/mock", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ paper, picks: st.picks }) })
      .then(async (r) => {
        const j = (await r.json().catch(() => ({}))) as { logged?: number; error?: string };
        save({ ...next, log: r.ok ? `已寫進作答紀錄（${j.logged ?? 0} 題）` : `作答紀錄沒寫進去：${j.error ?? r.status}` });
      })
      .catch(() => save({ ...next, log: "作答紀錄沒寫進去（網路錯誤）" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, st.submitted]);

  const restart = () => {
    if (!confirm("清掉這一卷的作答，從頭開始？")) return;
    localStorage.removeItem(key);
    setSt(START);
  };

  if (st.step < 0)
    return (
      <div className="space-y-4">
        <h1 className="text-[28px] leading-[34px] font-bold">N3 模擬試験・{paper}</h1>
        <ul className="card divide-y divide-line">
          {sections.map((s) => (
            <li key={s.key} className="flex justify-between px-4 py-3 text-sm">
              <span className="font-semibold">{s.label}</span>
              <span className="text-muted tabular-nums">
                {questions.filter((q) => q.section === s.key).length} 題・{s.minutes} 分
              </span>
            </li>
          ))}
        </ul>
        <p className="text-[13px] leading-relaxed text-muted">每一科時間到會自動交、進下一科；可以提早交。中途關掉 App，時間照樣在跑，回來接著做。聴解正式考試只播一次。</p>
        <button type="button" onClick={() => startSection(0)} className="w-full rounded-2xl bg-accent py-3 font-semibold text-on-accent">
          開始第一科
        </button>
      </div>
    );

  if (done) {
    const wrong = questions.filter((q) => q.answer != null && st.picks[q.id] !== q.answer);
    return (
      <div className="space-y-4">
        <h1 className="text-[28px] leading-[34px] font-bold">{paper} 結果</h1>
        <section className="card p-4">
          <div className="flex items-baseline justify-between">
            <span className={`text-2xl font-bold ${score.pass ? "text-ok" : "text-bad"}`}>{score.pass ? "合格" : "不合格"}</span>
            <span className="text-lg font-bold tabular-nums">
              {score.total}
              <span className="text-sm font-medium text-muted"> / 180</span>
            </span>
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {score.areas.map((a) => (
              <li key={a.area} className="flex items-center gap-2">
                <span className="w-16 shrink-0 font-semibold">{a.area}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-card-2">
                  <span className={`block h-full rounded-full ${a.ok ? "bg-ok" : "bg-bad"}`} style={{ width: `${(a.score / 60) * 100}%` }} />
                </span>
                <span className="w-28 shrink-0 text-right text-xs tabular-nums">
                  {a.score}/60（{a.correct}/{a.total} 題）
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            分數照答對比例估算（JLPT 正式成績是等化後的分數）。合格線：總分 {N3_PASS_TOTAL}、每區 {N3_SECTION_MIN}。
          </p>
          {st.log && <p className="mt-1 text-xs text-muted">{st.log}</p>}
        </section>
        <h2 className="flex items-baseline justify-between text-sm font-semibold text-muted">
          錯的題（{wrong.length}）
          <Link href="/mistakes/mock" className="font-normal text-accent">
            之後在錯題區重做 ›
          </Link>
        </h2>
        <ul className="space-y-2.5">
          {wrong.map((q) => (
            <li key={q.id} className="card px-4 py-3 text-sm">
              <div className="text-xs text-muted">
                {q.section}・{q.part}・{q.no}
              </div>
              <p className="mt-1 leading-relaxed whitespace-pre-wrap" lang="ja">
                <Marked text={q.prompt} />
              </p>
              <p className="mt-1 text-bad" lang="ja">
                ✗ {st.picks[q.id] ? `${st.picks[q.id]} ${q.options[st.picks[q.id] - 1] ?? ""}` : "沒作答"}
              </p>
              <p className="text-ok" lang="ja">
                ✓ {q.answer} {q.options[(q.answer ?? 1) - 1] ?? ""}
              </p>
              {q.explanation && (
                <p className="mt-1 text-xs leading-[2.2] whitespace-pre-wrap text-muted">
                  <ExplanationText text={q.explanation} />
                </p>
              )}
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-2">
          <Link href="/review/mock" className="rounded-2xl border border-line py-3 text-center font-semibold">
            回模擬試験
          </Link>
          <button type="button" onClick={restart} className="rounded-2xl border border-line py-3 font-semibold">
            重新作答
          </button>
        </div>
      </div>
    );
  }

  const list = questions.filter((q) => q.section === sec!.key);
  const unanswered = list.filter((q) => !st.picks[q.id]).length;
  const seen = new Set<string>();
  return (
    <div className="pb-6">
      <div className="sticky top-0 z-10 -mx-4 mb-3 flex items-center gap-3 border-b border-line bg-bg/95 px-4 py-2 backdrop-blur">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-bold">{sec!.label}</div>
          <div className="text-xs text-muted">
            第 {st.step + 1}／{sections.length} 科・還沒答 {unanswered} 題
          </div>
        </div>
        <span className={`text-xl font-bold tabular-nums ${left < 300 ? "text-bad" : ""}`} aria-live="off">
          {clock(left)}
        </span>
        <button
          type="button"
          onClick={() => (unanswered === 0 || confirm(`還有 ${unanswered} 題沒答，確定交這一科？`)) && startSection(st.step + 1)}
          className="rounded-full bg-accent px-3 py-1.5 text-[13px] font-semibold text-on-accent"
        >
          交這一科
        </button>
      </div>
      <ol className="space-y-3">
        {list.map((q, i) => {
          const firstPart = i === 0 || list[i - 1].part !== q.part;
          const groupStart = q.group && !seen.has(q.group);
          if (q.group) seen.add(q.group);
          return (
            <li key={q.id}>
              {firstPart && q.part && <h2 className="mt-4 mb-2 text-sm font-bold text-ink-2" lang="ja">{q.part}</h2>}
              {groupStart && (q.passage || q.audio) && (
                <div className="card mb-2 space-y-2 px-4 py-3">
                  {q.audio && <audio controls preload="none" src={q.audio} className="w-full" />}
                  {q.passage && (
                    <p className="text-[15px] leading-loose whitespace-pre-wrap" lang="ja">
                      <Marked text={q.passage} />
                    </p>
                  )}
                </div>
              )}
              <div className="card px-4 py-3">
                <p className="text-[15px] leading-relaxed whitespace-pre-wrap" lang="ja">
                  <span className="mr-1.5 text-xs text-muted">{q.no}</span>
                  <Marked text={q.prompt} />
                </p>
                <div className={`mt-2 grid gap-1.5 ${q.options.every((o) => !o) ? "grid-cols-4" : "grid-cols-1 sm:grid-cols-2"}`}>
                  {q.options.map((o, k) => {
                    const on = st.picks[q.id] === k + 1;
                    return (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={on}
                        onClick={() => save({ ...st, picks: { ...st.picks, [q.id]: k + 1 } })}
                        className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-left text-[15px] ${on ? "border-accent bg-accent-soft" : "border-line"}`}
                        lang="ja"
                      >
                        <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${on ? "bg-accent text-on-accent" : "bg-card-2 text-ink-2"}`}>{k + 1}</span>
                        {o}
                      </button>
                    );
                  })}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
