"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { blankAnswers, gradeChoice, parseChoices } from "@/lib/grading";
import { sourceLabel, sourceQuery } from "@/lib/reviewSource";
import { playVoice, preloadAudio, Speak, vocabAudioRefs } from "@/components/Speak";
import { checkListen, listenQuestion } from "@/lib/listen";
import { ExplanationText, Ruby, WordRuby } from "@/components/Ruby";
import { hasReadings, normalizeReadings } from "@/lib/furigana";
import { UsageNote } from "@/components/UsageNote";
import { masuRuby, parseUsage, splitMasu } from "@/lib/usage";
import { speakableJa } from "@/lib/speech";
import { FORM_LABEL, FORM_RULE, GROUP_OF, checkConjugation, specialNote, type VerbForm } from "@/lib/conjugate";
import type { GradeMethod, GradeResult, KanjiItem, QuizItem, ReviewItem, ReviewSource, VerbItem, VocabItem } from "@/lib/types";
import { Icon } from "@/components/Icon";
import { charDiff } from "@/lib/diff";
import { recallQuestion, type RecallItem } from "@/lib/recall";
import { choiceQuestion, kanjiChoices, type KanjiStep } from "@/lib/choices";
import { StatusMessage } from "@/components/StatusMessage";

type Result = { item: ReviewItem; correct: boolean; answer?: string };
type Pending = { item: ReviewItem; correct: boolean; answer?: string; method?: GradeMethod; feedback?: string };
type Sync = { pending: number; failed: Pending[] };
type SavedProgress = { items: ReviewItem[]; index: number; results: Result[]; startedAt: number; savedAt: number };

const FAILED_KEY = "review-failed";

/** 不會連點誤觸：換題（或換步驟）後 0.7 秒內的「不會」不算 */
function useTapGuard(key: unknown = 0, ms = 700) {
  const t = useRef(Date.now());
  useEffect(() => {
    t.current = Date.now();
  }, [key]);
  return () => Date.now() - t.current > ms;
}

const KIND_LABEL: Record<ReviewItem["kind"], string> = { quiz: "題庫", n3: "N3 單字", grammar: "文型", vocab: "單字", verb: "動詞の形", kanji: "漢字" };

/** 動詞題的題目與正確答案（寫進作答紀錄用） */
const verbPrompt = (v: VerbItem) =>
  v.mode === "group" ? `${v.dict}（${v.reading}）是第幾類？` : `${v.dict}（${v.reading}）→ ${FORM_LABEL[v.form as VerbForm] ?? v.form}`;
const verbAnswer = (v: VerbItem) =>
  v.mode === "group" ? GROUP_OF[v.cls] : v.answer.word === v.answer.reading ? v.answer.word : `${v.answer.word}（${v.answer.reading}）`;

async function postAnswer(p: Pending) {
  const res = await fetch("/api/review/answer", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      kind: p.item.kind,
      id: p.item.id,
      correct: p.correct,
      answer: p.answer,
      method: p.method,
      feedback: p.feedback,
      ...(p.item.kind === "verb" ? { prompt: verbPrompt(p.item), reference: verbAnswer(p.item) } : {}),
    }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? res.statusText);
}

