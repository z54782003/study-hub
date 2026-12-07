// 動詞活用：從單字庫的動詞（日文活用＝五段／一段／サ変／カ変）依規則算出各種形。
// 單字庫的寫法有三種：「読む」「読みます（読む）」「読みます［読む］」，先統一成辭書形。

export type VerbClass = "五段" | "一段" | "サ変" | "カ変";
export const VERB_CLASSES: VerbClass[] = ["五段", "一段", "サ変", "カ変"];
/** 課本的叫法：G1＝五段、G2＝一段、G3＝サ変・カ変 */
export const GROUP_OF: Record<VerbClass, "G1" | "G2" | "G3"> = { 五段: "G1", 一段: "G2", サ変: "G3", カ変: "G3" };

export const FORMS = ["ます", "ない", "て", "た", "可能", "意向", "條件", "受身", "命令", "禁止", "尊敬"] as const;
export type VerbForm = (typeof FORMS)[number];

export const FORM_LABEL: Record<VerbForm, string> = {
  ます: "ます形",
  ない: "ない形",
  て: "て形",
  た: "た形",
  可能: "可能形",
  意向: "意向形",
  條件: "條件形（〜ば）",
  受身: "受身形",
  命令: "命令形",
  禁止: "禁止形",
  尊敬: "尊敬動詞",
};

export const FORM_RULE: Record<VerbForm, string> = {
  ます: "G1：う段→い段＋ます（書く→書きます）／G2：去る＋ます／G3：します・きます",
  ない: "G1：う段→あ段＋ない（う→わ：買う→買わない）／ある→ない／G2：去る＋ない／G3：しない・こない",
  て: "G1：う・つ・る→って／む・ぶ・ぬ→んで／く→いて／ぐ→いで／す→して（行く→行って）／G2：去る＋て／G3：して・きて",
  た: "て形的て→た、で→だ",
  可能: "G1：う段→え段＋る（書ける）／G2：去る＋られる／G3：できる・こられる",
  意向: "G1：う段→お段＋う（書こう）／G2：去る＋よう／G3：しよう・こよう",
  條件: "G1：う段→え段＋ば（書けば）／G2：去る＋れば／G3：すれば・くれば",
  受身: "G1：ない形去ない＋れる（使わない→使われる、待たない→待たれる）／G2：去る＋られる（食べる→食べられる、見る→見られる）／G3：来る→こられる、する→される",
  命令: "G1：う段→え段（書け）／G2：去る＋ろ／G3：しろ・こい",
  禁止: "辭書形＋な（書くな・食べるな・するな・くるな）",
  尊敬: "特別尊敬動詞：いらっしゃる・召し上がる・おっしゃる・ご覧になる・なさる・くださる…",
};

