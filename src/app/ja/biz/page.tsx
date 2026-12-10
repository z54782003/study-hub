import Link from "next/link";
import { BackLink } from "@/components/BackLink";
import { StatusMessage } from "@/components/StatusMessage";
import { getBizLesson, getBizLessons } from "@/lib/data";
import { bizLessonLabel } from "@/lib/biz";
import { BizView } from "./BizView";

export const dynamic = "force-dynamic";
export const metadata = { title: "ビジネス日本語・Study Hub" };

const BOOKS = ["初中級", "入門編"] as const;

/** ?b=入門編 換教材（預設初中級），?l=7 選課 */
const href = (book: string, l?: number) => {
  const q = new URLSearchParams();
  if (book !== "初中級") q.set("b", book);
  if (l) q.set("l", String(l));
  const s = q.toString();
  return s ? `/ja/biz?${s}` : "/ja/biz";
};

export default async function BizPage({ searchParams }: { searchParams: Promise<{ b?: string; l?: string }> }) {
  const q = await searchParams;
  const book = q.b === "入門編" ? "入門編" : "初中級";
  const all = await getBizLessons().catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))));
  const lessons = all instanceof Error ? [] : all.filter((l) => l.book === book);
  const lesson = lessons.find((l) => String(l.n) === q.l) ?? lessons[0];
  const data = lesson ? await getBizLesson(lesson).catch((e: unknown) => (e instanceof Error ? e : new Error(String(e)))) : null;

  return (
    <>
      <BackLink href="/ja">日文</BackLink>
      <h1 className="mt-1 text-[28px] leading-[34px] font-bold">ビジネス日本語</h1>
      <p className="mb-3 text-sm text-muted" lang="ja">
        ISI 講義：{book === "入門編" ? "ビジネス選択_入門編" : "初中級_ビジネス日本語"}
      </p>
      <nav aria-label="教材" className="mb-3 flex gap-1">
        {BOOKS.map((b) => (
          <Link
            key={b}
            href={href(b)}
            scroll={false}
            aria-current={b === book ? "page" : undefined}
            className={`grid h-9 place-items-center rounded-full border px-4 text-sm font-bold ${b === book ? "border-ink bg-ink text-bg" : "border-line bg-card text-ink-2"}`}
          >
            {b}
          </Link>
        ))}
      </nav>
      {all instanceof Error ? (
        <StatusMessage tone="error" title="讀不到ビジネス講義" body={`Notion 回應：${all.message}（integration 有連線到「ビジネス講義」資料庫嗎？）`} />
      ) : !lesson ? (
        <StatusMessage title="還沒有講義" body={`Notion「ビジネス講義」資料庫還沒有${book}的資料。`} />
      ) : (
        <>
          <nav aria-label="課" className="mb-4 flex flex-wrap gap-1">
            {lessons.map((l) => {
              const on = l.id === lesson.id;
              return (
                <Link
                  key={l.id}
                  href={href(book, l.n)}
                  scroll={false}
                  aria-current={on ? "page" : undefined}
                  className={`grid h-11 min-w-11 place-items-center rounded-xl border px-3 text-[15px] font-bold ${on ? "border-ink bg-ink text-bg" : "border-line bg-card text-ink-2"}`}
                >
                  {bizLessonLabel(l.book, l.n)}
                </Link>
              );
            })}
          </nav>
          <h2 className="mb-1 text-xl font-bold" lang="ja">
            {bizLessonLabel(lesson.book, lesson.n)} {lesson.title}
          </h2>
          {lesson.pages && <p className="mb-3 text-sm text-muted">講義 {lesson.pages}</p>}
          {data instanceof Error ? (
            <StatusMessage tone="error" title="讀不到這課的內容" body={`Notion 回應：${data.message}`} />
          ) : data ? (
            <BizView
              key={lesson.id}
              content={data.content}
              lineAudio={data.lineAudio}
              wordAudio={data.wordAudio}
              lessonId={lesson.id}
              lessonName={`${book === "入門編" ? "入門編 " : "ビジネス "}${bizLessonLabel(lesson.book, lesson.n)}`}
              practiceHref={book === "初中級" ? `/review/session?src=bank&biz=${lesson.n}` : null}
            />
          ) : null}
        </>
      )}
    </>
  );
}
