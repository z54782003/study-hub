import Link from "next/link";
import { BackLink } from "@/components/BackLink";
import { StatusMessage } from "@/components/StatusMessage";
import { getLessonAudio } from "@/lib/data";
import { AUDIO_BOOKS, LESSON_PLANS, lessonSts, type AudioBook } from "@/lib/lessonAudio";
import { matchCues, trackLines, type TimingFile } from "@/lib/lessonTiming";
import timingJson from "@/lib/lessonTiming.json";
import { LessonAudioView } from "./LessonAudioView";

export const dynamic = "force-dynamic";
export const metadata = { title: "課文音檔・Study Hub" };

const LESSONS = LESSON_PLANS.map((p) => p.n);
// 逐段秒數（scripts/align-lesson-audio.ts 產生）：在伺服器端對好，只把這課用到的傳給頁面
const TIMING = timingJson as unknown as TimingFile;

/** ?b=初級 換課本（預設初中級），?l=3 選課 */
const href = (book: AudioBook, l?: number) => {
  const q = new URLSearchParams();
  if (book !== "初中級") q.set("b", book);
  if (l) q.set("l", String(l));
  const s = q.toString();
  return `/ja/audio${s ? `?${s}` : ""}`;
};

export default async function LessonAudioPage({ searchParams }: { searchParams: Promise<{ l?: string; b?: string }> }) {
  const q = await searchParams;
  const book: AudioBook = AUDIO_BOOKS.find((b) => b === q.b) ?? "初中級";
  const n = LESSONS.find((l) => String(l) === q.l) ?? 1;
  const lesson = await getLessonAudio(n, book).catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))));

  return (
    <>
      <BackLink href="/ja">日文</BackLink>
      <h1 className="mt-1 text-[28px] leading-[34px] font-bold">課文音檔</h1>
      <p className="mb-3 text-sm text-muted" lang="ja">
        できる日本語 {book}
      </p>

      <nav aria-label="課本" className="mb-3 flex gap-1">
        {AUDIO_BOOKS.map((b) => (
          <Link
            key={b}
            href={href(b, n)}
            scroll={false}
            aria-current={b === book ? "page" : undefined}
            className={`grid h-9 place-items-center rounded-full border px-4 text-sm font-bold ${b === book ? "border-ink bg-ink text-bg" : "border-line bg-card text-ink-2"}`}
          >
            {b}
          </Link>
        ))}
      </nav>

      <nav aria-label="課" className="mb-4 grid grid-cols-8 gap-1">
        {LESSONS.map((l) => (
          <Link
            key={l}
            href={href(book, l)}
            scroll={false}
            aria-current={l === n ? "page" : undefined}
            className={`grid h-11 place-items-center rounded-xl border text-[15px] font-bold ${l === n ? "border-ink bg-ink text-bg" : "border-line bg-card text-ink-2"}`}
          >
            {l}
          </Link>
        ))}
      </nav>

      {lesson instanceof Error ? (
        <StatusMessage tone="error" title="讀不到課文音檔" body={`Notion 回應：${lesson.message}`} />
      ) : (
        <>
          <h2 className="mb-3 text-xl font-bold" lang="ja">
            第{n}課{lesson.title && `　${lesson.title}`}
          </h2>
          <LessonAudioView
            key={`${book}-${n}`}
            tracks={lesson.tracks.map((t) => ({ ...t, cues: t.key ? matchCues(trackLines(t, lesson.transcript), TIMING[t.key]) : [] }))}
            transcript={lesson.transcript}
            st={lessonSts(n, book)}
            book={book}
          />
        </>
      )}
    </>
  );
}