export function ReviewSession({ source }: { source: ReviewSource }) {
  const mode = source.src;
  const query = sourceQuery(source);
  const [items, setItems] = useState<ReviewItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const [sync, setSync] = useState<Sync>({ pending: 0, failed: [] });
  const [journal, setJournal] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const startedAt = useRef(Date.now());

  // 這題和下一題單字的發音檔先在背景下載（答完看解說時點喇叭就能馬上播）
  useEffect(() => {
    for (const it of items?.slice(index, index + 2) ?? []) if (it.kind === "vocab") preloadAudio(vocabAudioRefs(it));
  }, [items, index]);

  const saveKey = `review-progress:${query}`;
  const [restart, setRestart] = useState(0);

  useEffect(() => {
    // 重新整理或關掉 App 再回來：同一組條件 24 小時內沒做完的，接著上次的題目和進度
    if (!restart) {
      try {
        const saved = JSON.parse(localStorage.getItem(saveKey) ?? "null") as SavedProgress | null;
        if (saved && Date.now() - saved.savedAt < 24 * 3600_000 && saved.index < saved.items.length) {
          setItems(saved.items);
          setIndex(saved.index);
          setResults(saved.results);
          // 學習時數只算這次開啟之後（中間關掉的空白不算）
          startedAt.current = Date.now();
          return;
        }
      } catch {}
    }
    setItems(null);
    setIndex(0);
    setResults([]);
    startedAt.current = Date.now();
    fetch(`/api/review?${query}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? r.statusText);
        setItems(data.items);
      })
      .catch((e) => setLoadError(e.message));
  }, [query, saveKey, restart]);

  // 每答一題就記下進度（只存在這台裝置）；做完就清掉
  useEffect(() => {
    if (!items) return;
    try {
      if (index >= items.length) localStorage.removeItem(saveKey);
      else localStorage.setItem(saveKey, JSON.stringify({ items, index, results, startedAt: startedAt.current, savedAt: Date.now() } satisfies SavedProgress));
    } catch {}
  }, [items, index, results, saveKey]);

  // 寫回失敗的作答存在這台裝置：重新整理、關掉 App 再回來還在，可以重試
  const failedLoaded = useRef(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(FAILED_KEY) ?? "[]") as Pending[];
      if (Array.isArray(saved) && saved.length) setSync((s) => ({ ...s, failed: [...saved, ...s.failed] }));
    } catch {}
    failedLoaded.current = true;
  }, []);
  useEffect(() => {
    if (!failedLoaded.current) return;
    try {
      if (sync.failed.length) localStorage.setItem(FAILED_KEY, JSON.stringify(sync.failed));
      else localStorage.removeItem(FAILED_KEY);
    } catch {}
  }, [sync.failed]);

  const startOver = () => {
    try {
      localStorage.removeItem(saveKey);
    } catch {}
    setRestart((n) => n + 1);
  };

  // 每答一題就寫回 Notion：中途關掉 App 也不會遺失已作答的結果
  const send = useCallback((p: Pending) => {
    setSync((s) => ({ ...s, pending: s.pending + 1 }));
    postAnswer(p)
      .then(() => setSync((s) => ({ ...s, pending: s.pending - 1 })))
      .catch(() => setSync((s) => ({ pending: s.pending - 1, failed: [...s.failed, p] })));
  }, []);

  const failedRef = useRef(sync.failed);
  failedRef.current = sync.failed;
  const retryFailed = useCallback(() => {
    const failed = failedRef.current;
    if (!failed.length) return;
    failedRef.current = [];
    setSync((s) => ({ ...s, failed: [] }));
    failed.forEach(send);
  }, [send]);
  // 網路恢復就自動重送
  useEffect(() => {
    window.addEventListener("online", retryFailed);
    return () => window.removeEventListener("online", retryFailed);
  }, [retryFailed]);

  const next = (p: Pending) => {
    setResults((r) => [...r, { item: p.item, correct: p.correct, answer: p.answer }]);
    send(p);
    setIndex((i) => i + 1);
  };

  // AI 批改失敗時可以跳過：不記錄，直接下一題
  const skip = () => setIndex((i) => i + 1);

  const finished = items !== null && index >= items.length;

  useEffect(() => {
    if (!finished || journal !== "idle" || results.length === 0 || sync.pending > 0) return;
    setJournal("saving");
    const minutes = Math.round((Date.now() - startedAt.current) / 60000);
    fetch("/api/journal", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ minutes }),
    })
      .then((r) => setJournal(r.ok ? "saved" : "error"))
      .catch(() => setJournal("error"));
  }, [finished, journal, results.length, sync.pending]);

  if (loadError) return <StatusMessage tone="error" className="mt-6" title="題目讀取失敗" body={`回複習再試一次。（原因：${loadError}）`} action={{ label: "回複習", href: "/review" }} />;
  if (!items) return <p className="mt-10 text-center text-muted">讀取題目中…</p>;
  if (items.length === 0)
    return (
      <div className="mt-16 text-center">
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-ok-soft text-ok">
          <Icon name="check" size={32} stroke={2.6} />
        </div>
        <p className="mt-3 text-lg font-semibold">
          {mode === "mistakes" ? "錯題區是空的" : mode === "due" ? "今天沒有到期的題目" : "這個條件沒有題目"}
        </p>
        <p className="mt-1 text-sm text-ink-2">
          {mode === "mistakes"
            ? "答錯的題會放進來，答對一次就移出。"
            : mode === "due"
              ? "可以到「題目練習」挑一課，或看錯題區。"
              : "換個課次或題型，或把範圍改成「全部」。"}
        </p>
        <Link href={mode === "due" ? "/review/questions" : "/review"} className="mx-auto mt-5 flex h-12 max-w-60 items-center justify-center rounded-[14px] border border-line bg-card text-[15px] font-semibold">
          {mode === "due" ? "題目練習" : "回複習"}
        </Link>
      </div>
    );

  const syncBar = (
    <div className="flex h-5 items-center gap-2 text-xs text-muted">
      {sync.pending > 0 && <span>同步中 {sync.pending}…</span>}
      {sync.failed.length > 0 && (
        <button type="button" onClick={retryFailed} className="text-bad underline">
          {sync.failed.length} 題沒寫進 Notion，點這裡重試
        </button>
      )}
    </div>
  );

  if (finished) {
    const right = results.filter((r) => r.correct).length;
    const wrong = results.filter((r) => !r.correct);
    return (
      <div className="mt-6">
        <h1 className="text-[28px] leading-[34px] font-bold">{sourceLabel(source)}・完成</h1>
        <p className="mt-2 text-4xl font-bold">
          {right}/{results.length}
          <span className="ml-2 text-lg font-normal text-muted">{Math.round((right / results.length) * 100)}%</span>
        </p>
        {syncBar}
        <p className="mt-1 text-sm text-muted">
          {journal === "saving" && "寫入 Journal…"}
          {journal === "saved" && "已勾選 Journal 的 🇯🇵 Class Review，並加上學習時數"}
          {journal === "error" && "Journal 寫入失敗（複習結果已寫回）"}
        </p>
        {wrong.length > 0 && (
          <section className="mt-6">
            <h2 className="font-semibold">答錯的 {wrong.length} 題（已放進錯題區）</h2>
            <ul className="mt-2 space-y-2">
              {wrong.map(({ item, answer }) => (
                <li key={item.id} className="rounded-xl border border-line bg-card px-3 py-2 text-sm">
                  <span className="mr-2 text-xs text-muted">{KIND_LABEL[item.kind]}</span>
                  {item.kind === "quiz" && (
                    <>
                      <span className={hasReadings(item.prompt) ? "leading-[2.2]" : ""} lang="ja"><Ruby text={item.prompt} /></span>
                      {answer && <span className="block text-bad" lang="ja">✗ {answer}</span>}
                      <span className={`block text-ok ${hasReadings(normalizeReadings(item.answer)) ? "pt-1 leading-[2.2]" : ""}`} lang="ja">✓ <Ruby text={normalizeReadings(item.answer)} /></span>
                    </>
                  )}
                  {item.kind === "n3" && (
                    <span className="leading-[2.2]">
                      <span lang="ja"><WordRuby word={item.word} reading={item.reading} /></span> {item.meaning}
                    </span>
                  )}
                  {item.kind === "grammar" && `${item.pattern}：${item.meaning}`}
                  {item.kind === "vocab" && (
                    <span className="leading-[2.2]">
                      <span lang="ja"><WordRuby word={item.word} reading={item.reading} /></span> {item.meaning}
                    </span>
                  )}
                  {item.kind === "kanji" && `${item.kanji}　${[item.on, item.kun].filter(Boolean).join("／")}　${item.meaning}`}
                  {item.kind === "verb" && (
                    <>
                      <span className="leading-[2.2]" lang="ja">
                        <WordRuby word={item.dict} reading={item.reading} />
                        {item.mode === "group" ? "是第幾類？" : ` → ${FORM_LABEL[item.form as VerbForm] ?? item.form}`}
                      </span>
                      {answer && <span className="block text-bad" lang="ja">✗ {answer}</span>}
                      <span className="block pt-1 leading-[2.2] text-ok" lang="ja">
                        ✓ {item.mode === "group" ? GROUP_OF[item.cls] : <WordRuby word={item.answer.word} reading={item.answer.reading} />}
                      </span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="mt-8 grid grid-cols-2 gap-3">
          <Link href="/mistakes" className="rounded-2xl border border-line py-3 text-center font-semibold">
            錯題區
          </Link>
          <Link href="/review" className="rounded-2xl bg-accent py-3 text-center font-semibold text-on-accent">
            回複習
          </Link>
        </div>
      </div>
    );
  }

  const item = items[index];
  // 漢字：每個例詞考讀音、最後考意思的一串選擇題（做不出來就照舊填空給 AI 批改）
  const kanjiSteps = item.kind === "kanji" ? kanjiChoices(item, items.filter((i): i is KanjiItem => i.kind === "kanji")) : [];
  return (
    <div className="mt-2 flex min-h-[calc(100dvh-9rem)] flex-col">
      <div className="flex items-center justify-between gap-3 text-sm text-muted">
        <span className="min-w-0">
          {mode !== "due" && sourceLabel(source)}
          {mode === "due" && KIND_LABEL[item.kind]}
          {item.kind === "quiz" && item.qtype && !("qtype" in source && source.qtype) && `・${item.qtype}`}
          {item.kind === "n3" && `・${item.source === "due" ? "到期複習" : "今日新字"}`}
          {mode === "due" && item.kind === "vocab" && item.lesson && `・${item.lesson}`}
        </span>
        <span className="flex shrink-0 items-center gap-3 whitespace-nowrap">
          {index > 0 && (
            <button type="button" onClick={startOver} className="text-xs underline">
              重新出題
            </button>
          )}
          {index + 1} / {items.length}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
        <div className="h-full bg-accent transition-all" style={{ width: `${(index / items.length) * 100}%` }} />
      </div>
      {syncBar}
      {item.kind === "quiz" ? (
        <QuizCard key={item.id} item={item} onDone={next} onSkip={skip} />
      ) : item.kind === "verb" ? (
        <VerbCard key={item.id} item={item} onDone={next} />
      ) : item.kind === "kanji" && kanjiSteps.length > 0 ? (
        <KanjiChoiceCard key={item.id} item={item} steps={kanjiSteps} onDone={next} />
      ) : source.src === "vocab" && source.qmode === "listen" && item.kind === "vocab" ? (
        <ListenCard key={item.id} item={item} index={index} onDone={next} onSkip={skip} />
      ) : (
        <RecallCard key={item.id} item={item} asChoice={source.src === "vocab" && source.qmode !== "fill"} pool={items.filter((i): i is RecallItem => i.kind === "vocab" || i.kind === "n3")} onDone={next} onSkip={skip} />
      )}
    </div>
  );
}

// ── 題庫題：寫答案 → 自動比對／AI 批改 → 看結果（可改判）────────────────

function QuizCard({ item, onDone, onSkip }: { item: QuizItem; onDone: (p: Pending) => void; onSkip: () => void }) {
  const [draft, setDraft] = useState("");
  const [grading, setGrading] = useState(false);
  const [result, setResult] = useState<GradeResult | null>(null);
  const [override, setOverride] = useState<boolean | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const choices = parseChoices(item.prompt);
  // 哪些選項是正確的（正確答案對不到任何選項時為 null，交給伺服器／AI）
  const correctKeys = choices
    ? choices.options.every((o) => gradeChoice(o, choices.options, item.answer) !== null)
      ? choices.options.filter((o) => gradeChoice(o, choices.options, item.answer)).map((o) => o.key)
      : null
    : null;

  const pick = (key: string) => {
    const o = choices!.options.find((x) => x.key === key)!;
    setPicked(key);
    setDraft(`${o.key} ${o.text}`);
    if (correctKeys) {
      // 選擇題能直接判定就不用打 API
      setResult({ correct: correctKeys.includes(key), method: "自動比對", feedback: "", suggestion: "" });
    } else void grade(`${o.key} ${o.text}`, key);
  };

  // 多個空格共用一組選項（本を（①）…消しゴムを（②）… a 貸します b 借ります）：每格各選一個，全選完才批改
  const blanks = choices?.blanks ?? [];
  const blankKey = choices && blanks.length ? blankAnswers(blanks, choices.options, item.answer) : null;
  const [blankPicks, setBlankPicks] = useState<Record<string, string>>({});
  const pickBlank = (b: string, key: string) => {
    const next = { ...blankPicks, [b]: key };
    setBlankPicks(next);
    if (!blanks.every((x) => next[x])) return;
    const text = blanks
      .map((x) => {
        const o = choices!.options.find((y) => y.key === next[x])!;
        return `${x} ${o.key} ${o.text}`;
      })
      .join("　");
    setDraft(text);
    if (blankKey) setResult({ correct: blanks.every((x) => next[x] === blankKey[x]), method: "自動比對", feedback: "", suggestion: "" });
    else void grade(text);
  };

  const grade = async (answer = draft, choice?: string) => {
    setGrading(true);
    try {
      const r = await fetch("/api/review/grade", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: item.id, answer, choice }),
      });
      setResult(r.ok ? await r.json() : { correct: null, method: "自評", feedback: "", suggestion: "", error: `批改 API 回應 ${r.status}` });
    } catch (e) {
      setResult({ correct: null, method: "自評", feedback: "", suggestion: "", error: e instanceof Error ? e.message : "網路錯誤" });
    } finally {
      setGrading(false);
    }
  };

  const tapOk = useTapGuard();
  const giveUp = () => tapOk() && setResult({ correct: false, method: "自評", feedback: "", suggestion: "" });

  const finalCorrect = override ?? result?.correct ?? null;
  const finish = (correct: boolean) =>
    onDone({
      item,
      correct,
      answer: draft.trim() || undefined,
      method: override !== null ? "自評" : (result?.method ?? "自評"),
      feedback: result?.feedback || undefined,
    });

  // 自動比對判對（寫的和正解一樣）：0.6 秒後自動下一題，不用再按；有解析的題目要留時間看，等按「下一題」
  const autoNext = result?.method === "自動比對" && result.correct === true && !choices && override === null && !item.explanation;
  const finishRef = useRef(finish);
  finishRef.current = finish;
  useEffect(() => {
    if (!autoNext) return;
    const t = setTimeout(() => finishRef.current(true), 600);
    return () => clearTimeout(t);
  }, [autoNext]);
  // 選擇題：點完先看對錯，0.8 秒後才出現「下一題」，避免連點跳過
  const [nextReady, setNextReady] = useState(false);
  useEffect(() => {
    if (!result) return;
    const t = setTimeout(() => setNextReady(true), 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  return (
    <>
      <article className="card mt-2 flex-1 rounded-3xl p-5">
        <p className={`text-xl whitespace-pre-wrap ${hasReadings(choices ? choices.stem : item.prompt) ? "leading-[2.2]" : "leading-relaxed"}`} lang="ja">
          <Ruby text={choices ? choices.stem : item.prompt} />
        </p>
        {choices?.hint && (
          <p className="mt-1 text-sm text-muted" lang="ja">
            （<Ruby text={choices.hint} />）
          </p>
        )}
        {choices && blanks.length > 0 && (
          <div className="mt-4 space-y-3">
            {blanks.map((b) => (
              <div key={b} className="flex items-center gap-3">
                <span className="w-6 text-lg text-muted">{b}</span>
                <div className="grid flex-1 grid-cols-2 gap-2">
                  {choices.options.map((o) => {
                    const chosen = blankPicks[b] === o.key;
                    const isCorrect = result && blankKey?.[b] === o.key;
                    const isWrongPick = result && chosen && !isCorrect;
                    return (
                      <button
                        key={o.key}
                        type="button"
                        disabled={Boolean(result) || grading}
                        onClick={() => pickBlank(b, o.key)}
                        className={`flex items-center gap-1.5 rounded-2xl border-2 px-3 py-3 text-left text-base ${
                          isCorrect ? "border-ok bg-ok-soft" : isWrongPick ? "border-bad bg-bad-soft" : chosen ? "border-accent" : "border-line"
                        }`}
                        lang="ja"
                      >
                        <span className="text-muted">{o.key}</span>
                        <span className="flex-1 whitespace-nowrap">{o.text}</span>
                        {isCorrect && <span className="text-ok">✓</span>}
                        {isWrongPick && <span className="text-bad">✗</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
        {choices && blanks.length === 0 && (
          <div className="mt-4 grid gap-2">
            {choices.options.map((o) => {
              const isCorrect = result && correctKeys?.includes(o.key);
              const isWrongPick = result && picked === o.key && !isCorrect;
              return (
                <button
                  key={o.key}
                  type="button"
                  disabled={Boolean(result) || grading}
                  onClick={() => pick(o.key)}
                  className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left text-lg ${
                    isCorrect ? "border-ok bg-ok-soft" : isWrongPick ? "border-bad bg-bad-soft" : picked === o.key ? "border-accent" : "border-line"
                  }`}
                  lang="ja"
                >
                  <span className="text-muted">{o.key}</span>
                  <span className="flex-1">{o.text}</span>
                  {isCorrect && <span className="text-ok">✓</span>}
                  {isWrongPick && <span className="text-bad">✗</span>}
                </button>
              );
            })}
          </div>
        )}

        {choices ? null : !result ? (
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="寫下你的答案"
            rows={3}
            lang="ja"
            autoFocus
            className="mt-4 w-full rounded-xl border border-line bg-bg p-3 text-base outline-none focus:border-accent"
          />
        ) : null}
        {result && <GradeResultView result={result} answer={choices ? "" : draft.trim()} finalCorrect={finalCorrect} overridden={override !== null} />}
      </article>

      {result && (
        <section className="card mt-3 space-y-2 rounded-[20px] px-[18px] py-4">
          <div className="label">正確答案</div>
          {/* 「漢字（かな）」顯示成漢字上方的小字讀音 */}
          <p className={`text-lg font-bold ${hasReadings(normalizeReadings(item.answer)) ? "leading-[2.2]" : "leading-relaxed"}`} lang="ja">
            <Ruby text={normalizeReadings(item.answer)} />
          </p>
          {item.explanation && (
            <>
              <div className="label pt-1">解析</div>
              <p className={`text-[15px] whitespace-pre-wrap text-ink-2 ${hasReadings(item.explanation) ? "pt-1.5 leading-[2.3]" : "leading-relaxed"}`}>
                <ExplanationText text={item.explanation} />
              </p>
            </>
          )}
        </section>
      )}
      {result && result.correct !== null && (
        <Overrule
          key={item.id}
          aiSays={result.correct}
          onChange={setOverride}
        />
      )}

      {/* 答完後按鈕排在解析下面，不再浮在上面蓋住內容 */}
      <div className="sticky bottom-24 z-10 mt-4">
        {!result && choices ? (
          <button type="button" onClick={giveUp} disabled={grading} className="w-full rounded-2xl border border-line py-4 font-semibold text-muted">
            {grading ? "批改中…" : "不會"}
          </button>
        ) : !result ? (
          <div className="grid grid-cols-[1fr_2fr] gap-3">
            <button type="button" onClick={giveUp} disabled={grading} className="rounded-2xl border border-line py-4 font-semibold text-muted">
              不會
            </button>
            <button
              type="button"
              onClick={() => grade()}
              disabled={!draft.trim() || grading}
              className="btn-primary disabled:opacity-40"
            >
              {grading ? "批改中…" : "送出批改"}
            </button>
          </div>
        ) : finalCorrect === null ? (
          <button
            type="button"
            onClick={() => {
              setResult(null);
              void grade(draft, picked ?? undefined);
            }}
            disabled={grading}
            className="btn-primary w-full"
          >
            {grading ? "批改中…" : "重新批改"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => finish(finalCorrect)}
            className={`btn-primary w-full transition-opacity ${!nextReady && !autoNext ? "pointer-events-none opacity-0" : ""}`}
            aria-hidden={!nextReady && !autoNext ? true : undefined}
          >
            {autoNext ? "答對了，下一題…" : "下一題"}
          </button>
        )}
        {result && finalCorrect === null && <AiFailed error={result.error} onSkip={onSkip} />}
      </div>
    </>
  );
}

