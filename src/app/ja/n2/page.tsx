import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Ruby } from "@/components/Ruby";
import { Speak } from "@/components/Speak";
import { StatusMessage } from "@/components/StatusMessage";
import { getN2Grammar } from "@/lib/data";
import { hasReadings } from "@/lib/furigana";
import type { N2Item } from "@/lib/n2";
import { N2Status } from "./N2Status";

export const dynamic = "force-dynamic";
export const metadata = { title: "N2 文法・Study Hub" };

const plain = (s: string) => s.replace(/（[ぁ-ゖァ-ヺー]+）/g, "");

function Detail({ g }: { g: N2Item }) {
  return (
    <div className="space-y-2 text-sm">
      {g.connect && (
        <p>
          <span className="mr-2 text-xs font-bold text-muted">接續</span>
          <span lang="ja">{g.connect}</span>
        </p>
      )}
      {g.meaning && <p className="leading-relaxed">{g.meaning}</p>}
      {g.examples.length > 0 && (
        <ul className="space-y-2 border-t border-line pt-2">
          {g.examples.map((e) => (
            <li key={e.ja}>
              <span className="flex items-start gap-1">
                <span className={`flex-1 ${hasReadings(e.ja) ? "leading-[2.2]" : "leading-relaxed"}`} lang="ja">
                  <Ruby text={e.ja} />
                </span>
                <Speak text={plain(e.ja)} className="shrink-0" />
              </span>
              {e.zh && <span className="block text-xs text-muted">{e.zh}</span>}
            </li>
          ))}
        </ul>
      )}
      {g.confusable && (
        <p className="rounded-lg bg-due-soft px-3 py-2 text-[13px]">
          <span className="mr-1 font-bold text-due">易混淆</span>
          <span lang="ja">{g.confusable}</span>
        </p>
      )}
      {g.note && <p className="text-xs whitespace-pre-wrap text-muted">{g.note}</p>}
    </div>
  );
}

export default async function N2Page() {
  let data: Awaited<ReturnType<typeof getN2Grammar>> | null = null;
  let error = "";
  try {
    data = await getN2Grammar();
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  const items = data?.items ?? [];
  const learned = items.filter((i) => i.status && i.status !== "未學").length;

  return (
    <>
      <Link href="/ja" className="mb-1 inline-flex items-center gap-0.5 text-sm font-semibold text-accent">
        <Icon name="back" size={16} stroke={2.2} />
        日文
      </Link>
      <h1 className="text-[28px] leading-[34px] font-bold">N2 文法</h1>
      <p className="mt-1 mb-4 text-sm text-muted">{items.length ? `已學 ${learned}／${items.length} 個・依順序每天一個` : "4 月期（4/8 起）每天一個"}</p>

      {error ? (
        <StatusMessage title="讀不到 N2 文法" body={`請在 Notion 的「N2 文法」資料庫加上這個 integration 的連線。${error}`} />
      ) : items.length === 0 ? (
        <StatusMessage title="資料庫還是空的" body="Notion「N2 文法」資料庫建好了，內容由 Notion AI 補上後這裡就會出現。" />
      ) : (
        <>
          {data?.today && (
            <section className="card mb-4 space-y-3 p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-xs font-bold text-accent">今天的文型</h2>
                <a href={data.today.url} target="_blank" rel="noreferrer" className="text-xs text-muted">
                  Notion ↗
                </a>
              </div>
              <p className="text-2xl font-bold" lang="ja">
                {data.today.title}
              </p>
              <Detail g={data.today} />
              <N2Status id={data.today.id} status={data.today.status} />
            </section>
          )}
          <ul className="card divide-y divide-line">
            {items.map((g) => (
              <li key={g.id}>
                <details className="group px-4 py-3">
                  <summary className="flex cursor-pointer list-none items-baseline gap-2">
                    <span className="w-7 shrink-0 text-xs text-muted tabular-nums">{g.order ?? ""}</span>
                    <span className="min-w-0 flex-1 font-semibold" lang="ja">
                      {g.title}
                    </span>
                    <span className={`shrink-0 text-xs ${g.status === "忘記" ? "text-bad" : g.status && g.status !== "未學" ? "text-ok" : "text-muted"}`}>{g.status ?? "未學"}</span>
                  </summary>
                  <div className="mt-2 space-y-3 pl-9">
                    <Detail g={g} />
                    <N2Status id={g.id} status={g.status} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
