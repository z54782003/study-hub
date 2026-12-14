"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { Icon } from "@/components/Icon";
import { Ruby } from "@/components/Ruby";
import type { AudioBook, AudioRow, Track, TranscriptPart } from "@/lib/lessonAudio";
import { isSeparator, phrases, trackLines, type Cue } from "@/lib/lessonTiming";

/** cues＝這軌每句的秒數（跟 trackLines 一一對應；沒對到時間的是 null） */
type Row = AudioRow & { url: string | null; cues: (Cue | null)[] };

type Scene = TranscriptPart["scenes"][number];

/** 課文寫了「漢字（かな）」就要留讀音的行距 */
const hasRuby = (lines: Scene["lines"]) => lines.some((l) => /[一-龯々〆ヶ][（(][ぁ-ゖァ-ヺー]+[）)]/.test(`${l.speaker ?? ""}${l.text}`));

/** 中文翻譯開關（記在這台裝置） */
const ZhContext = createContext(false);
const ZH_KEY = "lesson-audio-zh";

const Zh = ({ text }: { text?: string }) => {
  const show = useContext(ZhContext);
  return show && text ? (
    <span className="block text-[13px] leading-snug text-muted" lang="zh-Hant">
      {text}
    </span>
  ) : null;
};

/** 逐段播放：這段課文每一小段的秒數（lineUnits 的順序）、正在播哪段、點了播哪段（i＝整軌第幾段）；base＝這段課文從第幾段起算 */
type Play = { cues: (Cue | null)[]; active: number; onPlay: (i: number) => void; base?: number };

/** 這一行拆成幾小段（跟 lineUnits 一樣） */
const unitsOf = (l: Scene["lines"][number]) => (isSeparator(l) ? [l.text] : phrases(l.text));

/** 一段課文：「人名　台詞」；「漢字（かな）」顯示成振假名；開了中文就在每句下面加翻譯。
 *  台詞按標點分成小段，有秒數的小段可以點，點了只播那一段；正在播的那段上底色 */
function Lines({ lines, play }: { lines: Scene["lines"]; play?: Play }) {
  let k = play?.base ?? 0;
  return (
    <div className={`text-[15px] ${hasRuby(lines) ? "space-y-0.5 leading-[2.3]" : "space-y-1.5 leading-relaxed"}`}>
      {lines.map((l, j) => {
        const units = unitsOf(l);
        const first = k;
        k += units.length;
        const text = (
          <span>
            {units.map((u, m) => {
              const i = first + m;
              if (!play?.cues[i]) return <Ruby key={m} text={u} />;
              return (
                <span
                  key={m}
                  role="button"
                  tabIndex={0}
                  onClick={() => play.onPlay(i)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      play.onPlay(i);
                    }
                  }}
                  aria-current={play.active === i || undefined}
                  className={`cursor-pointer rounded-md [box-decoration-break:clone] ${play.active === i ? "bg-accent-soft" : "active:bg-card-2"}`}
                >
                  <Ruby text={u} />
                </span>
              );
            })}
            <Zh text={l.zh} />
          </span>
        );
        return (
          <p key={j} className={l.speaker ? "grid grid-cols-[auto_1fr] gap-x-2" : l.text === "⋮" || l.text === "＊＊＊" ? "pl-[4.2em] text-muted" : ""}>
            {l.speaker && (
              <span className="min-w-[3.5em] text-[13px] font-bold text-accent">
                <Ruby text={l.speaker} />
              </span>
            )}
            {text}
          </p>
        );
      })}
    </div>
  );
}

/** 課文全文：場面標題＋台詞 */
function Transcript({ part, play }: { part: TranscriptPart; play?: Play }) {
  // 逐段的秒數是整軌連續編號，每個場面從前面場面的段數接著算
  const bases = part.scenes.map((_, i) => part.scenes.slice(0, i).reduce((n, s) => n + s.lines.reduce((m, l) => m + unitsOf(l).length, 0), 0));
  return (
    <div className="space-y-3" lang="ja">
      {part.scenes.map((s, i) => (
        <section key={i}>
          {s.title && <h4 className="mb-1 text-xs font-bold text-muted">{s.title}</h4>}
          <Lines lines={s.lines} play={play && { ...play, base: bases[i] }} />
        </section>
      ))}
    </div>
  );
}

/** 有逐句秒數時提示可以點 */
const TapHint = ({ t }: { t?: Row }) =>
  t?.cues.some(Boolean) ? <p className="mb-2 text-xs text-muted">點一小段只播那一段</p> : null;

