"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Ruby } from "@/components/Ruby";
import { dictationItems, gradeDictation, type DictationItem } from "@/lib/dictation";
import type { AudioRow, TranscriptPart } from "@/lib/lessonAudio";
import { trackLines, type Cue } from "@/lib/lessonTiming";

type Row = AudioRow & { url: string | null; cues: (Cue | null)[] };

/** 課文聽寫：選一軌，一句一句播，寫下來按「對答案」，標出漏掉的字 */
export function Dictation({ tracks, transcript, onPlay }: { tracks: Row[]; transcript: TranscriptPart[]; onPlay: (t: Row, item: DictationItem) => void }) {
  const usable = useMemo(
    () => tracks.filter((t) => t.url).map((t) => ({ t, items: dictationItems(trackLines(t, transcript), t.cues) })).filter((x) => x.items.length),
    [tracks, transcript],
  );
  const [pick, setPick] = useState(0);
  const [i, setI] = useState(0);
  const [input, setInput] = useState("");
  const [checked, setChecked] = useState(false);
  const [score, setScore] = useState<Record<number, boolean>>({});
  const box = useRef<HTMLTextAreaElement>(null);
  const cur = usable[Math.min(pick, usable.length - 1)];
  const item = cur?.items[i];
  const grade = useMemo(() => (checked && item ? gradeDictation(item.line.text, input) : null), [checked, item, input]);

  useEffect(() => {
    setI(0);
    setScore({});
  }, [pick]);
  const go = (n: number) => {
    setI(n);
    setInput("");
    setChecked(false);
    const next = cur?.items[n];
    if (next) onPlay(cur.t, next);
    box.current?.focus();
  };
  const check = () => {
    if (!item || checked) return;
    setChecked(true);
    setScore((s) => ({ ...s, [i]: gradeDictation(item.line.text, input).exact }));
  };

  if (!usable.length) return <p className="card px-4 py-3 text-sm text-muted">這一段沒有對好秒數的句子，不能聽寫。換別的分頁看看。</p>;
  const done = Object.keys(score).length;
  const right = Object.values(score).filter(Boolean).length;
  return (
    <div className="card space-y-3 px-4 py-3">
      {usable.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {usable.map((x, k) => (
            <button
              key={x.t.id}
              type="button"
              onClick={() => setPick(k)}
              aria-pressed={k === pick}
              className={`rounded-full border px-3 py-1 text-[13px] font-semibold ${k === pick ? "border-accent bg-accent-soft text-accent" : "border-line text-ink-2"}`}
              lang="ja"
            >
              {x.t.st ? `ST${x.t.st} ` : ""}
              {x.t.label}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-baseline justify-between text-xs text-muted">
        <span>
          第 {i + 1}／{cur.items.length} 句{item?.line.speaker && <span lang="ja">・{item.line.speaker.replace(/[（(][^）)]*[）)]/g, "")}</span>}
        </span>
        {done > 0 && (
          <span className="tabular-nums">
            全對 {right}／{done}
          </span>
        )}
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={() => item && onPlay(cur.t, item)} className="flex-1 rounded-xl bg-accent py-2.5 font-semibold text-on-accent">
          ▶ 播這句
        </button>
      </div>
      <textarea
        ref={box}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            if (checked) go(Math.min(i + 1, cur.items.length - 1));
            else check();
          }
        }}
        readOnly={checked}
        rows={2}
        placeholder="聽到什麼寫什麼（漢字、假名都可以）"
        className="w-full resize-none rounded-xl border border-line bg-bg px-3 py-2 text-[15px]"
        lang="ja"
      />
      {grade && item && (
        <div className="space-y-1.5 text-[15px]" lang="ja">
          <p className={`text-sm font-semibold ${grade.exact ? "text-ok" : "text-bad"}`}>
            {grade.exact ? "全對！" : `寫到 ${grade.correct}／${grade.total} 字${grade.extra ? `・多寫 ${grade.extra} 字` : ""}`}
          </p>
          {!grade.exact && (
            <p className="leading-relaxed tracking-wide">
              {grade.chars.map((c, k) => (
                <span key={k} className={c.ok ? "" : "rounded bg-bad-soft font-bold text-bad"}>
                  {c.c}
                </span>
              ))}
            </p>
          )}
          <p className="leading-[2.2] text-ink-2">
            <Ruby text={item.line.text} />
          </p>
          {item.line.zh && <p className="text-[13px] text-muted">{item.line.zh}</p>}
        </div>
      )}
      <div className="grid grid-cols-3 gap-2 text-sm font-semibold">
        <button type="button" disabled={i === 0} onClick={() => go(i - 1)} className="rounded-xl border border-line py-2 disabled:opacity-40">
          ‹ 上一句
        </button>
        <button type="button" disabled={checked} onClick={check} className="rounded-xl border border-accent py-2 text-accent disabled:opacity-40">
          對答案
        </button>
        <button type="button" disabled={i >= cur.items.length - 1} onClick={() => go(i + 1)} className="rounded-xl border border-line py-2 disabled:opacity-40">
          下一句 ›
        </button>
      </div>
      <p className="text-xs text-muted">標點不用寫；片假名寫成平假名不扣分。紅色是沒寫到的字。播放列可以調慢速度。</p>
    </div>
  );
}