// ── 聽寫：聽發音檔寫假名（單字／例句填空輪流）→ 直接比對 → 結果寫回單字庫 ─────

function ListenCard({ item, index, onDone, onSkip }: { item: VocabItem; index: number; onDone: (p: Pending) => void; onSkip: () => void }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const q = useMemo(() => listenQuestion(item, index), [item.id]);
  const [draft, setDraft] = useState("");
  const [result, setResult] = useState<GradeResult | null>(null);
  const [override, setOverride] = useState<boolean | null>(null);
  const tapOk = useTapGuard();
  const play = (rate = 1, fallback = true) => q && playVoice(q.audio, q.say, rate, fallback);
  // 一出題就播一次（瀏覽器擋自動播放就等使用者按）
  useEffect(() => {
    preloadAudio([q?.audio]);
    play(1, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);

  if (!q)
    return (
      <article className="card mt-2 rounded-3xl p-5 text-center">
        <p className="text-muted">這個字的發音檔失效了，沒辦法出聽寫。</p>
        <button type="button" onClick={onSkip} className="mt-4 w-full rounded-2xl border border-line py-3 font-semibold text-muted">
          跳過
        </button>
      </article>
    );

  const submit = () => draft.trim() && setResult({ correct: checkListen(q, draft), method: "自動比對", feedback: "", suggestion: q.answer });
  const giveUp = () => tapOk() && setResult({ correct: false, method: "自評", feedback: "", suggestion: q.answer });
  const finalCorrect = override ?? result?.correct ?? null;
  const finish = (correct: boolean) =>
    onDone({
      item,
      correct,
      answer: draft.trim() || undefined,
      method: override !== null ? "自評" : (result?.method ?? "自動比對"),
      feedback: q.type === "word" ? "聽寫：單字" : "聽寫：例句填空",
    });
  const ex = q.type === "blank" ? item.examples.find((e) => e.audio === q.audio) : undefined;

  return (
    <>
      <article className="card mt-2 flex-1 rounded-3xl p-5">
        <p className="text-center text-sm text-muted">{q.type === "word" ? "聽單字，寫出假名" : "聽例句，填入空格的假名"}</p>
        <div className="mt-4 flex justify-center gap-3">
          <button type="button" onClick={() => play()} className="btn-primary flex items-center gap-2 px-6" aria-label="播放">
            <Icon name="speaker" stroke={2} />
            播放
          </button>
          <button type="button" onClick={() => play(0.7)} className="rounded-2xl border border-line px-5 font-semibold text-muted">
            慢速
          </button>
        </div>
        {q.type === "blank" &&
          (result && ex ? (
            <p className="mt-6 text-xl leading-[2.2]" lang="ja">
              <Ruby text={ex.ja} word={item.word} />
            </p>
          ) : (
            <p className="mt-6 text-xl leading-[2.2]" lang="ja">
              <Ruby text={q.before.map((p) => (p.rt ? `${p.text}（${p.rt}）` : p.text)).join("")} />
              <span className="mx-1 inline-block min-w-[4em] border-b-2 border-accent text-center text-accent">（　）</span>
              <Ruby text={q.after.map((p) => (p.rt ? `${p.text}（${p.rt}）` : p.text)).join("")} />
            </p>
          ))}
        {!result ? (
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) submit();
            }}
            placeholder="用假名寫"
            lang="ja"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="mt-6 w-full rounded-xl border border-line bg-bg p-3 text-center text-2xl outline-none focus:border-accent"
          />
        ) : (
          <>
            <GradeResultView result={result} answer={draft.trim()} finalCorrect={finalCorrect} overridden={override !== null} />
            <div className="mt-4 border-t border-line pt-3 text-center">
              <p className="text-3xl font-bold" lang="ja">
                {item.word}
              </p>
              <p className="mt-1 text-muted" lang="ja">
                {item.reading}
              </p>
              <p className="mt-1">{item.meaning}</p>
              {ex?.zh && <p className="mt-2 text-sm text-muted">{ex.zh}</p>}
            </div>
          </>
        )}
      </article>
      {result && result.method !== "自評" && <Overrule key={item.id} aiSays={result.correct!} onChange={setOverride} />}

      <div className="sticky bottom-24 z-10 mt-4">
        {!result ? (
          <div className="grid grid-cols-[1fr_2fr] gap-3">
            <button type="button" onClick={giveUp} className="rounded-2xl border border-line py-4 font-semibold text-muted">
              不會
            </button>
            <button type="button" onClick={submit} disabled={!draft.trim()} className="btn-primary disabled:opacity-40">
              對答案
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => finish(finalCorrect ?? false)} className="btn-primary w-full">
            下一題
          </button>
        )}
      </div>
    </>
  );
}