/** 文字預設收起來，想看再點開 */
function Reveal({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details className="group border-t border-line px-4 py-2.5">
      <summary className="cursor-pointer list-none text-[13px] font-semibold text-accent">
        <span className="group-open:hidden">{label} ▾</span>
        <span className="hidden group-open:inline">收起 ▴</span>
      </summary>
      <div className="pt-2" lang="ja">
        {children}
      </div>
    </details>
  );
}

function TrackRow({ t, active, onPick }: { t: Row; active: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      disabled={!t.url}
      onClick={onPick}
      aria-current={active || undefined}
      className={`flex min-h-12 w-full items-center gap-3 px-4 text-left disabled:opacity-50 ${active ? "bg-accent-soft" : ""}`}
    >
      <span className={`grid size-8 shrink-0 place-items-center rounded-full ${active ? "bg-accent text-on-accent" : "bg-card-2 text-ink-2"}`}>
        <Icon name="play" size={14} stroke={0} className="fill-current" />
      </span>
      <span className="min-w-0 flex-1 text-[15px] font-semibold" lang="ja">
        {t.label}
      </span>
      {!t.url && <span className="shrink-0 text-xs text-muted">沒有檔案</span>}
    </button>
  );
}

/** 分頁：全文／每個 ST 的チャレンジ、やってみよう（初中級 2 個 ST、初級 3 個）／話読聞書 */
type Tab = string;
const tabsFor = (stCount: number): { id: Tab; label: string }[] => [
  { id: "full", label: "全文" },
  ...Array.from({ length: stCount }, (_, i) => [
    { id: `st${i + 1}`, label: `ST${i + 1} チャレンジ` },
    { id: `st${i + 1}task`, label: `ST${i + 1} やってみよう` },
  ]).flat(),
  { id: "read", label: "話読聞書" },
];
const inTab = (t: Track, tab: Tab) =>
  tab === "full" ? t.kind === "full" : tab === "read" ? t.kind === "read" || t.kind === "story" : `st${t.st}${t.kind === "task" ? "task" : ""}` === tab;

