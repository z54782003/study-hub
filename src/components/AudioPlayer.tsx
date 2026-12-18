"use client";
import { useEffect, useId, useRef, useState } from "react";
import { announcePlay, onOtherPlay } from "@/lib/exclusiveMedia";
import { Icon } from "./Icon";

const RATES = [0.75, 0.9, 1, 1.25] as const;

const mmss = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "–:––");

/** 往前／往後 N 秒的圓箭頭圖示 */
function SkipIcon({ back }: { back?: boolean }) {
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <g transform={back ? undefined : "matrix(-1 0 0 1 24 0)"}>
        <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
        <path d="M6.5 2.8v4.2h4.2" />
      </g>
      <text x="12" y="15.3" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="currentColor" stroke="none">
        10
      </text>
    </svg>
  );
}

/** 朗讀音檔：播放鍵＋進度條＋速度切換；compact＝一列（速度改成點一下換）；
 *  bar＝底部播放列（標題＋時間／進度條／速度・⟲10・播放・10⟳・關閉） */
export function AudioPlayer({
  src,
  compact,
  bar,
  label,
  title,
  autoPlay,
  onClose,
  segment,
  onTime,
  onSegmentEnd,
  onManual,
}: {
  src: string;
  compact?: boolean;
  bar?: boolean;
  label?: string;
  title?: string;
  autoPlay?: boolean;
  onClose?: () => void;
  /** 只播一段（逐句播放）：n 變了就跳到 start 播，播到 end 暫停 */
  segment?: { start: number; end: number; n: number } | null;
  /** 播放時間（逐句播放標出播到哪句） */
  onTime?: (t: number) => void;
  /** 逐句播放播到句尾停下時（跟讀模式接著排下一次） */
  onSegmentEnd?: () => void;
  /** 使用者自己按了播放／暫停、快轉、拖進度（跟讀模式就停下來） */
  onManual?: () => void;
}) {
  // rAF 迴圈的閉包是舊的：callback 放 ref，永遠叫到最新的
  const cb = useRef({ onSegmentEnd, onManual });
  cb.current = { onSegmentEnd, onManual };
  const ref = useRef<HTMLAudioElement>(null);
  const [rate, setRate] = useState<number>(1);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(NaN);
  const id = useId();
  useEffect(
    () =>
      onOtherPlay(id, () => {
        wantPlay.current = false;
        ref.current?.pause();
      }),
    [id],
  );
  // 自家轉址的音檔（/api/lesson-audio/A08）：瀏覽器轉址後會一直用 Notion 的網址，一小時後失效，
  // 之後暫停再播、拖進度就讀不到、沒聲音。讀取失敗時重新走一次轉址，從原本的秒數接著播。
  const [cur, setCur] = useState(src);
  const retries = useRef(0);
  const wantPlay = useRef(!!autoPlay);
  const lastT = useRef(0);
  const resume = useRef<{ t: number; play: boolean } | null>(null);
  useEffect(() => {
    setCur(src);
    retries.current = 0;
    lastT.current = 0;
    resume.current = null;
  }, [src]);
  const recover = () => {
    const a = ref.current;
    if (!a || !src.startsWith("/") || resume.current || retries.current >= 2) return;
    retries.current++;
    resume.current = { t: lastT.current, play: wantPlay.current };
    setCur(`${src}${src.includes("?") ? "&" : "?"}r=${Date.now()}`);
  };
  const play = (a: HTMLAudioElement) => {
    wantPlay.current = true;
    a.play().catch((e: unknown) => {
      // 使用者沒點過、瀏覽器擋自動播放不算讀取失敗
      if (!(e instanceof DOMException && e.name === "NotAllowedError")) recover();
    });
  };
  // 逐句播放：跳到句首開始播，用 requestAnimationFrame 追時間（timeupdate 只有每 250ms 一次），到句尾就停
  const segEnd = useRef<number | null>(null);
  const pendingSeek = useRef<number | null>(null);
  useEffect(() => {
    const a = ref.current;
    if (!a || !segment) return;
    segEnd.current = segment.end;
    if (a.readyState >= 1) {
      a.currentTime = segment.start;
      setTime(segment.start);
    } else pendingSeek.current = segment.start;
    play(a);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 只看 n：同一句再點一次也要重播
  }, [segment?.n]);
  const stopAtSegEnd = (a: HTMLAudioElement) => {
    if (segEnd.current == null || a.currentTime < segEnd.current) return;
    segEnd.current = null;
    wantPlay.current = false;
    a.pause();
    cb.current.onSegmentEnd?.();
  };
  // 背景分頁的 requestAnimationFrame 會降頻，timeupdate 也檢查一次
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      if (ref.current) stopAtSegEnd(ref.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  const pick = (r: number) => {
    setRate(r);
    if (ref.current) ref.current.playbackRate = r;
  };
  const toggle = () => {
    const a = ref.current;
    if (!a) return;
    segEnd.current = null;
    cb.current.onManual?.();
    if (a.paused) play(a);
    else {
      wantPlay.current = false;
      a.pause();
    }
  };
  const skip = (d: number) => {
    const a = ref.current;
    if (!a) return;
    segEnd.current = null;
    cb.current.onManual?.();
    const t = Math.max(0, Math.min(Number.isFinite(a.duration) ? a.duration : Infinity, a.currentTime + d));
    a.currentTime = t;
    setTime(t);
  };
  const nextRate = () => pick(RATES[(RATES.indexOf(rate as (typeof RATES)[number]) + 1) % RATES.length]);
  const playIcon = playing ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  ) : (
    <Icon name="play" size={20} stroke={0} className="fill-current" />
  );
  const audio = (
    <audio
      ref={ref}
      src={cur}
      preload="metadata"
      autoPlay={autoPlay && cur === src}
      onPlay={(e) => {
        e.currentTarget.playbackRate = rate;
        wantPlay.current = true;
        setPlaying(true);
        announcePlay(id);
      }}
      onPlaying={() => {
        retries.current = 0;
      }}
      onPause={() => setPlaying(false)}
      onEnded={() => {
        wantPlay.current = false;
      }}
      onError={recover}
      onTimeUpdate={(e) => {
        const a = e.currentTarget;
        if (resume.current || a.readyState === 0) return;
        lastT.current = a.currentTime;
        setTime(a.currentTime);
        onTime?.(a.currentTime);
        stopAtSegEnd(a);
      }}
      onLoadedMetadata={(e) => {
        const a = e.currentTarget;
        setDuration(a.duration);
        if (pendingSeek.current != null) {
          a.currentTime = pendingSeek.current;
          pendingSeek.current = null;
        }
        const r = resume.current;
        if (!r) return;
        resume.current = null;
        a.currentTime = r.t;
        a.playbackRate = rate;
        if (r.play) play(a);
      }}
    />
  );
  const seek = (
    <input
      type="range"
      aria-label="音檔進度"
      min={0}
      max={Number.isFinite(duration) ? duration : 0}
      step={0.1}
      value={time}
      onChange={(e) => {
        const t = Number(e.target.value);
        setTime(t);
        segEnd.current = null;
        cb.current.onManual?.();
        if (ref.current) ref.current.currentTime = t;
      }}
      className="h-4 min-w-0 flex-1 accent-[var(--accent)]"
    />
  );
  if (bar)
    return (
      <div aria-label={label}>
        {audio}
        <div className="flex items-baseline gap-3">
          <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-ink-2" lang="ja">
            {title}
          </span>
          <span className="shrink-0 text-xs text-muted tabular-nums">
            {mmss(time)} / {mmss(duration)}
          </span>
        </div>
        <div className="flex">{seek}</div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center">
          <button
            type="button"
            onClick={nextRate}
            aria-label={`播放速度 ${rate}×，點一下換`}
            className={`grid h-11 min-w-12 place-items-center justify-self-start rounded-full px-2 text-[13px] font-bold tabular-nums ${rate !== 1 ? "bg-accent-soft text-accent" : "text-ink-2"}`}
          >
            {rate}×
          </button>
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => skip(-10)} aria-label="往前 10 秒" className="grid size-11 place-items-center rounded-full text-ink-2">
              <SkipIcon back />
            </button>
            <button type="button" onClick={toggle} aria-label={playing ? "暫停" : "播放音檔"} className="grid size-12 place-items-center rounded-full bg-accent text-on-accent">
              {playIcon}
            </button>
            <button type="button" onClick={() => skip(10)} aria-label="往後 10 秒" className="grid size-11 place-items-center rounded-full text-ink-2">
              <SkipIcon />
            </button>
          </div>
          {onClose ? (
            <button type="button" onClick={onClose} aria-label="關閉播放列" className="grid size-11 place-items-center justify-self-end rounded-full text-xl text-muted">
              ×
            </button>
          ) : (
            <span />
          )}
        </div>
      </div>
    );
  return (
    <div className="space-y-2" aria-label={label}>
      {audio}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "暫停" : "播放音檔"}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-on-accent"
        >
          {playIcon}
        </button>
        {seek}
        <span className="shrink-0 text-xs text-muted tabular-nums">
          {compact ? mmss(time) : `${mmss(time)} / ${mmss(duration)}`}
        </span>
        {compact && (
          <button
            type="button"
            onClick={nextRate}
            aria-label={`播放速度 ${rate}×，點一下換`}
            className={`grid h-11 min-w-12 shrink-0 place-items-center rounded-full text-[13px] font-bold tabular-nums ${rate !== 1 ? "bg-accent-soft text-accent" : "text-ink-2"}`}
          >
            {rate}×
          </button>
        )}
      </div>
      {!compact && <div role="group" aria-label="速度" className="flex gap-1.5">
        {RATES.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => pick(r)}
            aria-pressed={r === rate}
            className={`h-11 min-w-14 rounded-full border px-2 text-[13px] font-semibold tabular-nums ${r === rate ? "border-accent-soft bg-accent-soft text-accent" : "border-line bg-card text-ink-2"}`}
          >
            {r}×
          </button>
        ))}
      </div>}
    </div>
  );
}
