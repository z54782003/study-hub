"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { FAV_GROUP_LABEL, FAV_TABS, favGroup, favGroups, type FavTab } from "@/lib/favorites";
import { sourceQuery } from "@/lib/reviewSource";
import type { KanjiItem, N3WordItem, VocabItem } from "@/lib/types";
import { LessonCards } from "../ja/words/LessonCards";
import { KanjiCard } from "../ja/kanji/KanjiCard";
import { N3Study } from "../n3/N3Study";

export type FavLists = { ja: VocabItem[]; en: VocabItem[]; kanji: KanjiItem[]; n3: N3WordItem[] };

const chip = (on: boolean) =>
  `shrink-0 rounded-full border px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap ${on ? "border-accent bg-accent text-on-accent" : "border-line bg-card text-ink-2"}`;

/** 紀錄頁「收藏」分頁：日文／英文／漢字／N3，再依課次（等級、章、級）篩選；翻卡＋只練篩出來的字 */
export function FavoritesView({ lists, tab: tab0, group: group0 }: { lists: FavLists; tab: FavTab; group: string | null }) {
  // 切換都在手機上做、不重新讀 Notion（換參數時 Next 不顯示 loading，網路慢會像沒反應）
  const [tab, setTab] = useState(tab0);
  const [group, setGroup] = useState(group0);
  const all = lists[tab] as (VocabItem | KanjiItem | N3WordItem)[];
  const groups = favGroups(tab, all);
  const g = groups.some((x) => x.group === group) ? group : null;
  const items = g ? all.filter((it) => favGroup(it) === g) : all;

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", "fav");
    url.searchParams.set("t", tab);
    if (g) url.searchParams.set("g", g);
    else url.searchParams.delete("g");
    // 換類別／篩選時，單字卡記的位置不再適用
    for (const k of ["sec", "w", "card"]) if (tab !== tab0 || g !== group0) url.searchParams.delete(k);
    window.history.replaceState(window.history.state, "", url);
  }, [tab, g, tab0, group0]);

  // 卡片底部有上一個／下一個，右下角的「＋」會擋到
  useEffect(() => {
    document.body.dataset.noFab = "1";
    return () => {
      delete document.body.dataset.noFab;
    };
  }, []);

  const practice =
    tab === "kanji"
      ? `/review/session?${sourceQuery({ src: "kanji", chapters: g ? [g] : [], count: 50, fav: true })}`
      : tab === "n3"
        ? `/review/session?${sourceQuery({ src: "n3fav", count: 50, ...(g ? { group: g } : {}) })}`
        : `/review/session?${sourceQuery({ src: "vocab", lang: tab, level: null, lessons: [], count: 50, fav: true, ...(g ? { group: g } : {}) })}`;

  return (
    <div>
      <nav aria-label="收藏種類" className="mb-3 grid grid-cols-4 gap-1 rounded-[14px] bg-card-2 p-1">
        {FAV_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={t.key === tab}
            onClick={() => {
              setTab(t.key);
              setGroup(null);
            }}
            className={`flex h-10 items-center justify-center gap-1 rounded-[10px] text-sm ${t.key === tab ? "bg-card font-bold text-ink shadow-card" : "font-semibold text-ink-2"}`}
          >
            {t.label}
            <span className="text-xs font-normal opacity-60">{lists[t.key].length}</span>
          </button>
        ))}
      </nav>

      {groups.length > 1 && (
        <div className="-mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 pb-1" role="group" aria-label={FAV_GROUP_LABEL[tab]}>
          <button type="button" aria-pressed={g === null} onClick={() => setGroup(null)} className={chip(g === null)}>
            全部<span className="ml-1 font-normal opacity-70">{all.length}</span>
          </button>
          {groups.map((x) => (
            <button key={x.group} type="button" aria-pressed={x.group === g} onClick={() => setGroup(x.group)} className={chip(x.group === g)} lang="ja">
              {x.group}
              <span className="ml-1 font-normal opacity-70">{x.n}</span>
            </button>
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <p className="card p-4 text-sm text-muted">還沒有收藏。在單字卡、漢字表、N3 單字卡或查單字的結果點星號，就會加進這裡。</p>
      ) : tab === "kanji" ? (
        <>
          <p className="mb-2 flex items-baseline justify-between gap-3 text-sm text-muted">
            <span>{items.length} 字・取消星號後重新整理才會拿掉</span>
            <Link href={practice} className="shrink-0 font-semibold text-accent">
              練習這些 ›
            </Link>
          </p>
          <ul className="mb-24 grid gap-2.5 md:grid-cols-2">
            {(items as KanjiItem[]).map((k) => (
              <KanjiCard key={k.id} k={k} />
            ))}
          </ul>
        </>
      ) : tab === "n3" ? (
        <>
          <p className="mb-2 flex items-baseline justify-between gap-3 text-sm text-muted">
            <span>{items.length} 個</span>
            <Link href={practice} className="shrink-0 font-semibold text-accent">
              練習這些 ›
            </Link>
          </p>
          <N3Study key={`n3|${g}`} cards={items as N3WordItem[]} />
        </>
      ) : (
        <LessonCards key={`${tab}|${g}`} lang={tab} groups={[{ title: "", words: items as VocabItem[] }]} practice={practice} sectionPractice={{}} practiceLabel="練習這些" />
      )}
    </div>
  );
}
