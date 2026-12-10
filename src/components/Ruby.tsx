import { explanationSegments, rubyParts, wordRubyParts, type RubyPart } from "@/lib/furigana";

function Parts({ parts }: { parts: RubyPart[] }) {
  return parts.map((p, i) => {
    // 不用 <ruby>（瀏覽器一律把漢字平均撐開）：讀音不比漢字寬就照常排；
    // 讀音（字級 0.5em）比漢字寬時才把這個詞撐到讀音寬度，免得和旁邊的讀音疊在一起（一生懸命（いっしょうけんめい）勉強（べんきょう））
    const wide = p.rt && [...p.rt].length * 0.5 > [...p.text].length;
    const body = p.rt ? (
      // leading-none：外框只包住字身，讀音貼在漢字正上方；不然行距大的地方（口說答え例 leading-loose）讀音會飄到靠近上一行
      <span className="relative inline-block text-center leading-none" style={wide ? { minWidth: `${[...p.rt].length * 0.5 + 0.2}em` } : undefined}>
        <span aria-hidden className="absolute bottom-full left-1/2 mb-[0.5em] -translate-x-1/2 text-[0.5em] leading-none font-normal whitespace-nowrap">
          {p.rt}
        </span>
        {p.text}
      </span>
    ) : (
      p.text
    );
    return p.hit ? (
      <b key={i} className="text-accent">
        {body}
      </b>
    ) : (
      <span key={i}>{body}</span>
    );
  });
}

/** 「漢字（かな）」顯示成漢字上方的小字讀音；word 有給就把單字標成強調色 */
export function Ruby({ text, word }: { text: string; word?: string }) {
  return <Parts parts={rubyParts(text, word)} />;
}

/** 單字和讀音分開存的（書く／かく）→ 漢字上方小字讀音，假名詞照原樣 */
export function WordRuby({ word, reading }: { word: string; reading: string }) {
  return <Parts parts={wordRubyParts(word, reading)} />;
}

/** 題庫解析：「」裡的日文顯示振假名，其他是中文說明照原樣 */
export function ExplanationText({ text }: { text: string }) {
  return explanationSegments(text).map((seg, i) => (seg.ruby ? <Ruby key={i} text={seg.text} /> : <span key={i}>{seg.text}</span>));
}