/** 答完之後的單字／漢字／文型資料 */
function RecallDetail({ item }: { item: RecallItem }) {
  return item.kind === "kanji" ? (
    <KanjiDetail item={item} />
  ) : item.kind === "vocab" ? (
    <VocabDetail item={item} />
  ) : item.kind === "n3" ? (
    <div className="space-y-2 text-center">
      <p className="flex items-center justify-center gap-1 text-2xl" lang="ja">
        {item.reading}
        <Speak text={speakableJa(item.reading, item.word)} />
      </p>
      <p className="text-xl font-semibold">{item.meaning}</p>
      <p className="text-sm text-muted">{[item.pos, item.level, item.status].filter(Boolean).join("・")}</p>
      {item.note && (
        <p className="text-sm whitespace-pre-wrap text-muted" lang="ja">
          <Ruby text={item.note} />
        </p>
      )}
    </div>
  ) : (
    <div className="space-y-2">
      <p className="text-lg font-semibold">{item.meaning}</p>
      {item.connection && (
        <p className="text-sm text-muted">
          接續：<span lang="ja"><Ruby text={item.connection} /></span>
        </p>
      )}
      {item.confusable && (
        <p className="text-sm text-muted">
          易混淆：<span lang="ja"><Ruby text={item.confusable} /></span>
        </p>
      )}
    </div>
  );
}

