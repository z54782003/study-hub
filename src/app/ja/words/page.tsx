import Link from "next/link";
import { getLessonVocab } from "@/lib/data";
import { Icon } from "@/components/Icon";
import { LEVELS, sourceQuery } from "@/lib/reviewSource";
import { BackLink } from "@/components/BackLink";
import { StatusMessage } from "@/components/StatusMessage";
import { LessonCards } from "./LessonCards";

export const dynamic = "force-dynamic";
export const metadata = { title: "單字・Study Hub" };

export default async function LessonWordsPage({ searchParams }: { searchParams: Promise<{ level?: string; lesson?: string }> }) {
  const q = await searchParams;
  const level = LEVELS.find((l) => l === q.level) ?? "初中級";
  const lesson = Math.max(1, Math.min(15, Number(q.lesson) || 1));
  const groups = await getLessonVocab(level, lesson);
  const count = groups.reduce((n, g) => n + g.words.length, 0);
  const practice = `/review/session?${sourceQuery({ src: "vocab", lang: "ja", level, lessons: [lesson], count: 50 })}`;
  return (
    <>
      <BackLink href={`/ja/lessons?level=${encodeURIComponent(level)}`}>{level}</BackLink>
      <div className="mt-1 mb-3 flex items-center justify-between gap-2">
        <h1 className="text-[28px] leading-[34px] font-bold">
          第{lesson}課<span className="ml-2 text-base font-medium text-muted">{count} 個字</span>
        </h1>
        {/* 直接換課，不用回課次清單（2026-12-17 使用者要的） */}
        <nav className="flex shrink-0 gap-1.5" aria-label="換課">
          {[
            { n: lesson - 1, label: "上一課" },
            { n: lesson + 1, label: "下一課" },
          ].map(({ n, label }) =>
            n >= 1 && n <= 15 ? (
              <Link
                key={label}
                href={`/ja/words?level=${encodeURIComponent(level)}&lesson=${n}`}
                aria-label={`${label}（第${n}課）`}
                className="flex h-10 items-center gap-0.5 rounded-[12px] border border-line bg-card px-2.5 text-sm font-bold"
              >
                {n < lesson && <Icon name="back" stroke={2.2} />}L{n}
                {n > lesson && <Icon name="chevron" stroke={2.2} />}
              </Link>
            ) : (
              <span key={label} className="w-[60px]" />
            ),
          )}
        </nav>
      </div>
      {count === 0 ? (
        <StatusMessage title="這課在單字庫裡還沒有字" body="在 Notion 單字庫加入這課的字（填好「課次」）後，會出現在這裡。" />
      ) : (
        <LessonCards
          key={`${level}-${lesson}`}
          groups={groups}
          practice={practice}
          sectionPractice={Object.fromEntries(
            groups.map((g) => [g.title, `/review/session?${sourceQuery({ src: "vocab", lang: "ja", level, lessons: [lesson], count: 50, section: g.title })}`]),
          )}
        />
      )}
    </>
  );
}
