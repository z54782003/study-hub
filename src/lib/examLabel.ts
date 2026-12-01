// 今日頁用的考試短名：「動詞の形テスト／ビジネス日本語アチーブ」→「動詞の形・ビジネス」。
// 今日頁考試格子改用下面的 examParts（名稱＋範圍）；短名留給待辦說明。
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

// 今日頁考試卡：一場考試拆成「哪一種考試＋考什麼」（名稱和範圍都用「／」分開，一一對應）
const LABEL: [RegExp, string][] = [
  [/^ビジネス日本語アチーブ$/, "ビジネス日本語テスト"],
  [/^アチーブテスト$/, "アチーブテスト"],
  [/^動詞の形テスト$/, "動詞の形テスト"],
  [/^漢字テスト$/, "漢字テスト"],
];

export function examParts(exam: { name: string; scope: string }): { label: string; scope: string }[] {
  const names = exam.name.split("／").map((s) => s.trim());
  const scopes = exam.scope.split("／").map((s) => s.trim());
  return names.map((n, i) => {
    const label = LABEL.find(([re]) => re.test(n))?.[1] ?? n;
    // 名稱和範圍數量對不上時，範圍整串放在最後一個
    let scope = names.length === scopes.length ? scopes[i] : i === names.length - 1 ? exam.scope : "";
    if (label.startsWith("ビジネス")) scope = scope.replace(/^ビジネス\s*/, "");
    return { label, scope };
  });
}