// ── 單字・漢字・N3・文型：寫答案 → AI 批改（單字練習可選「選擇題」回合）─────────

function RecallCard({ item, asChoice, pool, onDone, onSkip }: { item: RecallItem; asChoice: boolean; pool: RecallItem[]; onDone: (p: Pending) => void; onSkip: () => void }) {
  const q = recallQuestion(item);
  // 選擇題回合：漢字詞選讀音、假名／英文選中文意思（直接比對、不用 AI）；做不出四個選項就改填空
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const choice = useMemo(() => (asChoice ? choiceQuestion(item, pool) : null), [item.id]);
  const [draft, setDraft] = useState("");
  const [grading, setGrading] = useState(false);
  const [result, setResult] = useState<GradeResult | null>(null);
  const [override, setOverride] = useState<boolean | null>(null);

  const grade = async () => {
    setGrading(true);
    try {
      const r = await fetch("/api/review/grade", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: item.id, answer: draft.trim(), recall: { question: q.question, reference: q.reference } }),
      });
      setResult(r.ok ? await r.json() : { correct: null, method: "AI", feedback: "", suggestion: "", error: `批改 API 回應 ${r.status}` });
    } catch (e) {
      setResult({ correct: null, method: "AI", feedback: "", suggestion: "", error: e instanceof Error ? e.message : "網路錯誤" });
    } finally {
      setGrading(false);
    }
  };
  const tapOk = useTapGuard();
  const giveUp = () => tapOk() && setResult({ correct: false, method: "自評", feedback: "", suggestion: "" });
  const pick = (o: string) => {
    setDraft(o);
    setResult({ correct: o === choice!.answer, method: "自動比對", feedback: "", suggestion: "" });
  };
  const finalCorrect = override ?? result?.correct ?? null;
  const failed = result !== null && result.correct === null;
  const finish = (correct: boolean) =>
    onDone({ item, correct, answer: draft.trim() || undefined, method: override !== null ? "自評" : (result?.method ?? "AI"), feedback: result?.feedback || undefined });

  return (
    <>
      <article className="card mt-2 flex-1 rounded-3xl p-5">
        <p className={`pt-4 text-center font-bold ${item.kind === "grammar" ? "text-3xl" : "text-5xl"}`} lang={q.cueLang}>
          {q.cue}
        </p>
        <p className="mt-3 mb-1 text-center text-sm text-muted">{choice ? choice.ask : q.ask}</p>
        {choice ? (
          <div className="mt-4 grid gap-2">
            {choice.options.map((o) => {
              const right = result && o === choice.answer;
              const wrongPick = result && o === draft && !right;
              return (
                <button
                  key={o}
                  type="button"
                  disabled={Boolean(result)}
                  onClick={() => pick(o)}
                  className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left text-lg ${right ? "border-ok bg-ok-soft" : wrongPick ? "border-bad bg-bad-soft" : "border-line"}`}
                  lang={choice.lang === "ja" ? "ja" : "zh-Hant"}
                >
                  <span className="flex-1">{o}</span>
                  {right && <span className="text-ok">✓</span>}
                  {wrongPick && <span className="text-bad">✗</span>}
                </button>
              );
            })}
          </div>
        ) : null}
        {choice && result ? (
          <div className="mt-4 border-t border-line pt-4">
            {choice.note && <p className="mb-3 text-sm text-muted" lang="ja">{choice.note}</p>}
            <RecallDetail item={item} />
          </div>
        ) : choice ? null : !result || failed ? (
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && draft.trim() && !grading && void grade()}
            placeholder={q.placeholder}
            autoFocus
            enterKeyHint="send"
            className="mt-3 w-full rounded-xl border border-line bg-bg p-3 text-lg outline-none focus:border-accent"
          />
        ) : (
          <>
            <GradeResultView result={result} answer={draft.trim()} finalCorrect={finalCorrect} overridden={override !== null} />
            <div className="mt-4 border-t border-line pt-4">
              <RecallDetail item={item} />
            </div>
          </>
        )}
      </article>
      {result && result.correct !== null && !choice && <Overrule key={item.id} aiSays={result.correct} onChange={setOverride} />}

      <div className="sticky bottom-24 z-10 mt-4">
        {choice && !result ? (
          <button type="button" onClick={giveUp} className="w-full rounded-2xl border border-line py-4 font-semibold text-muted">
            不會
          </button>
        ) : !result || failed ? (
          <div className="grid grid-cols-[1fr_2fr] gap-3">
            <button type="button" onClick={giveUp} disabled={grading} className="rounded-2xl border border-line py-4 font-semibold text-muted">
              不會
            </button>
            <button type="button" onClick={() => void grade()} disabled={!draft.trim() || grading} className="btn-primary disabled:opacity-40">
              {grading ? "批改中…" : failed ? "重新批改" : "送出批改"}
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => finish(finalCorrect!)} className="btn-primary w-full">
            下一題
          </button>
        )}
        {failed && <AiFailed error={result.error} onSkip={onSkip} />}
      </div>
    </>
  );
}

// ── 漢字：一串選擇題（每個例詞的讀音＋意思），全部答對才算對 ───────────────

function KanjiChoiceCard({ item, steps, onDone }: { item: KanjiItem; steps: KanjiStep[]; onDone: (p: Pending) => void }) {
  const [i, setI] = useState(0);
  const [picks, setPicks] = useState<string[]>([]);
  const step = steps[i];
  const picked = picks[i];
  const answered = picked !== undefined;
  const last = i === steps.length - 1;
  const allDone = answered && last;
  const correct = steps.every((s, k) => picks[k] === s.answer);
  const tapOk = useTapGuard(i);
  const pick = (o: string) => setPicks((p) => [...p.slice(0, i), o]);

  return (
    <>
      <article className="card mt-2 flex-1 rounded-3xl p-5">
        <p className="text-center text-sm text-muted">
          {item.kanji}・第 {i + 1} / {steps.length} 題
        </p>
        <p className="pt-3 text-center text-5xl font-bold" lang="ja">
          {step.prompt}
        </p>
        <p className="mt-3 mb-1 text-center text-sm text-muted">{step.ask}</p>
        <div className="mt-4 grid gap-2">
          {step.options.map((o) => {
            const right = answered && o === step.answer;
            const wrongPick = answered && o === picked && !right;
            return (
              <button
                key={o}
                type="button"
                disabled={answered}
                onClick={() => pick(o)}
                className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left text-lg ${right ? "border-ok bg-ok-soft" : wrongPick ? "border-bad bg-bad-soft" : "border-line"}`}
                lang={step.lang === "ja" ? "ja" : "zh-Hant"}
              >
                <span className="flex-1">{o}</span>
                {right && <span className="text-ok">✓</span>}
                {wrongPick && <span className="text-bad">✗</span>}
              </button>
            );
          })}
        </div>
        {allDone && (
          <div className="mt-4 space-y-3 border-t border-line pt-4">
            <p className={`font-bold ${correct ? "text-ok" : "text-bad"}`}>{correct ? "全部答對" : `答對 ${steps.filter((s, k) => picks[k] === s.answer).length} / ${steps.length} 題`}</p>
            <ul className="space-y-1 text-sm">
              {steps.map((s, k) => (
                <li key={k} className="flex gap-2">
                  <span className={picks[k] === s.answer ? "text-ok" : "text-bad"}>{picks[k] === s.answer ? "✓" : "✗"}</span>
                  <span className="font-semibold" lang="ja">
                    {s.prompt}
                  </span>
                  <span lang={s.lang === "ja" ? "ja" : "zh-Hant"}>{s.answer}</span>
                  {picks[k] !== s.answer && <span className="text-muted">（你選：{picks[k] || "不會"}）</span>}
                  {s.note && <span className="text-muted">（{s.note}）</span>}
                </li>
              ))}
            </ul>
            <KanjiDetail item={item} />
          </div>
        )}
      </article>

      <div className="sticky bottom-24 z-10 mt-4">
        {!answered ? (
          <button type="button" onClick={() => tapOk() && pick("")} className="w-full rounded-2xl border border-line py-4 font-semibold text-muted">
            不會
          </button>
        ) : !last ? (
          <button type="button" onClick={() => setI(i + 1)} className="btn-primary w-full">
            下一個
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onDone({ item, correct, answer: steps.map((s, k) => `${s.prompt}：${picks[k] || "不會"}`).join("／"), method: "自動比對" })}
            className="btn-primary w-full"
          >
            下一題
          </button>
        )}
      </div>
    </>
  );
}

