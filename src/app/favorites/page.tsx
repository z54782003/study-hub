import Link from "next/link";
import { BackLink } from "@/components/BackLink";
import { StatusMessage } from "@/components/StatusMessage";
import { getFavorites } from "@/lib/data";
import { FAV_TABS, favTab } from "@/lib/favorites";
import { sourceQuery } from "@/lib/reviewSource";
import type { KanjiItem, N3WordItem, VocabItem } from "@/lib/types";
import { LessonCards } from "../ja/words/LessonCards";
import { KanjiCard } from "../ja/kanji/KanjiCard";
import { N3Study } from "../n3/N3Study";

export const dynamic = "force-dynamic";
export const metadata = { title: "收藏・Study Hub" };

/** 收藏（⭐）：單字卡、漢字、N3 卡片上打了星號的字；可以翻卡，也可以只練收藏的字 */
export default async function FavoritesPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const tab = favTab((await searchParams).t);
  let items: (VocabItem | KanjiItem | N3WordItem)[] = [];
  let error: string | null = null;
  try {
    items = await getFavorites(tab);
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  const back = tab === "en" ? { href: "/en", label: "英文" } : { href: "/ja", label: "日文" };
  const vocabPractice = (lang: "ja" | "en") => `/review/session?${sourceQuery({ src: "vocab", lang, level: null, lessons: [], count: 50, fav: true })}`;

  return (
    <>
      <BackLink href={back.href}>{back.label}</BackLink>
      <h1 className="mt-1 mb-3 text-[28px] leading-[34px] font-bold">收藏</h1>
      <nav aria-label="種類" className="mb-4 grid grid-cols-4 gap-1 rounded-[14px] bg-card-2 p-1">
        {FAV_TABS.map((t) => (
          <Link
            key={t.key}
            href={`/favorites?t=${t.key}`}
            scroll={false}
            aria-current={t.key === tab ? "page" : undefined}
            className={`flex h-10 items-center justify-center rounded-[10px] text-sm ${t.key === tab ? "bg-card font-bold text-ink shadow-card" : "font-semibold text-ink-2"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {error ? (
        <StatusMessage title="讀不到收藏" body={error} />
      ) : items.length === 0 ? (
        <StatusMessage title="還沒有收藏" body="在單字卡、漢字表、N3 單字卡右上角點星號，就會加進這裡。" />
      ) : tab === "kanji" ? (
        <>
          <p className="mb-2 text-sm text-muted">{items.length} 字・取消星號後重新整理才會從這裡拿掉</p>
          <ul className="mb-24 grid gap-2.5 md:grid-cols-2">
            {(items as KanjiItem[]).map((k) => (
              <KanjiCard key={k.id} k={k} />
            ))}
          </ul>
          <div className="fixed inset-x-0 bottom-[calc(49px+env(safe-area-inset-bottom)+12px)] mx-auto max-w-xl px-4 md:max-w-[760px]">
            <Link href={`/review/session?${sourceQuery({ src: "kanji", chapters: [], count: 50, fav: true })}`} className="btn-primary">
              練習收藏的漢字（{items.length}）
            </Link>
          </div>
        </>
      ) : tab === "n3" ? (
        <>
          <p className="mb-2 flex items-baseline justify-between gap-3 text-sm text-muted">
            <span>{items.length} 個</span>
            <Link href={`/review/session?${sourceQuery({ src: "n3fav", count: 50 })}`} className="font-semibold text-accent">
              練習收藏的 N3 ›
            </Link>
          </p>
          <N3Study key="fav-n3" cards={items as N3WordItem[]} />
        </>
      ) : (
        <LessonCards key={tab} lang={tab} groups={[{ title: "", words: items as VocabItem[] }]} practice={vocabPractice(tab)} sectionPractice={{}} practiceLabel="練習收藏" />
      )}
    </>
  );
}