export function LessonAudioView({ tracks, transcript, st, book }: { tracks: Row[]; transcript: TranscriptPart[]; st: string[]; book: AudioBook }) {
  const [current, setCurrent] = useState<string | null>(null);
  // 逐句播放：哪一軌的哪一句（n 每點一次加一，同一句再點也會重播）
  const [seg, setSeg] = useState<{ id: string; i: number; start: number; end: number; n: number } | null>(null);
  const [time, setTime] = useState(0);
  // 一次看一段：全文／ST1 チャレンジ／ST1 やってみよう／ST2 チャレンジ／ST2 やってみよう／話読聞書
  const [tab, setTab] = useState<Tab>("full");
  const [zh, setZh] = useState(false);
  useEffect(() => setZh(localStorage.getItem(ZH_KEY) === "1"), []);
  const hasZh = transcript.some((p) => p.scenes.some((s) => s.lines.some((l) => l.zh)));
  const toggleZh = () => {
    localStorage.setItem(ZH_KEY, zh ? "0" : "1");
    setZh(!zh);
  };
  const playing = tracks.find((t) => t.id === current);
  const row = (t: Row) => (
    <TrackRow
      key={t.id}
      t={t}
      active={t.id === current}
      onPick={() => {
        if (t.id !== current) setSeg(null);
        setCurrent(t.id);
      }}
    />
  );
  /** 這軌的逐句播放設定：正在播這軌時標出播到哪句 */
  const playOf = (t: Row | undefined): Play | undefined => {
    if (!t?.url || !t.cues.some(Boolean)) return undefined;
    // 剛點的那段播完停下時，時間剛好是下一段的開頭：還在那段範圍內就標那段
    const picked = seg && seg.id === t.id && t.id === current && time >= seg.start - 0.05 && time <= seg.end + 0.05 ? seg.i : -1;
    const active = t.id !== current ? -1 : picked >= 0 ? picked : t.cues.findIndex((c) => c && time >= c.start && time < c.end);
    return {
      cues: t.cues,
      active,
      onPlay: (i) => {
        const c = t.cues[i];
        if (!c) return;
        if (t.id !== current) setTime(c.start);
        setCurrent(t.id);
        setSeg((s) => ({ id: t.id, i, start: c.start, end: c.end, n: (s?.n ?? 0) + 1 }));
      },
    };
  };
  const part = (name: string) => transcript.find((p) => p.heading.includes(name));
  const full = tracks.filter((t) => t.kind === "full");
  const read = tracks.filter((t) => t.kind === "read");
  const storyRow = tracks.find((t) => t.kind === "story");
  const listen = part("聞いて");
  const story = part("話読聞書");
  // チャレンジ／やってみよう各音檔的スクリプト（課本索引「## 音檔スクリプト」底下，一軌好幾段就接起來）、
  // 話読聞書是對話時（L7、L10）的スクリプト：都由 trackLines 找，跟對時間的腳本用同一套
  const readScript = read[0] ? trackLines(read[0], transcript) : [];

  return (
    <ZhContext.Provider value={zh}>
      <div className={`space-y-3 ${playing?.url ? "mb-40" : "mb-6"}`}>
        {hasZh && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={toggleZh}
              aria-pressed={zh}
              className={`rounded-full border px-3 py-1 text-[13px] font-semibold ${zh ? "border-accent bg-accent-soft text-accent" : "border-line bg-card text-ink-2"}`}
            >
              中文翻譯 {zh ? "開" : "關"}
            </button>
          </div>
        )}
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1" role="tablist" aria-label="段落">
          {tabsFor(Math.max(st.length, ...tracks.map((t) => t.st ?? 0))).filter((t) => tracks.some((r) => inTab(r, t.id))).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold whitespace-nowrap ${tab === t.id ? "border-accent bg-accent text-on-accent" : "border-line bg-card text-ink-2"}`}
              lang="ja"
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "full" && full.length > 0 && (
          <div className="card overflow-hidden">
            {full.map(row)}
            {listen ? (
              <Reveal label="看課文">
                <TapHint t={full[0]} />
                <Transcript part={listen} play={playOf(full[0])} />
              </Reveal>
            ) : (
              <p className="border-t border-line px-4 py-3 text-sm text-muted">讀不到這課的課文（Notion「{book === "初級" ? "" : "初中級"}課本索引」）</p>
            )}
          </div>
        )}

        {Array.from({ length: Math.max(st.length, ...tracks.map((t) => t.st ?? 0)) }, (_, i) => i + 1).map((n) => {
          const list = tracks.filter((t) => t.st === n && inTab(t, tab));
          if (!list.length) return null;
          return (
            <section key={n} className="card overflow-hidden">
              <h3 className="px-4 pt-3 pb-1 text-[13px] font-bold text-ink-2" lang="ja">
                ST{n}{st[n - 1] && `　${st[n - 1]}`}
              </h3>
              <div className="divide-y divide-line">
                {list.map((t) => {
                  const lines = trackLines(t, transcript);
                  return (
                    <div key={t.id}>
                      {row(t)}
                      {lines.length > 0 && (
                        <Reveal label={t.kind === "task" ? "看スクリプト" : "看文字"}>
                          <TapHint t={t} />
                          <Lines lines={lines} play={playOf(t)} />
                        </Reveal>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}

        {tab === "read" && (read.length > 0 || storyRow) && (
          <div className="card overflow-hidden">
            {read.map(row)}
            {readScript.length > 0 && (
              <Reveal label="看スクリプト">
                <TapHint t={read[0]} />
                <Lines lines={readScript} play={playOf(read[0])} />
              </Reveal>
            )}
            {storyRow && row(storyRow)}
            {story && (
              <Reveal label="看短文">
                <TapHint t={storyRow} />
                <Transcript part={story} play={playOf(storyRow)} />
              </Reveal>
            )}
          </div>
        )}
      </div>

      {playing?.url && (
        <div className="fixed inset-x-0 bottom-[calc(49px+env(safe-area-inset-bottom))] z-20 border-t border-line bg-card px-4 pt-2 pb-1">
          <div className="mx-auto max-w-xl md:max-w-[760px]">
            <AudioPlayer
              key={playing.url}
              src={playing.url}
              bar
              autoPlay={seg?.id !== playing.id}
              segment={seg?.id === playing.id ? seg : null}
              onTime={setTime}
              label={playing.label}
              title={`${playing.st ? `ST${playing.st}　` : ""}${playing.label.replace("（全文）", "")}`}
              onClose={() => {
                setCurrent(null);
                setSeg(null);
              }}
            />
          </div>
        </div>
      )}
    </ZhContext.Provider>
  );
}
