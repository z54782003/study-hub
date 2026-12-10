"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Ruby, WordRuby } from "@/components/Ruby";
import { Speak } from "@/components/Speak";
import { hasReadings } from "@/lib/furigana";
import { bizSpeechText, type BizContent, type BizScene } from "@/lib/biz";
import type { AudioRef } from "@/lib/types";
import type { TranscriptLine } from "@/lib/lessonAudio";

type Tab = "lecture" | "words" | "roleplay" | "writing";
const TABS: { id: Tab; label: string }[] = [
  { id: "lecture", label: "講義" },
  { id: "words", label: "單字" },
  { id: "roleplay", label: "ロールプレイ" },
  { id: "writing", label: "記述" },
];

// 中文翻譯開關跟課文音檔共用（記在這台裝置）
const ZH_KEY = "lesson-audio-zh";

const leading = (texts: string[]) => (texts.some(hasReadings) ? "leading-[2.3]" : "leading-relaxed");

function Lines({ lines, zh, audio }: { lines: TranscriptLine[]; zh: boolean; audio: Record<string, AudioRef> }) {
  return (
    <div className={`space-y-1 text-[15px] ${leading(lines.map((l) => `${l.speaker ?? ""}${l.text}`))}`} lang="ja">
      {lines.map((l, i) => (
        <div key={i} className="flex items-start gap-1">
          <p className={`min-w-0 flex-1 ${l.speaker ? "grid grid-cols-[auto_1fr] gap-x-2" : ""}`}>
            {l.speaker && (
              <span className="min-w-[3.5em] text-[13px] font-bold text-accent">
                <Ruby text={l.speaker} />
              </span>
            )}
            <span>
              <Ruby text={l.text} />
              {zh && l.zh && (
                <span className="block text-[13px] leading-snug text-muted" lang="zh-Hant">
                  {l.zh}
                </span>
              )}
            </span>
          </p>
          <Speak text={bizSpeechText(l.text)} audio={audio[l.text]} label="念出這句" className="-my-1.5" />
        </div>
      ))}
    </div>
  );
}

