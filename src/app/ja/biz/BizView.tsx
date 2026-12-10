"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ExplanationText, Ruby } from "@/components/Ruby";
import { Speak } from "@/components/Speak";
import { hasReadings } from "@/lib/furigana";
import { bizSpeechText, isDiscussionDrill, isReviewDrill, type BizContent, type BizDrill, type BizScene } from "@/lib/biz";
import type { AudioRef, VocabItem } from "@/lib/types";
import { LessonCards } from "@/app/ja/words/LessonCards";
import type { TranscriptLine } from "@/lib/lessonAudio";

type Tab = "words" | "lecture" | "review" | "roleplay";
// 先單字再講義（使用者要的順序）；復習用教材自己一個分頁
const TABS: { id: Tab; label: string }[] = [
  { id: "words", label: "單字" },
  { id: "lecture", label: "講義" },
  { id: "review", label: "複習" },
  { id: "roleplay", label: "ロールプレイ" },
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

function Drills({ drills, showAll }: { drills: BizDrill[]; showAll: boolean }) {
  return (
    <>
      {drills.map((d, i) => (
        <section key={i} className="card p-4">
          {d.title && (
            <h3 className="mb-1 font-bold" lang="ja">
              <Ruby text={d.title} />
            </h3>
          )}
          <ol className={`space-y-1 text-[15px] ${leading(d.items.map((x) => x.q))}`} lang="ja">
            {d.items.map((it, j) => {
              const answer = it.a && (
                <>
                  <span className="ml-1 font-bold text-accent">
                    <Ruby text={it.a} />
                  </span>
                  {it.note && (
                    <span className={`mt-1 block rounded-lg bg-card-2 px-3 py-2 text-sm text-ink-2 ${hasReadings(it.note) ? "leading-[2.4]" : "leading-relaxed"}`} lang="zh-Hant">
                      <ExplanationText text={it.note} />
                    </span>
                  )}
                </>
              );
              return (
                <li key={j}>
                  <Ruby text={it.q} />
                  {answer &&
                    (showAll ? (
                      answer
                    ) : (
                      <details className="inline">
                        <summary className="ml-2 inline cursor-pointer text-sm font-semibold text-accent">答案</summary>
                        {answer}
                      </details>
                    ))}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </>
  );
}

function PracticeLink({ href }: { href: string }) {
  return (
    <Link href={href} className="btn-primary flex h-12 items-center justify-center rounded-full font-bold">
      練習這課的題目
    </Link>
  );
}

export function BizView({
  content: c,
  lineAudio,
  cards,
  practiceHref,
}: {
  content: BizContent;
  lineAudio: Record<string, AudioRef>;
  cards: VocabItem[];
  practiceHref: string | null;
}) {
  const [tab, setTab] = useState<Tab>(cards.length ? "words" : "lecture");
  const [zh, setZh] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [shown, setShown] = useState<Set<number>>(new Set());
  useEffect(() => setZh(localStorage.getItem(ZH_KEY) === "1"), []);
  const toggleZh = () =>
    setZh((v) => {
      localStorage.setItem(ZH_KEY, v ? "0" : "1");
      return !v;
    });
  const hasZh = [...c.scripts.flatMap((s) => s.lines), ...c.roleplays.flatMap((r) => r.lines)].some((l) => l.zh);
  const classDrills = c.drills.filter((d) => !isReviewDrill(d) && !isDiscussionDrill(d));
  const reviewDrills = c.drills.filter((d) => isReviewDrill(d) && !isDiscussionDrill(d));
  // 沒答案的討論題和「其他」（參考資料）合在一起、收起來
  const extra = c.drills.filter(isDiscussionDrill);
  const hasAnswers = c.drills.some((d) => d.items.some((it) => it.a));
  const count: Record<Tab, number> = {
    words: cards.length,
    lecture: c.goals.length + c.scripts.length + c.patterns.length + classDrills.length + c.bizNotes.length + extra.length + c.other.length,
    review: reviewDrills.length,
    roleplay: c.roleplays.length,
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
        <span className="ml-auto flex gap-3">
          {hasAnswers && (tab === "lecture" || tab === "review") && (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="text-sm font-semibold text-accent">
              答案 {showAll ? "關" : "開"}
            </button>
          )}
          {hasZh && tab !== "words" && (
            <button type="button" onClick={toggleZh} className="text-sm font-semibold text-accent">
              中文翻譯 {zh ? "關" : "開"}
            </button>
          )}
        </span>
      </div>

      {tab === "lecture" && (
        <div className="space-y-4">
          <List title="🎯 目標" items={c.goals} />
          {c.scripts.length > 0 && <Scenes scenes={c.scripts} zh={zh} audio={lineAudio} />}
          <Drills drills={classDrills} showAll={showAll} />
          {c.bizNotes.length > 0 && (
            <section className="card border-l-4 border-accent p-4">
              <h3 className="mb-1 font-bold">💼 ビジネス重點</h3>
              <ul className={`list-disc space-y-1 pl-5 text-[15px] ${c.bizNotes.some(hasReadings) ? "leading-[2.3]" : "leading-relaxed"}`} lang="zh-Hant">
                {c.bizNotes.map((t, i) => (
                  <li key={i}>
                    <ExplanationText text={t} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <List title="重點句型" items={c.patterns} />
          {(extra.length > 0 || c.other.length > 0) && (
            <details className="card p-4">
              <summary className="cursor-pointer font-bold text-muted">討論・參考資料</summary>
              <div className="mt-3 space-y-4">
                {extra.map((d, i) => (
                  <div key={i}>
                    {d.title && (
                      <h4 className="mb-1 text-sm font-bold" lang="ja">
                        <Ruby text={d.title} />
                      </h4>
                    )}
                    <ul className={`list-disc pl-5 text-[15px] ${leading(d.items.map((x) => x.q))}`} lang="ja">
                      {d.items.map((it, j) => (
                        <li key={j}>
                          <Ruby text={it.q} />
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                {c.other.length > 0 && (
                  <ul className={`list-disc pl-5 text-[15px] ${leading(c.other)}`} lang="ja">
                    {c.other.map((t, i) => (
                      <li key={i}>
                        <Ruby text={t} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </details>
          )}
          {practiceHref && !reviewDrills.length && <PracticeLink href={practiceHref} />}
        </div>
      )}

      {tab === "review" && (
        <div className="space-y-4">
          <Drills drills={reviewDrills} showAll={showAll} />
          {practiceHref && <PracticeLink href={practiceHref} />}
        </div>
      )}

      {tab === "words" && <LessonCards groups={[{ title: "", words: cards }]} practice={null} sectionPractice={{}} />}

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

    </div>
  );
}