/** AI 批改失敗：說原因，可以重新批改或跳過（這題不記錄），不改成自評 */
function AiFailed({ error, onSkip }: { error?: string; onSkip: () => void }) {
  return (
    <p className="mt-2 text-center text-xs text-muted">
      AI 批改暫時失敗，按「重新批改」再試一次
      {error && <span className="mt-0.5 block break-all text-bad">原因：{error}</span>}
      <button type="button" onClick={onSkip} className="mt-1 h-9 font-semibold text-ink-2 underline underline-offset-4">
        跳過這題（不記錄）
      </button>
    </p>
  );
}

export function KanjiDetail({ item }: { item: KanjiItem }) {
  return (
    <div className="space-y-3" lang="ja">
      <div className="grid grid-cols-[3.5rem_1fr] gap-y-1 text-sm">
        <span className="text-muted">音読み</span>
        <span className="text-base">{item.on || "—"}</span>
        <span className="text-muted">訓読み</span>
        <span className="text-base">{item.kun || "—"}</span>
        <span className="text-muted">意思</span>
        <span className="text-base" lang="zh-Hant">
          {item.meaning}
        </span>
      </div>
      {item.examples.length > 0 && (
        <ul className="divide-y divide-line rounded-xl bg-bg px-3 text-sm">
          {item.examples.map((e, i) => (
            <li key={i} className="flex items-center gap-2 py-1">
              <span className="font-semibold">{e.word}</span>
              <span className="text-muted">{e.reading}</span>
              <Speak text={speakableJa(e.reading, e.word)} audio={e.audio} />
              <span className="ml-auto text-right" lang="zh-Hant">
                {e.zh}
              </span>
            </li>
          ))}
        </ul>
      )}
      {(item.hint || item.confusable) && (
        <p className="text-xs text-muted" lang="zh-Hant">
          <Ruby text={[item.hint, item.confusable && `易混淆：${item.confusable}`].filter(Boolean).join("　")} />
        </p>
      )}
      <p className="text-xs text-muted">{[item.chapter, item.status].filter(Boolean).join("・")}</p>
    </div>
  );
}

