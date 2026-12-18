import Link from "next/link";
import { Icon } from "@/components/Icon";
import { StatusMessage } from "@/components/StatusMessage";
import { getConfusions } from "@/lib/data";
import { kindStats } from "@/lib/confusion";
import { sourceQuery } from "@/lib/reviewSource";

export const dynamic = "force-dynamic";
export const metadata = { title: "常搞混的單字・Study Hub" };

const SHOW = 60;
const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
const practice = (qmode: "choice" | "fill") =>
  `/review/session?${sourceQuery({ src: "vocab", lang: "ja", level: null, lessons: [], count: 20, confuse: true, qmode })}`;

export default async function ConfusionsPage() {
  let data: Awaited<ReturnType<typeof getConfusions>> | null = null;
  let error = "";
  try {
    data = await getConfusions();
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  const words = data?.words ?? [];
  const stats = kindStats(words);
  const total = stats.reduce((n, s) => n + s.count, 0);

  return (
    <>
      <Link href="/review" className="mb-1 inline-flex items-center gap-0.5 text-sm font-semibold text-accent">
        <Icon name="back" size={16} stroke={2.2} />
        複習
      </Link>
      <h1 className="text-[28px] leading-[34px] font-bold">常搞混的單字</h1>
      <p className="mt-1 mb-4 text-sm text-muted">
        {data ? `${md(data.from)} 以後` : "最近 90 天"}日文單字的選擇題選錯、聽寫寫錯（自動比對判錯的）
      </p>

      {error ? (
        <StatusMessage title="讀不到作答紀錄" body={error} />
      ) : words.length === 0 ? (
        <StatusMessage title="還沒有資料" body="做單字選擇題或聽寫答錯時，選的答案會記在作答紀錄，這裡就會整理出來。" />
      ) : (
        <>
          <section className="card mb-3 px-4 py-3">
            <h2 className="text-[13px] font-bold text-ink-2">錯在哪（共 {total} 次）</h2>
            <div className="mt-2 space-y-1.5">
              {stats.map((s) => (
                <div key={s.kind} className="flex items-center gap-2 text-[13px]">
                  <span className="w-12 shrink-0 font-semibold">{s.kind}</span>
                  <span className="h-2 rounded-full bg-bad" style={{ width: `${Math.max((s.count / stats[0].count) * 70, 3)}%` }} />
                  <span className="text-muted tabular-nums">{s.count}</span>
                </div>
              ))}
            </div>
          </section>
          <div className="mb-4 grid grid-cols-2 gap-2">
            <Link href={practice("choice")} className="rounded-2xl bg-accent py-3 text-center font-semibold text-on-accent">
              練習這些（選擇）
            </Link>
            <Link href={practice("fill")} className="rounded-2xl border border-line py-3 text-center font-semibold">
              練習這些（填空）
            </Link>
          </div>
          <ul className="space-y-2.5">
            {words.slice(0, SHOW).map((w) => (
              <li key={w.id} className="card px-4 py-3">
                <div className="flex items-baseline justify-between gap-2">
                  <a href={w.url} target="_blank" rel="noreferrer" className="text-lg font-bold" lang="ja">
                    {w.word}
                  </a>
                  <span className="shrink-0 text-xs text-muted tabular-nums">
                    錯 {w.count} 次・{md(w.last)}
                  </span>
                </div>
                <p className="text-sm font-medium text-ok" lang="ja">
                  ✓ {[w.reading, w.meaning].filter(Boolean).join("　")}
                </p>
                <ul className="mt-1 space-y-0.5 text-sm">
                  {w.wrong.map((x) => (
                    <li key={x.text} className="flex items-baseline gap-2">
                      <span className="text-bad" lang="ja">
                        ✗ {x.text}
                      </span>
                      <span className="rounded-full bg-bad-soft px-2 text-xs text-bad">{x.kind}</span>
                      {x.count > 1 && <span className="text-xs text-muted">×{x.count}</span>}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          {words.length > SHOW && <p className="mt-3 text-center text-xs text-muted">只列錯最多的 {SHOW} 個（共 {words.length} 個）</p>}
        </>
      )}
    </>
  );
}
