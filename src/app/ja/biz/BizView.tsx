"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ExplanationText, Ruby } from "@/components/Ruby";
import { Speak } from "@/components/Speak";
import { hasReadings } from "@/lib/furigana";
import { bizSpeechText, fillBlanks, isDiscussionDrill, isExampleRoleplay, isReviewDrill, lectureItems, type BizContent, type BizDrill, type BizRoleplay } from "@/lib/biz";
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

/** 對話、讀物：點標題收起／展開（對話很長） */
function SceneCard({ title, children }: { title: string | null; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="card p-4">
      {title && (
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mb-1 flex w-full items-center justify-between gap-2 text-left">
          <h4 className="text-sm font-bold text-muted" lang="ja">
            <Ruby text={title} />
          </h4>
          <span className="shrink-0 text-xs font-semibold text-accent">{open ? "收起 ▲" : "展開 ▼"}</span>
        </button>
      )}
      {open && children}
    </section>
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

function DrillItem({ q, a, note, open, onToggle }: BizDrill["items"][number] & { open: boolean; onToggle: () => void }) {
  const { parts, rest } = fillBlanks(q, a);
  const fillCls = "mx-0.5 rounded bg-accent-soft px-1 font-bold text-accent";
  return (
    <li>
      <button type="button" onClick={a ? onToggle : undefined} className={`text-left ${a ? "cursor-pointer" : "cursor-default"}`} aria-expanded={a ? open : undefined}>
        {parts.map((p, i) =>
          "text" in p ? (
            <Ruby key={i} text={p.text} />
          ) : open && p.fill ? (
            // 答案直接填進（　）［　］裡
            p.blank.startsWith("［") ? (
              <span key={i}>
                ［<span className={fillCls}><Ruby text={p.fill} /></span>］
              </span>
            ) : p.blank.startsWith("（") || p.blank.startsWith("(") ? (
              <span key={i}>
                （<span className={fillCls}><Ruby text={p.fill} /></span>）
              </span>
            ) : (
              <span key={i} className={`${fillCls} underline underline-offset-4`}>
                <Ruby text={p.fill} />
              </span>
            )
          ) : (
            <span key={i} className={a ? "text-accent" : ""}>
              <Ruby text={p.blank} />
            </span>
          ),
        )}
        {open && rest && (
          <span className={`ml-1 ${fillCls}`}>
            <Ruby text={rest} />
          </span>
        )}
      </button>
      {open && note && (
        <span className={`mt-1 block rounded-lg bg-card-2 px-3 py-2 text-sm text-ink-2 ${hasReadings(note) ? "leading-[2.4]" : "leading-relaxed"}`} lang="zh-Hant">
          <ExplanationText text={note} />
        </span>
      )}
    </li>
  );
}

/** 點題目顯示／收起這題的答案；「答案」開關一次全開 */
function DrillCard({ drill: d, showAll }: { drill: BizDrill; showAll: boolean }) {
  const [opened, setOpened] = useState<Set<number>>(new Set());
  useEffect(() => setOpened(new Set()), [showAll]);
  return (
    <section className="card p-4">
      {d.title && (
        <h3 className="mb-1 font-bold" lang="ja">
          <Ruby text={d.title} />
        </h3>
      )}
      <ol className={`space-y-1.5 text-[15px] ${leading(d.items.map((x) => x.q))}`} lang="ja">
        {d.items.map((it, j) => (
          <DrillItem
            key={j}
            {...it}
            open={showAll !== opened.has(j)}
            onToggle={() =>
              setOpened((s) => {
                const n = new Set(s);
                if (n.has(j)) n.delete(j);
                else n.add(j);
                return n;
              })
            }
          />
        ))}
      </ol>
    </section>
  );
}

/** 開關：小圓角膠囊＋滑動開關 */
function Toggle({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      className={`flex h-8 items-center gap-2 rounded-full border px-3 text-[13px] font-semibold transition-colors ${on ? "border-accent bg-accent-soft text-accent" : "border-line bg-card text-ink-2"}`}
    >
      {label}
      <span className={`relative h-4 w-7 rounded-full transition-colors ${on ? "bg-accent" : "bg-line"}`}>
        <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-all ${on ? "left-3.5" : "left-0.5"}`} />
      </span>
    </button>
  );
}

function PracticeLink({ href }: { href: string }) {
  return (
    <Link href={href} className="btn-primary flex h-12 items-center justify-center rounded-full font-bold">
      練習這課的題目
    </Link>
  );
}

/**
 * 角色卡指示：「日文｜中文」，中文跟著翻譯開關；結尾是「：」的當小標（相談したいこと：），後面的條列縮排在它底下
 */
function Prompts({ items, zh, plain = false }: { items: string[]; zh: boolean; plain?: boolean }) {
  let under = false;
  return (
    <ul className={`space-y-1.5 text-[15px] ${leading(items)}`} lang="ja">
      {items.map((t, j) => {
        const [ja, tr] = t.split("｜");
        const label = /[：:]$/.test(ja.trim());
        if (label) under = true;
        const indent = !label && under;
        return (
          <li key={j} className={label ? "pt-1 font-bold" : indent ? "ml-5 list-[circle] pl-1" : plain ? "" : "ml-5 list-disc pl-1"}>
            <Ruby text={ja} />
            {zh && tr && (
              <span className="block text-[13px] font-normal leading-snug text-muted" lang="zh-Hant">
                {tr.trim()}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function RoleCard({ r, zh, audio }: { r: BizRoleplay; zh: boolean; audio: Record<string, AudioRef> }) {
  const [shown, setShown] = useState(false);
  return (
    <section className="card space-y-2 p-4">
      {r.title && (
        <h3 className="font-bold" lang="ja">
          <Ruby text={r.title} />
        </h3>
      )}
      {r.prompts.length > 0 && <Prompts items={r.prompts} zh={zh} />}
      {r.lines.length > 0 && (
        <>
          <button type="button" onClick={() => setShown((v) => !v)} className="text-sm font-semibold text-accent">
            {shown ? "收起範例會話" : "先自己說，再看範例會話"}
          </button>
          {shown && <Lines lines={r.lines} zh={zh} audio={audio} />}
        </>
      )}
    </section>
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
  useEffect(() => setZh(localStorage.getItem(ZH_KEY) === "1"), []);
  const toggleZh = () =>
    setZh((v) => {
      localStorage.setItem(ZH_KEY, v ? "0" : "1");
      return !v;
    });
  const hasZh = [...c.scripts.flatMap((s) => s.lines), ...c.roleplays.flatMap((r) => r.lines)].some((l) => l.zh) || [...c.roleplayIntro, ...c.roleplays.flatMap((r) => r.prompts), ...c.other].some((t) => t.includes("｜"));
  const reviewDrills = c.drills.filter((d) => isReviewDrill(d) && !isDiscussionDrill(d));
  const lecture = lectureItems(c);
  const hasAnswers = c.drills.some((d) => d.items.some((it) => it.a));
  const count: Record<Tab, number> = {
    words: cards.length,
    lecture: c.goals.length + lecture.length + c.patterns.length + c.bizNotes.length,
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
      </div>

      {((hasAnswers && (tab === "lecture" || tab === "review")) || (hasZh && (tab === "lecture" || tab === "roleplay"))) && (
        <div className="mb-3 flex justify-end gap-2">
          {hasAnswers && (tab === "lecture" || tab === "review") && <Toggle label="答案" on={showAll} onClick={() => setShowAll((v) => !v)} />}
          {hasZh && (tab === "lecture" || tab === "roleplay") && <Toggle label="中文翻譯" on={zh} onClick={toggleZh} />}
        </div>
      )}

      {tab === "lecture" && (
        <div className="space-y-4">
          <List title="🎯 目標" items={c.goals} />
          {lecture.map((x, i) =>
            x.kind === "script" ? (
              <SceneCard key={i} title={x.scene.title}>
                <Lines lines={x.scene.lines} zh={zh} audio={lineAudio} />
              </SceneCard>
            ) : x.kind === "drill" ? (
              <DrillCard key={i} drill={x.drill} showAll={showAll} />
            ) : (
              <SceneCard key={i} title={x.title}>
                <div className={`space-y-2 text-[15px] ${leading(x.lines)}`} lang="ja">
                  {x.lines.map((t, j) => {
                    // 讀物每段「日文｜中文」，中文跟翻譯開關
                    const [ja, tr] = t.split("｜");
                    return (
                      <p key={j}>
                        <Ruby text={ja} />
                        {zh && tr && (
                          <span className="mt-0.5 block text-[13px] leading-snug text-muted" lang="zh-Hant">
                            {tr.trim()}
                          </span>
                        )}
                      </p>
                    );
                  })}
                </div>
              </SceneCard>
            ),
          )}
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
          {practiceHref && !reviewDrills.length && <PracticeLink href={practiceHref} />}
        </div>
      )}

      {tab === "review" && (
        <div className="space-y-4">
          {reviewDrills.map((d, i) => (
            <DrillCard key={i} drill={d} showAll={showAll} />
          ))}
          {practiceHref && <PracticeLink href={practiceHref} />}
        </div>
      )}

      {tab === "words" && <LessonCards groups={[{ title: "", words: cards }]} practice={null} sectionPractice={{}} />}

      {tab === "roleplay" && (
        <div className="space-y-4">
          {c.roleplayIntro.length > 0 && (
            <div className="rounded-xl bg-card-2 px-4 py-3">
              <Prompts items={c.roleplayIntro} zh={zh} plain />
            </div>
          )}
          {c.roleplays.map((r, i) =>
            isExampleRoleplay(r) ? (
              <SceneCard key={i} title={r.title}>
                {r.prompts.length > 0 && (
                  <ul className={`mb-3 list-disc space-y-1 pl-5 text-sm text-ink-2 ${r.prompts.some(hasReadings) ? "leading-[2.3]" : "leading-relaxed"}`} lang="zh-Hant">
                    {r.prompts.map((t, j) => (
                      <li key={j}>
                        <ExplanationText text={t} />
                      </li>
                    ))}
                  </ul>
                )}
                <Lines lines={r.lines} zh={zh} audio={lineAudio} />
              </SceneCard>
            ) : (
              <RoleCard key={i} r={r} zh={zh} audio={lineAudio} />
            ),
          )}
        </div>
      )}

    </div>
  );
}