/** 每個形是什麼意思、常接哪些句型（變化表規則卡上方的說明） */
export const FORM_MEANING: Record<VerbForm, { meaning: string; uses: string[]; example: [ja: string, zh: string] }> = {
  ます: { meaning: "禮貌的說法（です・ます體），對老師、陌生人、正式場合用", uses: ["〜ません：不～", "〜ました：～了", "〜ましょう：～吧"], example: ["毎日日本語を勉強します。", "我每天念日文。"] },
  ない: { meaning: "否定「不～」（常體）", uses: ["〜ないでください：請不要～", "〜なければなりません：必須～", "〜なくてもいい：不～也可以"], example: ["お酒を飲まない。", "不喝酒。"] },
  て: { meaning: "把動作連起來「～然後～」，也是很多句型的基礎", uses: ["〜てください：請～", "〜ています：正在～／～的狀態", "〜てもいい：可以～", "〜てはいけない：不可以～"], example: ["朝ご飯を食べて、学校に行きます。", "吃了早餐，然後去學校。"] },
  た: { meaning: "過去、完成「～了」（常體）", uses: ["〜たことがある：曾經～過", "〜たほうがいい：最好～", "〜たら：如果～／～之後"], example: ["昨日映画を見た。", "昨天看了電影。"] },
  可能: { meaning: "「能～、會～」能力或可能", uses: ["對象常用「が」：漢字が読める", "〜ようになる：變得會～"], example: ["ひらがなが書ける。", "會寫平假名。"] },
  意向: { meaning: "「～吧」常體的邀約，或說自己的打算", uses: ["〜ようと思う：打算～", "〜ようとする：正要～／試著～"], example: ["一緒に帰ろう。", "一起回去吧。"] },
  條件: { meaning: "「如果～的話」（〜ば）", uses: ["〜ばいい：～就好", "〜ば〜ほど：越～越～"], example: ["急げば間に合う。", "快一點的話來得及。"] },
  受身: { meaning: "站在「被做的人」的立場說（10課）：AはBに〜られる＝A 被 B ～，做動作的人用「に」；7課也當尊敬語學過（帰られます＝お帰りになります）", uses: ["被別人做：子供はお母さんに褒められた", "自己的東西・身體被做：（私は）隣の人に足を踏まれた／蚊に腕を刺された（東西用「を」，要說出被做了什麼）", "⚠️〜てもらいました 不是受身：被拜託＝頼まれました", "尊敬語（7課）：よく本を読まれますか／勉強されていますか", "同一個形要分：被動・尊敬・可能（見られる＝被看／看得到）"], example: ["子供はお母さんに褒められました。", "小孩被媽媽稱讚了。"] },
  命令: { meaning: "強烈的命令「給我～！」，很不禮貌", uses: ["多見於標語、運動比賽加油、男性間的口語", "平常請別人做事用〜てください"], example: ["早く起きろ！", "快給我起來！"] },
  禁止: { meaning: "強烈的禁止「不准～！」（辭書形＋な）", uses: ["多見於標誌、警告", "客氣的說法是〜ないでください"], example: ["ここで泳ぐな。", "不准在這裡游泳。"] },
  尊敬: { meaning: "尊敬語：抬高對方的動作，對客人、上司、老師用", uses: ["只換動詞本身：行く・来る・いる→いらっしゃる", "一般動詞：お＋ます形＋になる"], example: ["先生がいらっしゃいました。", "老師來了。"] },
};

/** 規則卡只顯示某一組：「G1：…／…／G2：…」切成各組；沒有分組的規則（た形、禁止、尊敬）整句回傳 */
export function groupRule(form: VerbForm, group: "G1" | "G2" | "G3"): string[] {
  const parts = FORM_RULE[form].split("／");
  if (!parts.some((p) => /^G[123]：/.test(p))) return parts;
  const out: string[] = [];
  let cur = "";
  for (const p of parts) {
    const m = p.match(/^(G[123])：(.*)$/);
    if (m) cur = m[1];
    if (cur === group) out.push(m ? m[2] : p);
  }
  return out;
}

export type Verb = {
  id: string;
  /** 辭書形（漢字），例：読む、勉強する */
  dict: string;
  /** 辭書形讀音（平假名），例：よむ、べんきょうする */
  reading: string;
  cls: VerbClass;
  meaning: string;
  /** 本身就是可能形（見られる、聞き取れる）：沒有可能／受身／意向／命令形 */
  potential?: boolean;
};

// 可能動詞不再變這幾個形（「見られられる」不自然）
const NOT_FOR_POTENTIAL = new Set<string>(["可能", "受身", "意向", "命令", "禁止"]);

