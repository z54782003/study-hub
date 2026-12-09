"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { Icon } from "@/components/Icon";
import { Ruby } from "@/components/Ruby";
import type { AudioRow, Track, TranscriptPart } from "@/lib/lessonAudio";

type Row = AudioRow & { url: string | null };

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

/** 一段課文：「人名　台詞」；「漢字（かな）」顯示成振假名；開了中文就在每句下面加翻譯 */
function Lines({ lines }: { lines: Scene["lines"] }) {
  return (
    <div className={`text-[15px] ${hasRuby(lines) ? "space-y-0.5 leading-[2.3]" : "space-y-1.5 leading-relaxed"}`}>
      {lines.map((l, j) =>
              l.speaker ? (
                <p key={j} className="grid grid-cols-[auto_1fr] gap-x-2">
                  <span className="min-w-[3.5em] text-[13px] font-bold text-accent">
                    <Ruby text={l.speaker} />
                  </span>
                  <span>
                    <Ruby text={l.text} />
                    <Zh text={l.zh} />
                  </span>
                </p>
              ) : (
                <p key={j} className={l.text === "⋮" || l.text === "＊＊＊" ? "pl-[4.2em] text-muted" : ""}>
                  <Ruby text={l.text} />
                  <Zh text={l.zh} />
                </p>
              ),
      )}
    </div>
  );
}

/** 課文全文：場面標題＋台詞 */
function Transcript({ part }: { part: TranscriptPart }) {
  return (
    <div className="space-y-3" lang="ja">
      {part.scenes.map((s, i) => (
        <section key={i}>
          {s.title && <h4 className="mb-1 text-xs font-bold text-muted">{s.title}</h4>}
          <Lines lines={s.lines} />
        </section>
      ))}
    </div>
  );
}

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

type Tab = "full" | "st1" | "st1task" | "st2" | "st2task" | "read";
const TABS: { id: Tab; label: string }[] = [
  { id: "full", label: "全文" },
  { id: "st1", label: "ST1 チャレンジ" },
  { id: "st1task", label: "ST1 やってみよう" },
  { id: "st2", label: "ST2 チャレンジ" },
  { id: "st2task", label: "ST2 やってみよう" },
  { id: "read", label: "話読聞書" },
];
const inTab = (t: Track, tab: Tab) =>
  tab === "full" ? t.kind === "full" : tab === "read" ? t.kind === "read" : `st${t.st}${t.kind === "task" ? "task" : ""}` === tab;

export function LessonAudioView({ tracks, transcript, st }: { tracks: Row[]; transcript: TranscriptPart[]; st: [string, string] | null }) {
  const [current, setCurrent] = useState<number | null>(null);
  // 一次看一段：全文／ST1 チャレンジ／ST1 やってみよう／ST2 チャレンジ／ST2 やってみよう／話読聞書
  const [tab, setTab] = useState<Tab>("full");
  const [zh, setZh] = useState(false);
  useEffect(() => setZh(localStorage.getItem(ZH_KEY) === "1"), []);
  const hasZh = transcript.some((p) => p.scenes.some((s) => s.lines.some((l) => l.zh)));
  const toggleZh = () => {
    localStorage.setItem(ZH_KEY, zh ? "0" : "1");
    setZh(!zh);
  };
  const playing = tracks.find((t) => t.no === current);
  const row = (t: Row) => <TrackRow key={t.no} t={t} active={t.no === current} onPick={() => setCurrent(t.no)} />;
  const part = (name: string) => transcript.find((p) => p.heading.includes(name));
  const full = tracks.filter((t) => t.kind === "full");
  const read = tracks.filter((t) => t.kind === "read");
  const listen = part("聞いて");
  const story = part("話読聞書");
  // チャレンジ／やってみよう各音檔有自己的スクリプト（課本索引「## 音檔スクリプト」底下）
  // 「ST1 1」「ST1 やってみよう 2」：跟音檔標籤對應
  const scripts = transcript.filter((p) => p.heading === "チャレンジ").flatMap((p) => p.scenes);
  // 話読聞書的音檔是對話時（L7、L10），スクリプト放在「### 話読聞書」
  const readScript = scripts.filter((s) => s.title === "話読聞書").flatMap((s) => s.lines);
  // 一軌包含好幾段（やってみよう 1〜3）時，把各段的スクリプト接起來
  const sceneText = (t: Row): Scene | undefined => {
    if (!t.st) return undefined;
    const found = t.parts.flatMap((p) => scripts.filter((s) => s.title === `ST${t.st} ${p.label.replace(/^チャレンジ /, "")}`));
    return found.length ? { title: null, lines: found.flatMap((s, i) => (i ? [{ speaker: null, text: "＊＊＊" }, ...s.lines] : s.lines)) } : undefined;
  };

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
          {TABS.filter((t) => tracks.some((r) => inTab(r, t.id))).map((t) => (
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
                <Transcript part={listen} />
              </Reveal>
            ) : (
              <p className="border-t border-line px-4 py-3 text-sm text-muted">讀不到這課的課文（Notion「初中級課本索引」）</p>
            )}
          </div>
        )}

        {([1, 2] as const).map((n) => {
          const list = tracks.filter((t) => t.st === n && inTab(t, tab));
          if (!list.length) return null;
          return (
            <section key={n} className="card overflow-hidden">
              <h3 className="px-4 pt-3 pb-1 text-[13px] font-bold text-ink-2" lang="ja">
                ST{n}{st && `　${st[n - 1]}`}
              </h3>
              <div className="divide-y divide-line">
                {list.map((t) => {
                  const text = sceneText(t);
                  return (
                    <div key={t.no}>
                      {row(t)}
                      {text && (
                        <Reveal label={t.kind === "task" ? "看スクリプト" : "看文字"}>
                          <Lines lines={text.lines} />
                        </Reveal>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}

        {tab === "read" && read.length > 0 && (
          <div className="card overflow-hidden">
            {read.map(row)}
            {readScript.length > 0 && (
              <Reveal label="看スクリプト">
                <Lines lines={readScript} />
              </Reveal>
            )}
            {story && (
              <Reveal label="看短文">
                <Transcript part={story} />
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
              autoPlay
              label={playing.label}
              title={`${playing.st ? `ST${playing.st}　` : ""}${playing.label.replace("（全文）", "")}`}
              onClose={() => setCurrent(null)}
            />
          </div>
        </div>
      )}
    </ZhContext.Provider>
  );
}