function VocabDetail({ item }: { item: VocabItem }) {
  const lang = item.lang === "en" ? "en" : "ja";
  // 「・搭配：」「ます形：」這些標記不直接顯示：拆成一行一個搭配（同單字卡），ます形 另外放
  const { masu, rest } = splitMasu(item.usage ?? "");
  const usage = parseUsage(rest);
  return (
    <div className="space-y-3">
      <div className="text-center">
        <p className="flex items-center justify-center gap-1 text-2xl" lang={lang}>
          {item.reading}
          <Speak text={lang === "ja" ? speakableJa(item.reading, item.word) : item.word} lang={lang} audio={item.audio} />
        </p>
        <p className="text-xl font-semibold">{item.meaning || "（中文翻譯還沒補）"}</p>
        <p className="text-sm text-muted">{[item.pos, item.lesson, item.status].filter(Boolean).join("・")}</p>
        {masu && (
          <p className="mt-1 text-sm leading-loose text-muted" lang={lang}>
            ます形 <Ruby text={masuRuby(masu, item.word, item.reading)} />
          </p>
        )}
      </div>
      {usage.length > 0 && (
        <div className="space-y-1 rounded-xl bg-bg p-3 text-sm leading-loose">
          <div className="text-xs leading-normal text-muted">搭配與用法</div>
          {usage.map((u, k) =>
            u.note ? (
              <p key={k} className="text-ink-2">
                <UsageNote text={u.ja} />
              </p>
            ) : (
              <p key={k}>
                <span className="font-semibold" lang={lang}>
                  <Ruby text={u.ja} />
                </span>
                {u.zh && (
                  <span className="ml-2 text-ink-2">
                    <Ruby text={u.zh} />
                  </span>
                )}
              </p>
            ),
          )}
        </div>
      )}
    </div>
  );
}

// ── 動詞の形：寫出指定的形（或判斷類別），在手機上直接批改 ─────────────

