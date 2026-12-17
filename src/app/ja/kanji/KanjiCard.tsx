import { Ruby } from "@/components/Ruby";
import { Speak } from "@/components/Speak";
import { FavStar } from "@/components/FavStar";
import { speakableJa } from "@/lib/speech";
import type { KanjiItem } from "@/lib/types";
import { KanjiDetail } from "./KanjiDetail";

/** 漢字表一格（漢字表、收藏頁共用）：音訓、意思、例詞、字形提示、詳解，右上角星號收藏 */
export function KanjiCard({ k }: { k: KanjiItem }) {
  return (
    <li className="card p-3" lang="ja">
      <div className="flex gap-3">
        <span className="text-4xl leading-none font-bold">{k.kanji}</span>
        <div className="min-w-0 flex-1 text-sm">
          <div>
            <span className="mr-1 text-xs text-muted">音</span>
            {k.on || "—"}
          </div>
          <div>
            <span className="mr-1 text-xs text-muted">訓</span>
            {k.kun || "—"}
          </div>
          <div lang="zh-Hant">{k.meaning}</div>
        </div>
        <div className="-mt-1.5 -mr-1.5 flex shrink-0 items-start gap-0.5">
          {k.status && <span className="mt-2 h-fit rounded-full bg-bg px-2 py-0.5 text-xs text-muted">{k.status}</span>}
          <FavStar id={k.id} />
        </div>
      </div>
      {k.examples.length > 0 && (
        <ul className="mt-2 space-y-0.5 border-t border-line pt-2 text-sm">
          {k.examples.map((e, i) => (
            <li key={i} className="flex items-center gap-2">
              <span className="font-medium">{e.word}</span>
              <span className="text-muted">{e.reading}</span>
              <Speak text={speakableJa(e.reading, e.word)} audio={e.audio} />
              <span className="ml-auto text-right" lang="zh-Hant">
                {e.zh}
              </span>
            </li>
          ))}
        </ul>
      )}
      {(k.hint || k.confusable) && (
        <p className="mt-1.5 text-xs text-muted" lang="zh-Hant">
          <Ruby text={[k.hint, k.confusable && `易混淆：${k.confusable}`].filter(Boolean).join("　")} />
        </p>
      )}
      <KanjiDetail id={k.id} kanji={k.kanji} words={k.examples.map((e) => e.word)} />
    </li>
  );
}