// ── 沒有這個形的動詞（2026-11-29 全部 497 個動詞掃過一遍）──────────────
const NONVOLITIONAL: VerbForm[] = ["可能", "意向", "命令", "禁止"];
const NO_FORMS: [dicts: string[], forms: VerbForm[]][] = [
  // 本身就是可能的意思：できる＝する的可能形；分かれる／見えられる是錯的
  [["できる", "分かる", "わかる", "見える", "聞こえる", "要る"], ["可能", "受身", "意向", "命令", "禁止"]],
  // ある：あれる、あられる不存在；あろう、あれ是文言
  [["ある"], ["可能", "受身", "意向", "命令", "禁止"]],
  // 不是自己能控制的（自然現象、狀態變化）：咲ける、降ろう、晴れろ 不用
  [
    [
      "なくなる", "亡くなる", "かかる", "たまる", "やむ", "乾く", "渇く", "咲く", "困る", "始まる", "止まる", "閉まる", "決まる",
      "治る", "減る", "降る", "鳴る", "空く", "見つかる", "違う", "間に合う", "役に立つ", "風邪をひく", "冷える", "切れる", "割れる",
      "倒れる", "増える", "壊れる", "売れる", "汚れる", "溶ける", "焦げる", "燃える", "生まれる", "疲れる", "破れる", "折れる",
      "晴れる", "取れる", "ぬれる", "モテる", "もてる", "増加する", "沸騰する", "流行する", "故障する", "夏バテする", "怪我をする",
    ],
    NONVOLITIONAL,
  ],
  [["似る", "足りる"], ["可能", "受身", "意向", "命令", "禁止"]],
  // 尊敬語：いらっしゃれる、おっしゃられる 不存在；ご覧になる的命令是「ご覧なさい」
  [["いらっしゃる", "おっしゃる", "くださる", "なさる", "召し上がる"], ["可能", "受身", "意向", "禁止"]],
  [["ご覧になる"], ["可能", "受身", "意向", "命令", "禁止"]],
  // 謙讓語：自己的動作，不會被動、不會命令自己（いただける 是常用的，留著）
  [["いただく"], ["受身", "命令", "禁止"]],
  [["いたす", "申す", "参る", "存じる", "拝見する"], ["可能", "受身", "命令", "禁止"]],
  // くれる：くれられる 不存在
  [["くれる"], ["可能", "受身"]],
];
const NO_FORM = new Map<string, Set<VerbForm>>();
for (const [dicts, forms] of NO_FORMS) for (const d of dicts) NO_FORM.set(d, new Set([...(NO_FORM.get(d) ?? []), ...forms]));

/** 這個動詞沒有這個形（可能動詞、無意志動詞、敬語…） */
export function hasNoForm(v: Pick<Verb, "dict" | "potential">, form: VerbForm): boolean {
  return (!!v.potential && NOT_FOR_POTENTIAL.has(form)) || !!NO_FORM.get(v.dict)?.has(form);
}

// ── 從單字庫的寫法取出辭書形 ─────────────────────────────

const BRACKET = /[［\[（(]([^］\]）)]+)[］\]）)]\s*$/;

const I_TO_U: Record<string, string> = {
  い: "う", き: "く", ぎ: "ぐ", し: "す", ち: "つ", に: "ぬ", び: "ぶ", み: "む", り: "る",
};

/** ます形 → 辭書形（只處理結尾） */
function fromMasu(s: string, cls: VerbClass): string {
  const stem = s.replace(/ます$/, "");
  if (cls === "サ変") return stem.replace(/し$/, "") + "する";
  if (cls === "カ変") return stem.replace(/き$/, "") + (/[来來]$/.test(stem) ? "る" : "くる");
  if (cls === "一段") return stem + "る";
  const last = stem.slice(-1);
  return I_TO_U[last] ? stem.slice(0, -1) + I_TO_U[last] : stem;
}

function toDict(s: string, cls: VerbClass): string {
  s = s.trim();
  if (s.endsWith("ます")) return fromMasu(s, cls);
  if (cls === "サ変" && !/する$/.test(s)) return s + "する";
  return s;
}

// サ変的外來語（リサイクルする）讀音是片假名，也算
const isKana = (s: string) => /^[ぁ-ゟ゠-ヿ]+$/.test(s);

