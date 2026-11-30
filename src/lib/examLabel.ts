// 今日頁用的考試短名：「動詞の形テスト／ビジネス日本語アチーブ」→「動詞の形・ビジネス」。
// 範圍（scope）不放今日頁，點進考試頁才看（使用者覺得太長）。
const SHORT: [RegExp, string][] = [
  [/^ビジネス日本語アチーブ$/, "ビジネス"],
  [/^アチーブテスト$/, "アチーブ"],
  [/^動詞の形テスト$/, "動詞の形"],
  [/^漢字テスト$/, "漢字"],
];

export function shortExamName(name: string): string {
  return name
    .split("／")
    .map((part) => SHORT.find(([re]) => re.test(part.trim()))?.[1] ?? part.trim())
    .join("・");
}
