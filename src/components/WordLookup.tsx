"use client";
import { WordRuby } from "@/components/Ruby";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Ruby } from "./Ruby";
import { FavStar } from "@/components/FavStar";
import { Speak } from "./Speak";
import { speakableJa } from "@/lib/speech";
import { cleanQuery, isJapanese } from "@/lib/lookup";
import type { LookupResult } from "@/lib/data";

const STATUS_TAG: Record<string, string> = {
  忘記: "bg-due-soft text-due",
  學習中: "bg-accent-soft text-accent",
  熟悉: "bg-accent-soft text-accent",
  精通: "bg-accent text-on-accent",
};

function Status({ s }: { s: string | null }) {
  const status = s ?? "未學";
  return <span className={`tag ${STATUS_TAG[status] ?? "bg-card-2 text-ink-2"}`}>{status}</span>;
}

function NotionLink({ url }: { url: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" className="shrink-0 text-xs font-semibold text-muted">
      Notion ↗
    </a>
  );
}

/** 查單字：打字就查（停 0.3 秒才送），只查自己的單字庫、N3 單字、漢字庫 */
export function WordLookup({ onNavigate }: { onNavigate?: () => void }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<LookupResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<{ word: string; url: string; created: boolean } | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const query = cleanQuery(q);

  useEffect(() => {
    ctrl.current?.abort();
    setError(null);
    if (!query) {
      setRes(null);
      setBusy(false);
      return;
    }
    setBusy(true);
    const c = new AbortController();
    ctrl.current = c;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/lookup?q=${encodeURIComponent(query)}`, { signal: c.signal, cache: "no-store" });
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? `HTTP ${r.status}`);
        setRes(data);
      } catch (e) {
        if (!c.signal.aborted) {
          setRes(null);
          setError(e instanceof Error ? e.message : String(e));
        }
      } finally {
        if (!c.signal.aborted) setBusy(false);
      }
    }, 300);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [query]);

  const add = async () => {
    if (adding) return;
    setAdding(true);
    setError(null);
    try {
      const r = await fetch("/api/vocab", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ word: query, sentence: "", lang: isJapanese(query) ? "ja" : "en" }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? `HTTP ${r.status}`);
      setAdded({ word: query, url: data.url, created: data.created });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setAdding(false);
    }
  };

  const total = res ? res.vocab.length + res.n3.length + res.kanji.length : 0;

  return (
    <div className="space-y-3">
      <input
        type="search"
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="日文、讀音、中文或英文"
        aria-label="查單字"
        enterKeyHint="search"
        className="h-11 w-full rounded-2xl border border-line bg-bg px-3.5 text-base outline-none focus:border-accent"
      />
      {busy && <p className="text-sm text-muted">查詢中…</p>}
      {error && <p className="text-sm font-semibold text-bad">查不到：{error}</p>}

      {res && !busy && total === 0 && (
        <div className="space-y-2 rounded-2xl bg-card-2 p-3.5 text-sm">
          <p>
            自己的單字庫裡沒有「<span lang={isJapanese(query) ? "ja" : "en"}>{query}</span>」。
          </p>
          {added?.word === query ? (
            <p className="text-ink-2">
              {added.created ? "已加入單字庫（課次是空的，例句、意思之後給 Notion AI 補）" : "單字庫裡已經有這個字"}
              <a href={added.url} target="_blank" rel="noreferrer" className="ml-2 font-semibold text-accent">
                Notion ↗
              </a>
            </p>
          ) : (
            <button type="button" onClick={add} disabled={adding} className="h-10 rounded-full bg-accent px-4 text-sm font-bold text-on-accent disabled:opacity-50">
              {adding ? "加入中…" : `加入單字庫（${isJapanese(query) ? "日文" : "英文"}）`}
            </button>
          )}
        </div>
      )}

      {res && res.vocab.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs font-bold text-muted">單字庫 {res.vocab.length}</h3>
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {res.vocab.map((v) => (
              <li key={v.id} className="space-y-1 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-[17px] font-bold whitespace-nowrap" lang={v.lang}>
                    {v.word}
                  </span>
                  {v.reading && v.reading !== v.word && (
                    <span className="min-w-0 text-sm text-ink-2" lang={v.lang}>
                      {v.reading}
                    </span>
                  )}
                  <Speak text={v.lang === "en" ? v.word : speakableJa(v.reading, v.word)} lang={v.lang} audio={v.audio} label="播放讀音" className="-my-2" />
                  <span className="ml-auto" />
                  <FavStar id={v.id} className="-my-2" />
                  {v.href ? (
                    <Link href={v.href} onClick={onNavigate} className="shrink-0 text-xs font-semibold text-accent">
                      單字卡 →
                    </Link>
                  ) : (
                    <NotionLink url={v.url} />
                  )}
                </div>
                <p className="text-sm">
                  {v.pos && <span className="mr-1.5 text-xs text-muted">{v.pos}</span>}
                  {v.meaning || <span className="text-muted">（還沒有中文翻譯）</span>}
                </p>
                {v.examples[0] && (
                  <p className="text-[13px] leading-snug text-ink-2">
                    <span lang={v.lang} className={v.lang === "ja" ? "block pt-1 leading-[2.1]" : ""}>
                      {v.lang === "ja" ? <Ruby text={v.examples[0].ja} word={v.word} /> : v.examples[0].ja}
                    </span>
                    {v.examples[0].zh && <span className="block text-muted">{v.examples[0].zh}</span>}
                  </p>
                )}
                <div className="flex items-center gap-2 text-xs text-muted">
                  <Status s={v.status} />
                  {v.lesson && <span>{v.lesson}</span>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {res && res.kanji.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs font-bold text-muted">漢字 {res.kanji.length}</h3>
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {res.kanji.map((k) => (
              <li key={k.id} className="space-y-1 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-[22px] leading-none font-bold" lang="ja">
                    {k.kanji}
                  </span>
                  <span className="min-w-0 text-[13px] text-ink-2" lang="ja">
                    {[k.on && `音 ${k.on}`, k.kun && `訓 ${k.kun}`].filter(Boolean).join("・")}
                  </span>
                  <span className="ml-auto" />
                  <FavStar id={k.id} className="-my-2" />
                  <NotionLink url={k.url} />
                </div>
                <p className="text-sm">{k.meaning}</p>
                {k.examples.length > 0 && (
                  <ul className="space-y-0.5 text-[13px] leading-[2.2] text-ink-2">
                    {k.examples.map((e) => (
                      <li key={e.word + e.reading}>
                        <span lang="ja">
                          <WordRuby word={e.word} reading={e.reading} />
                        </span>
                        {e.zh && <span className="ml-1.5 text-muted">{e.zh}</span>}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex items-center gap-2 text-xs text-muted">
                  <Status s={k.status} />
                  {k.chapter && <span>{k.chapter}</span>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {res && res.n3.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs font-bold text-muted">N3 單字 {res.n3.length}</h3>
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {res.n3.map((n) => (
              <li key={n.id} className="space-y-1 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-[17px] font-bold whitespace-nowrap" lang="ja">
                    {n.word}
                  </span>
                  {n.reading && n.reading !== n.word && (
                    <span className="min-w-0 text-sm text-ink-2" lang="ja">
                      {n.reading}
                    </span>
                  )}
                  <Speak text={n.reading || n.word} audio={n.audio} label="播放讀音" className="-my-2" />
                  <span className="ml-auto" />
                  <FavStar id={n.id} className="-my-2" />
                  <NotionLink url={n.url} />
                </div>
                <p className="text-sm">
                  {n.pos && <span className="mr-1.5 text-xs text-muted">{n.pos}</span>}
                  {n.meaning}
                </p>
                <div className="flex items-center gap-2 text-xs text-muted">
                  <Status s={n.status} />
                  {n.level && <span>{n.level}</span>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