/**
 * 單字「読みます［読む］」、讀音「よみます［よむ］」→ { dict: 読む, reading: よむ }。
 * 括號裡是辭書形就用括號裡的；沒有括號就從ます形推回去。看不懂的回傳 null。
 */
export function parseVerb(word: string, reading: string, cls: VerbClass): { dict: string; reading: string; cls: VerbClass } | null {
  // 「あそびます／あそぶ」：斜線後面是辭書形
  const lastPart = (x: string) => x.split(/[／/]/).map((t) => t.trim()).filter(Boolean).at(-1) ?? "";
  const inner = (m: RegExpMatchArray | null) => (m ? m[1].replace(/^[辭辞]書形[：:]\s*/, "").trim() : null);
  // 括號裡是辭書形（読みます（読む））才拿來用；「かける（電話を）」這種用法說明就忽略
  const wInRaw = inner(word.match(BRACKET));
  const wIn = wInRaw && /[うくぐすつぬぶむる]$/.test(wInRaw) ? wInRaw : null;
  const rIn = inner(reading.match(BRACKET));
  // 「あいさつ・する」「お祝い・する」：單字庫用「・」隔開名詞和する，變化時拿掉
  let w = (wIn ?? lastPart(word.replace(BRACKET, ""))).replace(/・/g, "").trim();
  let r = lastPart(reading.replace(BRACKET, "")).replace(/・/g, "");
  // 讀音括號裡是平假名辭書形（よみます［よむ］）就直接用；是漢字（よみます（読む））就從ます形推
  if (rIn && isKana(rIn)) r = rIn.replace(/・/g, "");
  w = toDict(w, cls);
  r = toDict(r, cls);
  if (!w || !r || !isKana(r)) return null;
  // 漢字和讀音的結尾要對得上（送假名），不然算不出漢字版本
  if (w.slice(-1) !== r.slice(-1)) return null;
  // 「入ってくる」常被標成五段，其實是カ変
  if (cls === "五段" && r.endsWith("てくる")) cls = "カ変";
  return { dict: w, reading: r, cls };
}

// ── 活用 ─────────────────────────────────────────────

const ROW: Record<string, [a: string, i: string, e: string, o: string]> = {
  う: ["わ", "い", "え", "お"],
  く: ["か", "き", "け", "こ"],
  ぐ: ["が", "ぎ", "げ", "ご"],
  す: ["さ", "し", "せ", "そ"],
  つ: ["た", "ち", "て", "と"],
  ぬ: ["な", "に", "ね", "の"],
  ぶ: ["ば", "び", "べ", "ぼ"],
  む: ["ま", "み", "め", "も"],
  る: ["ら", "り", "れ", "ろ"],
};

const TE: Record<string, string> = { う: "って", つ: "って", る: "って", む: "んで", ぶ: "んで", ぬ: "んで", く: "いて", ぐ: "いで", す: "して" };

// いらっしゃる・おっしゃる・くださる・なさる・ござる：ます形與命令形是「い」
const HONORIFIC_GODAN = /(いらっしゃる|おっしゃる|くださる|なさる|ござる)$/;

