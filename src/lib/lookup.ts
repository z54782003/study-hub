// 查單字（右下角＋選單「查單字」）：只查自己的單字庫、N3 單字、漢字庫，不連外部字典。

/** 查詢字串整理：去掉前後空白、全形空白，太長的截掉 */
export function cleanQuery(q: string): string {
  return q.replace(/　/g, " ").trim().slice(0, 40);
}

/** 有假名或漢字就當日文（加入單字庫時用） */
export const isJapanese = (s: string): boolean => /[぀-ヿ㐀-鿿]/.test(s);

/** 一組欄位的分數：完全一樣 0 → 開頭一樣 1 → 其他 2（意思用、分開的，其中一個一樣也算完全一樣） */
export function matchRank(q: string, fields: string[]): number {
  const k = q.toLowerCase();
  const fs = fields.filter(Boolean).map((f) => f.toLowerCase());
  if (fs.some((f) => f === k || f.split(/[、,，;；/／]\s*/).includes(k))) return 0;
  if (fs.some((f) => f.startsWith(k))) return 1;
  return 2;
}

/**
 * 排序：完全一樣 → 開頭一樣 → 其他；同一級裡，字或讀音對到的排在只有意思對到的前面
 * （查「降」：降りる 在 lower（降低）前面）。
 */
export function byRank<T>(q: string, items: T[], word: (x: T) => string[], meaning: (x: T) => string[] = () => []): T[] {
  const score = (x: T) => Math.min(matchRank(q, word(x)) * 2, matchRank(q, meaning(x)) * 2 + 1);
  // 同分：字短的在前（查「食べ」：食べる 在 食べ放題 前面），再照原本順序
  const len = (x: T) => (word(x)[0] ?? "").length;
  return items
    .map((x, i) => ({ x, i, r: score(x), n: len(x) }))
    .sort((a, b) => a.r - b.r || a.n - b.n || a.i - b.i)
    .map((a) => a.x);
}

/** 單字卡網址：日文有課次（初中級 L10）→ 那課的單字卡；英文有 CEFR → 那一級；其他沒有卡片頁 */
export function vocabCardHref(v: { id: string; lang: "ja" | "en"; lesson: string | null; cefr?: string | null }): string | null {
  if (v.lang === "ja") {
    const m = v.lesson?.match(/^(初級|初中級) L(\d+)$/);
    return m ? `/ja/words?level=${encodeURIComponent(m[1])}&lesson=${m[2]}&sec=all&w=${v.id}` : null;
  }
  return v.cefr === "B1" || v.cefr === "B2" ? `/en/words?level=${v.cefr}&sec=all&w=${v.id}` : null;
}

/** 漢字庫的例詞裡，跟查詢有關的那幾個（查「降」→ 全部；查「降ります」→ 只留那個詞） */
export function matchingExamples<E extends { word: string; reading: string; zh: string }>(q: string, kanji: string, examples: E[]): E[] {
  if (kanji === q || kanji.includes(q)) return examples;
  const hit = examples.filter((e) => [e.word, e.reading, e.zh].some((f) => f.includes(q)));
  return hit.length ? hit : examples;
}
