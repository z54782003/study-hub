// 單字庫「搭配・用法」欄：「目標を立てる：訂目標／目標を達成する：達成目標」→ 一列一個搭配
// 「・⚠️畑 單獨讀 はたけ…」這種提醒整行一列（note），不拆日文／中文
export type Usage = { ja: string; zh: string; note?: true };

export function parseUsage(s: string): Usage[] {
  return s
    .split("\n")
    // 舊格式一行塞好幾個搭配，用「／」隔開；「・」開頭的新格式一行一個，「／」是「天氣好／不好」這種內文，不切
    .flatMap((line) => (/^\s*[・•]/.test(line) ? [line] : line.split("／")))
    .map((x) =>
      x
        .trim()
        // 舊資料寫成「・搭配：目標を立てる——訂立目標」：去掉開頭的「・」「搭配：」
        .replace(/^[・•]\s*/, "")
        .replace(/^搭配[：:]\s*/, ""),
    )
    .filter(Boolean)
    .map((x): Usage => {
      if (/^⚠️?/.test(x)) return { ja: x.replace(/^⚠️?\s*/, ""), zh: "", note: true };
      // 外來語的「語源：英語 accessory（配件）」也整行顯示
      if (/^語源[：:]/.test(x)) return { ja: x, zh: "", note: true };
      // 分隔：「：」「＝」「——」「—」（不會跟長音「ー」搞混）或前後有空白的「-」
      const m = x.match(/^(.+?)\s*(?:[：:＝=]|——|—|\s[-–]\s)\s*(.+)$/);
      return m ? { ja: m[1], zh: m[2] } : { ja: x, zh: "" };
    });
}

/** 提醒「相關：落（お）ちる（自）」：括號裡不是讀音（有假名以外的字）的是中文補充，分出來好用不同顏色 */
export function glossParts(text: string): { text: string; zh: boolean }[] {
  return text
    .split(/([（(][^）)]*[^\u3040-\u30ffー・（()）][^）)]*[）)])/)
    .filter(Boolean)
    .map((t) => ({ text: t, zh: /^[（(]/.test(t) && !/^[（(][\u3040-\u30ffー・]+[）)]$/.test(t) }));
}

/** 搭配、相關要念出來的日文：去掉中文補充（（自）（牙醫））、↔、〈〉；「〜」念成停頓、後面的助詞照念（〜からいらっしゃる → からいらっしゃる），〜にくい、〜ていない 這種接詞尾的句型不念；「・」「／」念成停頓 */
export function usageSpeech(text: string): string {
  const ja = glossParts(text)
    .filter((p) => !p.zh)
    .map((p) => p.text)
    .join("");
  // 「〜」後面直接接詞尾的句型（ちょっと〜にくい、まだ〜ていない、必ず〜ます）念出來不自然（にくい 會變成「憎い」的高低音），不念（不顯示喇叭）
  if (/[〜～](?:にくい|やすい|づらい|すぎ|て|た(?!び|くさん|め)|ない|ます|ところ|そう|られ|する)/.test(ja)) return "";
  // 句型公式（V＋やすい、N＋の）也不念：念出來會變成「ブイ たす やすい」
  if (/[＋+]/.test(ja)) return "";
  return ja
    // 「〜」念成停頓，後面的助詞照念（2026-12-02 使用者要整句都念）：〜からいらっしゃる → からいらっしゃる、
    // 〜を〜にかける → を、にかける、出身地は〜です → 出身地は、です（以前連助詞一起拿掉，「で」也被吃掉變成「出身地はす」）
    .replace(/[〜～]/g, "、")
    .replace(/[↔〈〉]/g, "")
    .replace(/\s*[・／]\s*/g, "、")
    .replace(/、{2,}/g, "、")
    .replace(/^、+|、+$/g, "")
    .trim();
}