/** 平假名辭書形 → 該形（只有讀音），沒有這個形回傳 null */
function conjugateKana(r: string, cls: VerbClass, form: Exclude<VerbForm, "尊敬">): string | null {
  if (cls === "サ変") {
    const s = r.replace(/する$/, "");
    const t: Record<typeof form, string> = {
      ます: "します", ない: "しない", て: "して", た: "した", 可能: "できる", 意向: "しよう",
      條件: "すれば", 受身: "される", 命令: "しろ", 禁止: "するな",
    };
    return s + t[form];
  }
  if (cls === "カ変") {
    const s = r.replace(/くる$/, "");
    const t: Record<typeof form, string> = {
      ます: "きます", ない: "こない", て: "きて", た: "きた", 可能: "こられる", 意向: "こよう",
      條件: "くれば", 受身: "こられる", 命令: "こい", 禁止: "くるな",
    };
    return s + t[form];
  }
  if (cls === "一段") {
    // くれる 的命令形是「くれ」（不是くれろ）
    if (r === "くれる" && form === "命令") return "くれ";
    const s = r.replace(/る$/, "");
    const t: Record<typeof form, string> = {
      ます: "ます", ない: "ない", て: "て", た: "た", 可能: "られる", 意向: "よう",
      條件: "れば", 受身: "られる", 命令: "ろ", 禁止: "るな",
    };
    return s + t[form];
  }
  // 五段
  const last = r.slice(-1);
  const row = ROW[last];
  if (!row) return null;
  const s = r.slice(0, -1);
  const [a, i, e, o] = row;
  const honorific = HONORIFIC_GODAN.test(r);
  const iku = r.endsWith("いく"); // 行く（含 出ていく）的て形是「いって」
  switch (form) {
    case "ます":
      return s + (honorific ? "い" : i) + "ます";
    case "ない":
      return r === "ある" ? "ない" : s + a + "ない";
    case "て":
      return s + (iku ? "って" : TE[last]);
    case "た":
      return s + (iku ? "って" : TE[last]).replace(/て$/, "た").replace(/で$/, "だ");
    case "可能":
      return s + e + "る";
    case "意向":
      return s + o + "う";
    case "條件":
      return s + e + "ば";
    case "受身":
      return s + a + "れる";
    case "命令":
      return s + (honorific ? "い" : e);
    case "禁止":
      return r + "な";
  }
}

// 尊敬動詞（特別形）。同音動詞很多（切る／要る／練る…），所以有漢字的動詞用辭書形寫法比對，
// 只寫假名的動詞才退回讀音比對。
type Honorific = { reading: string; word: string };
const HONORIFIC_DEF: { reading: string; dicts: string[]; to: Honorific }[] = [
  { reading: "いく", dicts: ["行く"], to: { reading: "いらっしゃる", word: "いらっしゃる" } },
  { reading: "くる", dicts: ["来る", "來る"], to: { reading: "いらっしゃる", word: "いらっしゃる" } },
  { reading: "いる", dicts: ["居る"], to: { reading: "いらっしゃる", word: "いらっしゃる" } },
  { reading: "たべる", dicts: ["食べる"], to: { reading: "めしあがる", word: "召し上がる" } },
  { reading: "のむ", dicts: ["飲む"], to: { reading: "めしあがる", word: "召し上がる" } },
  { reading: "いう", dicts: ["言う"], to: { reading: "おっしゃる", word: "おっしゃる" } },
  { reading: "みる", dicts: ["見る"], to: { reading: "ごらんになる", word: "ご覧になる" } },
  { reading: "する", dicts: [], to: { reading: "なさる", word: "なさる" } },
  { reading: "くれる", dicts: ["呉れる"], to: { reading: "くださる", word: "くださる" } },
  { reading: "ねる", dicts: ["寝る"], to: { reading: "おやすみになる", word: "お休みになる" } },
  { reading: "しっている", dicts: ["知っている"], to: { reading: "ごぞんじだ", word: "ご存じだ" } },
  { reading: "きる", dicts: ["着る"], to: { reading: "おめしになる", word: "お召しになる" } },
];
const HAS_KANJI = /[\u3400-\u9fff々]/;

function honorificOf(v: Pick<Verb, "dict" | "reading">): Honorific | null {
  const kanaOnly = !HAS_KANJI.test(v.dict);
  const hit = HONORIFIC_DEF.find((h) => (kanaOnly ? h.reading === v.reading : h.dicts.includes(v.dict)));
  return hit?.to ?? null;
}

export type Conjugated = { word: string; reading: string };