function Scenes({ scenes, zh, audio }: { scenes: BizScene[]; zh: boolean; audio: Record<string, AudioRef> }) {
  return (
    <div className="space-y-4">
      {scenes.map((s, i) => (
        <section key={i} className="card p-4">
          {s.title && (
            <h4 className="mb-1 text-sm font-bold text-muted" lang="ja">
              <Ruby text={s.title} />
            </h4>
          )}
          <Lines lines={s.lines} zh={zh} audio={audio} />
        </section>
      ))}
    </div>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <section className="card p-4">
      <h3 className="mb-1 font-bold">{title}</h3>
      <ul className={`list-disc space-y-1 pl-5 text-[15px] ${leading(items)}`} lang="ja">
        {items.map((t, i) => (
          <li key={i}>
            <Ruby text={t} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Writing({ w, lessonId, lessonName }: { w: BizContent["writings"][number]; lessonId: string; lessonName: string }) {
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ correct?: boolean; feedback?: string; suggestion?: string; error?: string } | null>(null);
  const [showEx, setShowEx] = useState(false);
  const question = [w.title, ...w.prompts].filter(Boolean).join("\n");
  const submit = async () => {
    setBusy(true);
    setRes(null);
    try {
      const r = await fetch("/api/biz/grade", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ lessonId, lesson: lessonName, question, example: w.example ?? "", answer }),
      });
      setRes(await r.json());
    } catch (e) {
      setRes({ error: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card space-y-2 p-4">
      {w.title && (
        <h3 className="font-bold" lang="ja">
          <Ruby text={w.title} />
        </h3>
      )}
      {w.prompts.length > 0 && (
        <ul className={`list-disc pl-5 text-[15px] ${leading(w.prompts)}`} lang="ja">
          {w.prompts.map((p, i) => (
            <li key={i}>
              <Ruby text={p} />
            </li>
          ))}
        </ul>
      )}
      <textarea
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        rows={4}
        lang="ja"
        placeholder="用日文寫寫看"
        className="w-full rounded-xl border border-line bg-bg p-3 text-[15px]"
      />
      <div className="flex items-center gap-2">
        <button type="button" disabled={busy || !answer.trim()} onClick={submit} className="btn-primary h-10 rounded-full px-5 text-sm font-bold disabled:opacity-40">
          {busy ? "批改中…" : "送出批改"}
        </button>
        {w.example && (
          <button type="button" onClick={() => setShowEx((v) => !v)} className="ml-auto text-sm font-semibold text-accent">
            {showEx ? "收起範例" : "看範例"}
          </button>
        )}
      </div>
      {res?.error && <p className="text-sm text-bad">批改失敗：{res.error}</p>}
      {res && !res.error && (
        <div className="rounded-xl bg-card-2 p-3 text-sm">
          <p className={`font-bold ${res.correct ? "text-ok" : "text-bad"}`}>{res.correct ? "✅ 可以" : "❌ 要再改"}</p>
          {res.feedback && <p className="mt-1">{res.feedback}</p>}
          {res.suggestion && (
            <p className="mt-1 leading-relaxed" lang="ja">
              <span className="text-muted">改寫：</span>
              {res.suggestion}
            </p>
          )}
        </div>
      )}
      {showEx && w.example && (
        <div className={`rounded-xl border border-line p-3 text-[15px] whitespace-pre-line ${leading([w.example])}`} lang="ja">
          <Ruby text={w.example} />
        </div>
      )}
    </section>
  );
}

export function BizView({
  content: c,
  lineAudio,
  wordAudio,
  lessonId,
  lessonName,
  practiceHref,
}: {
  content: BizContent;
  lineAudio: Record<string, AudioRef>;
  wordAudio: Record<string, AudioRef>;
  lessonId: string;
  lessonName: string;
  practiceHref: string | null;
}) {
  const [tab, setTab] = useState<Tab>("lecture");
  const [zh, setZh] = useState(false);
  const [shown, setShown] = useState<Set<number>>(new Set());
  useEffect(() => setZh(localStorage.getItem(ZH_KEY) === "1"), []);
  const toggleZh = () =>
    setZh((v) => {
      localStorage.setItem(ZH_KEY, v ? "0" : "1");
      return !v;
    });
  const hasZh = [...c.scripts.flatMap((s) => s.lines), ...c.roleplays.flatMap((r) => r.lines)].some((l) => l.zh);
  const count: Record<Tab, number> = {
    lecture: c.goals.length + c.scripts.length + c.patterns.length + c.drills.length + c.other.length,
    words: c.words.length,
    roleplay: c.roleplays.length,
    writing: c.writings.length,
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-1" role="tablist">
        {TABS.filter((t) => count[t.id] > 0).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`h-9 rounded-full border px-4 text-sm font-bold ${tab === t.id ? "border-ink bg-ink text-bg" : "border-line bg-card text-ink-2"}`}
          >
            {t.label}
          </button>
        ))}
        {hasZh && (
          <button type="button" onClick={toggleZh} className="ml-auto text-sm font-semibold text-accent">
            中文翻譯 {zh ? "關" : "開"}
          </button>
        )}
      </div>

      {tab === "lecture" && (
        <div className="space-y-4">
          <List title="🎯 目標" items={c.goals} />
          {c.scripts.length > 0 && <Scenes scenes={c.scripts} zh={zh} audio={lineAudio} />}
          <List title="重點句型" items={c.patterns} />
          {c.drills.map((d, i) => (
            <section key={i} className="card p-4">
              {d.title && (
                <h3 className="mb-1 font-bold" lang="ja">
                  <Ruby text={d.title} />
                </h3>
              )}
              <ol className={`space-y-1 text-[15px] ${leading(d.items.map((x) => x.q))}`} lang="ja">
                {d.items.map((it, j) => (
                  <li key={j}>
                    <Ruby text={it.q} />
                    {it.a && (
                      <details className="inline">
                        <summary className="ml-2 inline cursor-pointer text-sm font-semibold text-accent">答案</summary>
                        <span className="ml-1 font-bold">
                          <Ruby text={it.a} />
                        </span>
                      </details>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          ))}
          <List title="其他" items={c.other} />
          {practiceHref && (
            <Link href={practiceHref} className="btn-primary flex h-12 items-center justify-center rounded-full font-bold">
              練習這課的題目
            </Link>
          )}
        </div>
      )}

      {tab === "words" && (
        <ul className="card divide-y divide-line">
          {c.words.map((w, i) => (
            <li key={i} className="flex items-center gap-2 px-4 py-2">
              <span className="text-lg leading-[2.2]" lang="ja">
                <WordRuby word={w.word} reading={w.reading} />
              </span>
              <span className="min-w-0 flex-1 text-sm text-ink-2">{w.zh}</span>
              <Speak text={w.reading || w.word} audio={wordAudio[w.word]} label={`念出「${w.word}」`} />
            </li>
          ))}
        </ul>
      )}

      {tab === "roleplay" && (
        <div className="space-y-4">
          {c.roleplays.map((r, i) => (
            <section key={i} className="card space-y-2 p-4">
              {r.title && (
                <h3 className="font-bold" lang="ja">
                  <Ruby text={r.title} />
                </h3>
              )}
              {r.prompts.length > 0 && (
                <ul className={`list-disc pl-5 text-[15px] ${leading(r.prompts)}`} lang="ja">
                  {r.prompts.map((p, j) => (
                    <li key={j}>
                      <Ruby text={p} />
                    </li>
                  ))}
                </ul>
              )}
              {r.lines.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setShown((s) => {
                        const n = new Set(s);
                        if (n.has(i)) n.delete(i);
                        else n.add(i);
                        return n;
                      })
                    }
                    className="text-sm font-semibold text-accent"
                  >
                    {shown.has(i) ? "收起範例會話" : "先自己說，再看範例會話"}
                  </button>
                  {shown.has(i) && <Lines lines={r.lines} zh={zh} audio={lineAudio} />}
                </>
              )}
            </section>
          ))}
        </div>
      )}

      {tab === "writing" && (
        <div className="space-y-4">
          {c.writings.map((w, i) => (
            <Writing key={i} w={w} lessonId={lessonId} lessonName={lessonName} />
          ))}
        </div>
      )}
    </div>
  );
}