/** 這一行搭配要念的日文（單字卡的喇叭和預先產生的發音檔共用）：搭配念日文部分；提醒只有「相關：」念；空字串＝不念 */
export function usageLineSpeech(u: Usage): string {
  if (!u.note) return usageSpeech(u.ja);
  // 「相關：歩道（ほどう）：人行道」第二個「：」後面是中文翻譯，不念
  return /^相關[：:]/.test(u.ja) ? usageSpeech(u.ja.replace(/^相關[：:]\s*/, "").replace(/\s*[：:].*$/, "")) : "";
}

/** 「搭配・用法」整欄要念的句子（去掉 ます形、不念的提醒；重複的只算一次）：gen-audio 照這個產「搭配」音檔 */
export function usageSpeechTexts(usage: string): string[] {
  return [...new Set(parseUsage(splitMasu(usage).rest).map(usageLineSpeech).filter(Boolean))];
}

/** 單字只有假名（やめる、パーティー、メジャー(な)、シュート・する）：讀音就是單字本身 */
export function kanaOnly(word: string): boolean {
  const w = word.replace(/[（(][^）)]*[）)]/g, "").replace(/[・〜～~？?！!\s]/g, "");
  return !!w && /^[\u3040-\u30ffー]+$/.test(w);
}

/** 搭配・用法裡的「ます形：行きます」（或「・⚠️ます形：…」）拿出來，卡片上方另外顯示；其他行照舊 */
export function splitMasu(usage: string): { masu: string | null; rest: string } {
  let masu: string | null = null;
  const rest = usage
    .split("\n")
    .filter((line) => {
      const m = line.match(/^\s*(?:[・•]\s*)?(?:搭配[：:]\s*)?(?:⚠️?\s*)?ます形[：:]\s*(.+?)\s*$/);
      if (m && masu === null) {
        masu = m[1];
        return false;
      }
      return true;
    })
    .join("\n");
  return { masu, rest };
}

/**
 * ます形沒標讀音時，用單字和讀音欄補上：決める／きめる → 決（き）めます。
 * 只處理「一段漢字＋假名」的詞（行く、勉強する、風邪をひく）；来る的ます形念 き。
 */
export function masuRuby(masu: string, word: string, reading: string): string {
  if (/[（(]/.test(masu)) return masu;
  const w = word.replace(/[（(][^）)]*[）)]/g, "").trim();
  const m = w.match(/^([\u4e00-\u9fff々]+)([\u3040-\u309f]*)$/);
  if (!m || !masu.startsWith(m[1]) || /^[\u4e00-\u9fff々]/.test(masu.slice(m[1].length))) return masu;
  const r = reading.replace(/[（(［\[][^）)］\]]*[）)］\]]/g, "").split(/[／/・、,]/)[0].replace(/[.\-\s]/g, "");
  if (!r.endsWith(m[2]) || r.length <= m[2].length) return masu;
  const kana = w === "来る" ? "き" : r.slice(0, r.length - m[2].length);
  return `${m[1]}（${kana}）${masu.slice(m[1].length)}`;
}

/** 中文翻譯尾巴的「（自動詞）」「(他動詞)」拿出來，卡片上改用標籤顯示 */
export function verbType(meaning: string): { meaning: string; type: "自動詞" | "他動詞" | null } {
  const m = meaning.match(/^(.*?)\s*[（(]\s*([自他])動詞\s*[）)]\s*$/);
  return m ? { meaning: m[1], type: m[2] === "自" ? "自動詞" : "他動詞" } : { meaning, type: null };
}

/** 例句裡把單字本身標出來；找不到就整句一段 */
export function markWord(sentence: string, word: string): { text: string; hit: boolean }[] {
  let w = word.replace(/[（(].*$/, "").trim();
  // 動詞、形容詞在例句裡常變化：找不到就去掉結尾的假名再找（諦める→諦め）
  if (w && !sentence.includes(w) && /[\u3040-\u309f]$/.test(w) && w.length > 1) w = w.slice(0, -1);
  if (!w || !sentence.includes(w)) return [{ text: sentence, hit: false }];
  return sentence.split(w).flatMap((part, i) => (i === 0 ? [{ text: part, hit: false }] : [{ text: w, hit: true }, { text: part, hit: false }])).filter((p) => p.text);
}