/** 某個動詞的某一形；沒有（例如沒有特別尊敬形）回傳 null */
export function conjugate(v: Pick<Verb, "dict" | "reading" | "cls" | "potential">, form: VerbForm): Conjugated | null {
  if (hasNoForm(v, form)) return null;
  if (form === "尊敬") return honorificOf(v);
  const r = conjugateKana(v.reading, v.cls, form);
  if (!r) return null;
  // 漢字版：讀音裡會變的部分接在漢字詞幹後面
  let keep = 0; // 漢字詞與讀音結尾相同的假名數
  while (keep < v.dict.length && keep < v.reading.length && v.dict.at(-1 - keep) === v.reading.at(-1 - keep)) keep++;
  if (v.cls === "カ変" && /[来來]る$/.test(v.dict)) {
    // 来る：漢字不變，讀音的第一個假名（く／こ／き）藏在漢字裡
    const base = v.dict.slice(0, -2);
    const kanaBase = v.reading.slice(0, -2);
    return { word: base + "来" + r.slice(kanaBase.length + 1), reading: r };
  }
  const stemWord = v.dict.slice(0, v.dict.length - keep);
  const stemKana = v.reading.slice(0, v.reading.length - keep);
  if (!r.startsWith(stemKana)) return { word: r, reading: r };
  return { word: stemWord + r.slice(stemKana.length), reading: r };
}

/** 作答可接受漢字或假名寫法；忽略空白和句點 */
export function checkConjugation(answer: string, right: Conjugated): boolean {
  const n = (s: string) => s.normalize("NFKC").replace(/[\s。、.]/g, "");
  const a = n(answer);
  return a === n(right.word) || a === n(right.reading);
}

/** 哪些形適用這類動詞（尊敬只限特別形） */
export function formsFor(v: Pick<Verb, "dict" | "reading" | "potential">, forms: readonly VerbForm[]): VerbForm[] {
  return forms.filter((f) => !hasNoForm(v, f) && (f !== "尊敬" || Boolean(honorificOf(v))));
}

// ── 分類提示：哪些動詞要特別記 ────────────────────────────

const I_ROW = new Set([..."いきぎしじちぢにひびぴみりゐ"]);
const E_ROW = new Set([..."えけげせぜてでねへべぺめれゑ"]);
/** 「る」前面那個假名 */
const beforeRu = (r: string) => (r.endsWith("る") ? r.at(-2) ?? "" : "");

/** G2 裡「い段＋る」的（見る、起きる、借りる…）：比「え段＋る」少，要特別記 */
export function isIRowIchidan(v: Pick<Verb, "reading" | "cls">): boolean {
  return v.cls === "一段" && I_ROW.has(beforeRu(v.reading));
}

/** 看起來像 G2（い段／え段＋る）其實是 G1 的（帰る、入る、知る、走る、切る…） */
export function looksLikeIchidan(v: Pick<Verb, "reading" | "cls">): boolean {
  const k = beforeRu(v.reading);
  return v.cls === "五段" && (I_ROW.has(k) || E_ROW.has(k));
}

/** 這個動詞在這個形有沒有例外；有的話回傳說明 */
export function formException(v: Pick<Verb, "reading" | "cls">, form: VerbForm): string | null {
  const r = v.reading;
  if (v.cls !== "五段") return null;
  if (r.endsWith("いく") && (form === "て" || form === "た")) return "行く的て形是「行って」，不是「行いて」";
  if (r === "ある" && form === "ない") return "ある的ない形是「ない」";
  if (/(いらっしゃる|おっしゃる|くださる|なさる|ござる)$/.test(r) && (form === "ます" || form === "命令"))
    return "敬語動詞：る→い（いらっしゃいます／いらっしゃい）";
  if (r.endsWith("う") && (form === "ない" || form === "受身")) return "う結尾：う→わ（買わない、言われる）";
  return null;
}

/** 變化表與練習用：這個動詞要不要標「特殊」，以及原因 */
export function specialNote(v: Pick<Verb, "reading" | "cls">, form: VerbForm): string | null {
  if (looksLikeIchidan(v)) return "長得像 G2，其實是 G1";
  if (isIRowIchidan(v)) return "い段＋る 的 G2";
  return formException(v, form);
}