function VerbCard({ item, onDone }: { item: VerbItem; onDone: (p: Pending) => void }) {
  const [draft, setDraft] = useState("");
  const [result, setResult] = useState<boolean | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const right = GROUP_OF[item.cls];

  const tapOk = useTapGuard();
  const check = () => setResult(checkConjugation(draft, item.answer));
  const pickGroup = (g: string) => {
    setPicked(g);
    setResult(g === right);
  };
  const finish = () =>
    onDone({ item, correct: result === true, answer: item.mode === "group" ? (picked ?? "") : draft.trim() || undefined, method: "自動比對" });

  return (
    <>
      <article className="mt-2 flex-1 rounded-3xl border border-line bg-card p-5">
        <p className="text-center text-sm text-muted">
          {item.mode === "group" ? "是第幾類動詞？" : FORM_LABEL[item.form as VerbForm]}
        </p>
        <p className="py-4 text-center text-4xl font-bold" lang="ja">
          {item.dict}
        </p>
        <p className="flex items-center justify-center gap-1 text-muted" lang="ja">
          {item.reading}
          {item.meaning && <span className="ml-1">{item.meaning}</span>}
          <Speak text={item.reading} />
        </p>

        {item.mode === "group" ? (
          <div className="mt-6 grid grid-cols-3 gap-2">
            {(["G1", "G2", "G3"] as const).map((g) => {
              const isRight = result !== null && g === right;
              const isWrongPick = result === false && g === picked;
              return (
                <button
                  key={g}
                  type="button"
                  disabled={result !== null}
                  onClick={() => pickGroup(g)}
                  className={`rounded-2xl border-2 py-4 text-lg font-semibold ${
                    isRight ? "border-ok bg-ok-soft" : isWrongPick ? "border-bad bg-bad-soft" : "border-line"
                  }`}
                >
                  {g}
                </button>
              );
            })}
          </div>
        ) : result === null ? (
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && draft.trim() && check()}
            placeholder="寫出這個形（漢字或平假名都可以）"
            lang="ja"
            autoFocus
            autoComplete="off"
            className="mt-6 w-full rounded-xl border-2 border-accent bg-bg p-3 text-center text-2xl outline-none"
          />
        ) : null}

        {result !== null && (
          <div className="mt-5 space-y-2 border-t border-line pt-4 text-center">
            <p className={`text-lg font-bold ${result ? "text-ok" : "text-bad"}`}>{result ? "✓ 正確" : "✗ 錯誤"}</p>
            {item.mode === "conj" && !result && draft.trim() && (
              <p className="text-muted" lang="ja">
                你寫的：{draft}
              </p>
            )}
            <p className="flex items-center justify-center gap-1 text-2xl font-semibold text-ok" lang="ja">
              {item.mode === "group" ? `${right}（${item.cls}）` : item.answer.word}
              {item.mode === "conj" && <Speak text={item.answer.reading} />}
            </p>
            {item.mode === "conj" && item.answer.word !== item.answer.reading && (
              <p className="text-muted" lang="ja">
                {item.answer.reading}
              </p>
            )}
            {specialNote(item, item.form as VerbForm) && (
              <p className="rounded-xl bg-due-soft px-3 py-1.5 text-sm text-due">特殊：{specialNote(item, item.form as VerbForm)}</p>
            )}
            <p className="text-left text-xs leading-relaxed text-muted" lang="ja">
              {item.mode === "group" ? "G1＝五段、G2＝一段（い段／え段＋る）、G3＝する・来る。〜る 結尾的 G1（帰る・入る・知る・走る・切る）要特別記。" : FORM_RULE[item.form as VerbForm]}
            </p>
          </div>
        )}
      </article>

      <div className="sticky bottom-24 z-10 mt-4">
        {result === null ? (
          item.mode === "conj" ? (
            <div className="grid grid-cols-[1fr_2fr] gap-3">
              <button type="button" onClick={() => tapOk() && setResult(false)} className="rounded-2xl border border-line py-4 font-semibold text-muted">
                不會
              </button>
              <button
                type="button"
                onClick={check}
                disabled={!draft.trim()}
                className="rounded-2xl bg-ink py-4 text-lg font-semibold text-bg disabled:opacity-40"
              >
                批改
              </button>
            </div>
          ) : null
        ) : (
          <button type="button" onClick={finish} className="w-full rounded-2xl bg-accent py-4 text-lg font-semibold text-on-accent">
            下一題
          </button>
        )}
      </div>
    </>
  );
}

/** 批改結果：對錯標示、AI 評語、逐字差異（你寫的／改正） */
function GradeResultView({
  result,
  answer,
  finalCorrect,
  overridden,
}: {
  result: GradeResult;
  answer: string;
  finalCorrect: boolean | null;
  overridden: boolean;
}) {
  const diff = answer && result.suggestion && !finalCorrect ? charDiff(answer, result.suggestion) : null;
  return (
    <div className="mt-4 space-y-3">
      {finalCorrect !== null && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-[15px] font-bold ${finalCorrect ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}
        >
          <span className={`grid size-[22px] place-items-center rounded-full text-xs text-card ${finalCorrect ? "bg-ok" : "bg-bad"}`}>{finalCorrect ? "✓" : "✕"}</span>
          {finalCorrect ? "正確" : "錯誤"}
          <span className="tag ml-auto bg-card text-muted">{overridden ? "已改判" : result.method === "AI" ? "AI 批改" : result.method === "自評" ? "不會" : result.method}</span>
        </div>
      )}
      {result.feedback && <p className="text-[15px] leading-relaxed">{result.feedback}</p>}
      {diff ? (
        <div className="grid grid-cols-[52px_1fr] items-baseline gap-y-2.5">
          <span className="label">你寫的</span>
          <span className="text-lg leading-relaxed" lang="ja">
            {diff.mine.map((d, i) =>
              d.op === "del" ? (
                <del key={i} className="rounded-sm bg-bad-soft text-bad decoration-2">
                  {d.text}
                </del>
              ) : (
                <span key={i}>{d.text}</span>
              ),
            )}
          </span>
          <span className="label">改正</span>
          <span className="text-lg leading-relaxed" lang="ja">
            {diff.fixed.map((d, i) =>
              d.op === "ins" ? (
                <ins key={i} className="rounded-sm bg-ok-soft text-ok underline decoration-2 underline-offset-4">
                  {d.text}
                </ins>
              ) : (
                <span key={i}>{d.text}</span>
              ),
            )}
          </span>
        </div>
      ) : (
        answer && (
          <p className="text-muted">
            你的答案：<span lang="ja">{answer}</span>
          </p>
        )
      )}
    </div>
  );
}

/** 「批改有誤？改判為對／錯」：改判後 5 秒內可以復原 */
function Overrule({ aiSays, onChange }: { aiSays: boolean; onChange: (v: boolean | null) => void }) {
  const [state, setState] = useState<"none" | "undoable" | "fixed">("none");
  useEffect(() => {
    if (state !== "undoable") return;
    const t = setTimeout(() => setState("fixed"), 5000);
    return () => clearTimeout(t);
  }, [state]);
  const to = aiSays ? "錯" : "對";
  if (state === "fixed") return <p className="mt-2 text-center text-sm text-muted">已改判為{to}</p>;
  return (
    <button
      type="button"
      onClick={() => {
        const next = state === "none";
        setState(next ? "undoable" : "none");
        onChange(next ? !aiSays : null);
      }}
      className="mx-auto mt-2 block h-11 px-3 text-sm font-semibold text-ink-2 underline underline-offset-4"
    >
      {state === "undoable" ? `已改判為${to}・復原` : `批改有誤？改判為${to}`}
    </button>
  );
}
