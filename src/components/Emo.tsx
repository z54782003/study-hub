// 手帳風線條圖示（OpenMoji 黑色線條版，CC BY-SA 4.0，圖檔在 public/emoji/）。
// 用 CSS mask 畫，顏色跟 currentColor：沒選＝淡灰、選了＝主題色，深色模式也看得清楚。
export type EmoName =
  | "grin" | "smile" | "neutral" | "confused" | "persevere"
  | "sun" | "moon" | "drop" | "run" | "book" | "write" | "sleep" | "steps"
  | "yen" | "notebook" | "check" | "headphones";

export function Emo({ name, size = 24, className = "", label }: { name: EmoName; size?: number; className?: string; label?: string }) {
  const url = `url(/emoji/${name}.svg)`;
  return (
    <span
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      className={`inline-block shrink-0 bg-current align-middle ${className}`}
      style={{
        width: size,
        height: size,
        maskImage: url,
        WebkitMaskImage: url,
        maskSize: "contain",
        WebkitMaskSize: "contain",
        maskRepeat: "no-repeat",
        WebkitMaskRepeat: "no-repeat",
        maskPosition: "center",
        WebkitMaskPosition: "center",
      }}
    />
  );
}
