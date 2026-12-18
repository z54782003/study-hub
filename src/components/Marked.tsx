import { Fragment } from "react";

/** 模擬卷題目裡【】標的是要考的詞：畫底線 */
export function Marked({ text }: { text: string }) {
  return text.split(/(【[^】]*】)/).map((s, i) =>
    s.startsWith("【") ? (
      <u key={i} className="decoration-2 underline-offset-4">
        {s.slice(1, -1)}
      </u>
    ) : (
      <Fragment key={i}>{s}</Fragment>
    ),
  );
}
