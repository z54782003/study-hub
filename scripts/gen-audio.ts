/**
 * 日文發音音檔產生腳本（只在本機跑，不部署）。
 * 用 Mac 上的 VOICEVOX（http://localhost:50021）產生單字、例句和搭配・用法（一行一個）的 mp3，上傳到 Notion 單字庫的「發音檔」欄，
 * 並產生比對報告（CSV）。
 *
 * 準備：
 *   1. 打開 VOICEVOX App（引擎會在 localhost:50021）
 *   2. brew install ffmpeg
 *   3. study-hub 資料夾的 .env.local 有 NOTION_TOKEN（和 Vercel 上的同一個）
 *   4. npm install
 *
 * 用法：
 *   npm run gen-audio -- --voice-test
 *       三個角色各產同一組測試音檔（雨／飴、橋／箸、学生証、二十歳、今日＋兩句例句），只存在本機，不上傳。
 *   npm run gen-audio -- --lesson "初中級 L1" --speaker 春日部つむぎ
 *       產生並上傳一課；--dry-run 只比對讀音、出報告，不合成也不上傳。
 *   npm run gen-audio -- --all --speaker 春日部つむぎ
 *   npm run gen-audio -- --story --speaker 春日部つむぎ  （話読聞書短文的朗讀：一課一個 mp3，放在課文音檔頁，秒數寫進 lessonTiming.json；--book 初級 只做一本、--lesson 3 只做一課）
 *   npm run gen-audio -- --biz --speaker 春日部つむぎ    （ビジネス講義的スクリプト・範例會話每句一個音檔，放在講義頁的「發音檔」欄）
 *   npm run gen-audio -- --n3 --speaker 春日部つむぎ      （N3 單字・文型「📘 詳解」每句例句一個音檔，--only 文型／單字）
 *   npm run gen-audio -- --kanji --speaker 春日部つむぎ   （漢字庫「例詞」每一行、「📘 詳解」每句例句各一個音檔，放在漢字頁的「發音檔」欄）
 *       全部日文單字。可以隨時 Ctrl-C，做完手上那個字就停；再跑一次會從沒做完的接著做
 *       （Notion 上已經有、內容沒變的音檔不會重產也不會重傳）。
 *   --force 不管 Notion 上有沒有，全部重產；--limit N 只做前 N 個字。
 *   --page <page id>（可重複、或用逗號分隔）只做這幾頁；配 --force 重產比對規則改了之後會變的那幾個字。
 *
 * 輸出（audio-out/，不進 git）：
 *   report-*.csv       每個音檔一列：我的讀音、引擎讀音、聲調、引擎重音、判定
 *   keep-one-*.csv     原本靠 KEEP_ONE 照原字唸的例句（と聞いて、棚…），確認沒有唸壞
 *   files/<課次>/      這次產生的 mp3（檔名是單字＋種類），方便直接聽「需抽查」的
 *   voice-test/<角色>/ 角色試聽和該角色的利用規約
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Client, isFullPage } from "@notionhq/client";
import type { PageObjectResponse } from "@notionhq/client";
import {
  engineReading,
  finishSentence,
  hiraganaRetry,
  FIXED_READINGS,
  JA_AUDIO_RULES,
  contourText,
  keepOneHits,
  misalignedSegments,
  notation,
  preferLongVowels,
  parseSentence,
  PITCH_SHAPE,
  planSentence,
  planWord,
  rubyBeforeMisaligned,
  SENTENCE_VERDICT,
  SAY_AS_JA,
  sentenceInput,
  shapePitch,
  WORD_VERDICT,
  wordInput,
  affixInput,
  isAffix,
  mergePhrases,
  SENTENCE_SHAPE,
  sentenceHasWord,
  shapeWordInSentence,
  type EnginePhrase,
  type Seg,
} from "../src/lib/jaAudio";
import { readingKana } from "../src/lib/speech";
import {
  AUDIO_KINDS,
  AUDIO_PROPERTY,
  audioFileName,
  audioText,
  bizLineHash,
  contentHash,
  genHash,
  kanjiExampleText,
  detailExampleHash,
  parseAudioFileName,
  usageAudioTexts,
  type AudioKind,
  type AudioSource,
} from "../src/lib/jaAudioFiles";
import { bizSpeechLines, bizSpeechText, parseBizPage, type BizBlock } from "../src/lib/biz";
import { findChildPages } from "../src/lib/childPages";
import { parseDetail } from "../src/lib/n3Detail";
import { LESSON_AUDIO_PAGE, LESSON_AUDIO_PAGE_SHOKYU, TEXTBOOK_INDEX_PARENTS } from "../src/lib/config";
import { AUDIO_BOOKS, audioKey, parseIndexPage, storyKey, type AudioBook, type IndexBlock } from "../src/lib/lessonAudio";
import { lineHash, lineUnits, trackLines, type TimingEntry, type TimingFile } from "../src/lib/lessonTiming";

const VOCAB_DS = "e4612b22-a490-4ba2-9ef5-11b2f07f8ccb";
const VOICEVOX = process.env.VOICEVOX_URL ?? "http://localhost:50021";
const OUT = "audio-out";
const VOICE_TEST_SPEAKERS = ["春日部つむぎ", "冥鳴ひまり", "青山龍星"];
const KIND_LABEL: Record<AudioKind, string> = { w: "單字", e1: "例句1", e2: "例句2", u: "搭配", k: "例詞", b: "台詞", d: "詳解例句" };
const KANJI_DS = "a05cd8c3-2228-4aca-af1f-d7d6d95f3980";
const BIZ_DS = "432097c5-7668-812d-8ee6-000b60c6f821";
const N3_DS: Record<string, string> = { 文型: "52c28f1e-4088-493c-b5ca-80b45d62c37e", 單字: "3bf097c5-7668-8066-9f22-000b84caf01b" };
// 合成參數（改了會讓所有音檔重產）
const SYNTH = { speedScale: 1, prePhonemeLength: 0.1, postPhonemeLength: 0.1, outputSamplingRate: 24000, outputStereo: false };

// ── 參數、環境 ───────────────────────────────────────

const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(`--${name}`);
const opts = (name: string) => argv.flatMap((a, i) => (a === `--${name}` && argv[i + 1] ? [argv[i + 1]] : []));
const opt = (name: string) => opts(name)[0];
/** --page 後面沒給 id（變數是空的）就停下來，免得變成「全部頁面」又加上 --force 整批重產 */
const pageIds = () => {
  const ids = opts("page").flatMap((s) => s.split(",")).map((s) => s.replace(/-/g, "").trim()).filter(Boolean);
  if (argv.includes("--page") && !ids.every((id) => /^[0-9a-f]{32}$/.test(id))) die("--page 要給 Notion 頁面 id（32 碼，可用逗號分隔）");
  if (argv.includes("--page") && !ids.length) die("--page 後面沒有 id");
  return new Set(ids);
};

function loadEnv() {
  for (const f of [".env.local", ".env"]) {
    if (!existsSync(f)) continue;
    for (const line of readFileSync(f, "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

function die(msg: string): never {
  console.error(`\n✗ ${msg}`);
  process.exit(1);
}

// ── VOICEVOX ─────────────────────────────────────────

type Mora = { text: string; consonant: string | null; consonant_length: number | null; vowel: string; vowel_length: number; pitch: number };
type AccentPhrase = EnginePhrase & { moras: Mora[]; pause_mora: Mora | null; is_interrogative: boolean };
type AudioQuery = { accent_phrases: AccentPhrase[]; kana?: string } & Record<string, unknown>;
type Speaker = { id: number; name: string; uuid: string };

async function vv(path: string, params: Record<string, string | number | boolean>, body?: unknown): Promise<Response> {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const r = await fetch(`${VOICEVOX}${path}?${qs}`, {
    method: "POST",
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`VOICEVOX ${path} ${r.status}：${(await r.text()).slice(0, 200)}`);
  return r;
}
const audioQuery = async (text: string, sp: Speaker) => ({ ...((await (await vv("/audio_query", { text, speaker: sp.id })).json()) as AudioQuery), ...SYNTH });
const accentPhrases = async (text: string, sp: Speaker, isKana: boolean) =>
  (await (await vv("/accent_phrases", { text, speaker: sp.id, is_kana: isKana })).json()) as AccentPhrase[];
const moraData = async (phrases: AccentPhrase[], sp: Speaker) => (await (await vv("/mora_data", { speaker: sp.id }, phrases)).json()) as AccentPhrase[];
const synthesis = async (q: AudioQuery, sp: Speaker) => Buffer.from(await (await vv("/synthesis", { speaker: sp.id }, q)).arrayBuffer());

async function engineReady(): Promise<string> {
  try {
    const r = await fetch(`${VOICEVOX}/version`);
    return (await r.json()) as string;
  } catch {
    die(`連不到 VOICEVOX（${VOICEVOX}）。請先打開 VOICEVOX App。`);
  }
}

async function findSpeaker(name: string): Promise<Speaker> {
  const list = (await (await fetch(`${VOICEVOX}/speakers`)).json()) as { name: string; speaker_uuid: string; styles: { name: string; id: number }[] }[];
  const s = list.find((x) => x.name === name || x.styles.some((st) => String(st.id) === name));
  if (!s) die(`VOICEVOX 裡沒有「${name}」。有：${list.map((x) => x.name).join("、")}`);
  const style = s.styles.find((st) => String(st.id) === name) ?? s.styles.find((st) => st.name === "ノーマル") ?? s.styles[0];
  return { id: style.id, name: s.name, uuid: s.speaker_uuid };
}

function toMp3(wav: Buffer): Buffer {
  const dir = join(OUT, "tmp");
  mkdirSync(dir, { recursive: true });
  const src = join(dir, "in.wav");
  const dst = join(dir, "out.mp3");
  writeFileSync(src, wav);
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", src, "-ac", "1", "-ar", "24000", "-b:a", "48k", dst]);
  if (r.status !== 0) throw new Error(`ffmpeg 失敗：${r.stderr?.toString().slice(0, 200)}`);
  return readFileSync(dst);
}

// ── 合成：單字、例句 ─────────────────────────────────

type Row = {
  lesson: string;
  word: string;
  pageId: string;
  kind: AudioKind;
  /** 報告上的種類（搭配會編號：搭配1、搭配2…） */
  label?: string;
  input: string;
  mine: string;
  engine: string;
  pitch: string;
  engineAccent: string;
  notation: string;
  contour: string;
  verdict: string;
  note: string;
  file: string;
  status: string;
};

/** 單字：引擎讀音、重音和「音標/假名」「聲調」不一致就用我的假名＋聲調（AquesTalk 風記法）合成 */
async function makeWord(src: AudioSource, sp: Speaker, synth: boolean) {
  // 帶「〜」的（〜先）送讀音的假名
  const input = isAffix(src.word) ? affixInput(src.word, src.reading)! : wordInput(src.word)!;
  const q = await audioQuery(input, sp);
  const plan = planWord(src, q.accent_phrases);
  let nota = "";
  if (plan.override) {
    // 讀音一樣、只有重音不對或被切開（経営する → ケエエエ／スル）：直接用引擎的發音拍合成一個重音句。
    // 以前一律把假名再丟給引擎，引擎對平假名「けいえい」照字轉成ケイエイ，AquesTalk 記法就把イ一個一個唸出來（2026-12-17 使用者聽成 ki i）
    // 讀音不一樣才用我的假名：先讓引擎把我的假名轉成發音，再合成一個重音句、套上聲調
    const fromKana = await accentPhrases(plan.kana, sp, false);
    const mine = plan.readingOk ? q.accent_phrases : fromKana;
    if (plan.accent === null) q.accent_phrases = mine;
    else {
      const moras = mine.flatMap((p) => p.moras);
      const accent = Math.min(plan.accent, moras.length);
      const texts = moras.map((m) => m.text);
      nota = notation(plan.readingOk ? preferLongVowels(texts, fromKana.flatMap((p) => p.moras.map((m) => m.text))) : texts, accent);
      try {
        q.accent_phrases = await accentPhrases(nota, sp, true);
      } catch {
        q.accent_phrases = await moraData([{ ...mine[0], moras, accent, pause_mora: null }], sp);
      }
    }
  }
  // 帶「〜」的短詞：引擎切開的重音句合成一個（にち 不要唸成 ニ／チ）
  if (isAffix(src.word) && !plan.override && q.accent_phrases.length > 1) q.accent_phrases = await moraData(mergePhrases(q.accent_phrases), sp);
  // 有聲調：照東京式重音把每拍拉成清楚的高低（引擎的起伏太弱，平板詞詞尾會往下滑）
  let contour = "";
  if (src.pitch !== null && q.accent_phrases.length === 1) {
    // AccentPhrase 是 EnginePhrase 和引擎回傳的交集型別，moras 取引擎那一邊才有 pitch
    const moras = q.accent_phrases[0].moras as Mora[];
    const shaped = shapePitch(
      moras.map((m) => m.pitch),
      src.pitch,
    );
    moras.forEach((m, i) => (m.pitch = shaped[i]));
    contour = contourText(shaped, src.pitch);
  }
  return {
    plan,
    nota,
    contour,
    input,
    wav: synth ? await synthesis(q, sp) : null,
  };
}

/** 改送讀音的詞前面緊接著數字（20歳（はたち）、3件（さんけん））：送「20ハタチ」會唸成にじゅうはたち */
/**
 * 數字後面的漢字改送讀音時，讀音可能把數字一起念掉（20歳（はたち））：這種不產。
 * 例外：讀音跟數字無關的量詞（3件（けん）、5枚（まい））照常產；尾數 1、6、8、0 會促音化（いっけん），不放行。
 */
const PLAIN_COUNTERS: Record<string, string> = { 件: "けん", 個: "こ", 回: "かい", 枚: "まい", 台: "だい", 歳: "さい" };
const digitOverride = (segs: Seg[], override: Set<number>) =>
  [...override].some((i) => {
    const prev = segs[i - 1];
    const s = segs[i];
    if (i === 0 || prev.kind !== "other" || !/[0-9０-９]$/.test(prev.text)) return false;
    const plain = s.kind === "ruby" && PLAIN_COUNTERS[s.base] === s.reading && /[2-57-9２-５７-９]$/.test(prev.text);
    return !plain;
  });

const segReading = (segs: Seg[]) => segs.map((s) => (s.kind === "ruby" ? s.reading : s.kind === "punct" ? "" : s.text)).join("");

/** 例句：照「漢字（かな）」和讀音表比對引擎的讀音，不一致的詞改送讀音；語調用引擎預設 */
async function makeSentence(text: string, sp: Speaker, synth: boolean, shape?: { kana: string; pitch: number }) {
  const segs = parseSentence(text);
  const q = await audioQuery(sentenceInput(segs), sp);
  let plan = planSentence(segs, q.accent_phrases);
  let q2 = plan.override.size ? await audioQuery(sentenceInput(segs, plan.override), sp) : q;
  // 還對不上的送り仮名：前面的漢字也改送讀音再試一次，真的比較對才採用
  const still = misalignedSegments(segs, q2.accent_phrases);
  const extra = rubyBeforeMisaligned(segs, still, plan.override);
  if (extra.length) {
    const override = new Set([...plan.override, ...extra]);
    const q3 = await audioQuery(sentenceInput(segs, override), sp);
    if (misalignedSegments(segs, q3.accent_phrases).size < still.size) {
      plan = { ...plan, override, verdict: SENTENCE_VERDICT.override };
      q2 = q3;
    }
  }
  // 改送片假名還是唸錯的詞（公欠届（こうけつとどけ）→ コーケット／ドケ）：改送平假名再試一次，真的比較對才採用
  const still2 = misalignedSegments(segs, q2.accent_phrases);
  const hira = hiraganaRetry(plan, still2);
  if (hira.size) {
    const q4 = await audioQuery(sentenceInput(segs, plan.override, hira), sp);
    if (misalignedSegments(segs, q4.accent_phrases).size < still2.size) {
      plan = { ...plan, hira };
      q2 = q4;
    }
  }
  const done = finishSentence(segs, plan, q2.accent_phrases);
  // 卡片的單字照聲調塑形（係①「係の人」引擎會唸成低高低）；比對讀音用的是塑形前的，只改音高
  const shaped = shape ? shapeWordInSentence(q2.accent_phrases as unknown as { moras: Mora[] }[], shape.kana, shape.pitch) : 0;
  return {
    shaped,
    segs,
    done,
    engine: engineReading(q.accent_phrases) + (q2 !== q ? ` → ${engineReading(q2.accent_phrases)}` : ""),
    input: sentenceInput(segs, plan.override, plan.hira),
    phrases: q2.accent_phrases,
    wav: synth ? await synthesis(q2, sp) : null,
  };
}

// ── CSV ──────────────────────────────────────────────

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
function writeCsv(path: string, header: string[], rows: string[][]) {
  writeFileSync(path, "﻿" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n") + "\n");
}
const REPORT_HEADER = ["課次", "單字", "page id", "種類", "送引擎的文字", "我的讀音", "引擎讀音", "聲調", "引擎重音", "AquesTalk 記法", "每拍高低（塑形後）", "判定", "說明", "mp3", "狀態"];
const reportRow = (r: Row) => [r.lesson, r.word, r.pageId, r.label ?? KIND_LABEL[r.kind], r.input, r.mine, r.engine, r.pitch, r.engineAccent, r.notation, r.contour, r.verdict, r.note, r.file, r.status];
const stamp = () => new Date().toISOString().replace(/[-:]/g, "").replace(/\..*/, "").replace("T", "-");
const safeName = (s: string) => s.replace(/[\/\\:*?"<>|\s]/g, "_").slice(0, 40);

// ── 試聽：三個角色 ─────────────────────────────────────

async function voiceTest(notion: Client | null) {
  let gakusei = { reading: "がくせいしょう", pitch: null as number | null };
  if (notion) {
    const hit = (await notion.dataSources.query({ data_source_id: VOCAB_DS, filter: { property: "單字", title: { equals: "学生証" } }, page_size: 1 })).results.find(isFullPage);
    if (hit) gakusei = { reading: textProp(hit, "音標/假名") || gakusei.reading, pitch: numProp(hit, "聲調") };
  }
  const words: (Omit<AudioSource, "ex1" | "ex2" | "usage"> & { label: string })[] = [
    { label: "雨", word: "雨", reading: "あめ", pitch: 1 },
    { label: "飴", word: "飴", reading: "あめ", pitch: 0 },
    { label: "橋", word: "橋", reading: "はし", pitch: 2 },
    { label: "箸", word: "箸", reading: "はし", pitch: 1 },
    { label: "学生証", word: "学生証", ...gakusei },
    { label: "二十歳", word: "二十歳", reading: "はたち", pitch: 1 },
    { label: "今日", word: "今日", reading: "きょう", pitch: 1 },
  ];
  const sentences = ["「明日（あした）は休（やす）みだ」と聞（き）いて、うれしくなりました。", "辞書（じしょ）は棚（たな）の上（うえ）にあります。"];
  const rows: string[][] = [];
  for (const name of VOICE_TEST_SPEAKERS) {
    const sp = await findSpeaker(name);
    const dir = join(OUT, "voice-test", name);
    mkdirSync(dir, { recursive: true });
    const info = (await (await fetch(`${VOICEVOX}/speaker_info?speaker_uuid=${sp.uuid}`)).json()) as { policy?: string };
    writeFileSync(join(dir, "利用規約.txt"), info.policy ?? "（引擎沒有回傳規約）");
    let n = 0;
    for (const w of words) {
      const r = await makeWord({ ...w, ex1: "", ex2: "", usage: "" }, sp, true);
      const file = join(dir, `${String(++n).padStart(2, "0")}_${w.label}.mp3`);
      writeFileSync(file, toMp3(r.wav!));
      rows.push([name, w.label, r.input, r.plan.kana, r.plan.engineKana, String(w.pitch ?? ""), String(r.plan.engineAccent ?? ""), [r.nota, r.contour].filter(Boolean).join(" "), r.plan.verdict, r.plan.note, file]);
    }
    for (const s of sentences) {
      const r = await makeSentence(s, sp, true);
      const file = join(dir, `${String(++n).padStart(2, "0")}_例句${sentences.indexOf(s) + 1}.mp3`);
      writeFileSync(file, toMp3(r.wav!));
      rows.push([name, s, r.input, segReading(r.segs), r.engine, "", "", "", r.done.verdict, r.done.note, file]);
    }
    console.log(`✓ ${name}（style ${sp.id}）：${n} 個檔 → ${dir}`);
  }
  const path = join(OUT, "voice-test", "voice-test.csv");
  writeCsv(path, ["角色", "詞／例句", "送引擎的文字", "我的讀音", "引擎讀音", "聲調", "引擎重音", "AquesTalk 記法", "判定", "說明", "mp3"], rows);
  console.log(`\n報告：${path}\n各角色的利用規約：${join(OUT, "voice-test", "<角色>", "利用規約.txt")}`);
}

// ── Notion ───────────────────────────────────────────

type FileProp = { name: string; url: string };
const prop = (p: PageObjectResponse, name: string) => p.properties[name];
function textProp(p: PageObjectResponse, name: string): string {
  const v = prop(p, name);
  if (v?.type === "title") return v.title.map((t) => t.plain_text).join("");
  if (v?.type === "rich_text") return v.rich_text.map((t) => t.plain_text).join("");
  return "";
}
function numProp(p: PageObjectResponse, name: string): number | null {
  const v = prop(p, name);
  return v?.type === "number" ? v.number : null;
}
function selectProp(p: PageObjectResponse, name: string): string {
  const v = prop(p, name);
  return v?.type === "select" ? (v.select?.name ?? "") : "";
}
function filesProp(p: PageObjectResponse, name: string): FileProp[] {
  const v = prop(p, name);
  if (v?.type !== "files") return [];
  return v.files.flatMap((f) => (f.type === "file" ? [{ name: f.name, url: f.file.url }] : []));
}

/** 429、5xx、逾時就等一下再試（Notion 大約每秒 3 次） */
async function retry<T>(label: string, fn: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const status = (e as { status?: number }).status ?? 0;
      const code = (e as { code?: string }).code ?? "";
      const transient = status === 429 || status >= 500 || /timeout|ECONNRESET|fetch failed/i.test(code + String(e));
      if (!transient || i >= 5) throw e;
      const wait = 1000 * 2 ** i;
      console.warn(`  ${label}：${status || code} ，${wait / 1000} 秒後重試`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}

async function queryPages(notion: Client, lessons: string[]): Promise<PageObjectResponse[]> {
  const out: PageObjectResponse[] = [];
  let cursor: string | undefined;
  const ja = { property: "語言", select: { equals: "🇯🇵 日文" } };
  const filter = lessons.length ? { and: [ja, { or: lessons.map((l) => ({ property: "課次", select: { equals: l } })) }] } : ja;
  do {
    const res = await retry("讀取單字庫", () =>
      notion.dataSources.query({ data_source_id: VOCAB_DS, filter: filter as never, sorts: [{ timestamp: "created_time", direction: "ascending" }], start_cursor: cursor, page_size: 100 }),
    );
    out.push(...res.results.filter(isFullPage));
    cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
  } while (cursor);
  return out;
}

async function uploadMp3(notion: Client, buf: Buffer, name: string): Promise<string> {
  const fu = await retry("建立上傳", () => notion.fileUploads.create({ mode: "single_part", filename: name, content_type: "audio/mpeg" }));
  await retry("上傳檔案", () => notion.fileUploads.send({ file_upload_id: fu.id, file: { filename: name, data: new Blob([new Uint8Array(buf)], { type: "audio/mpeg" }) } }));
  return fu.id;
}

// ── 主流程：一課或全部 ─────────────────────────────────

async function run(notion: Client, lessons: string[], speakerName: string) {
  const dry = flag("dry-run");
  const force = flag("force");
  const limit = Number(opt("limit") ?? Infinity);
  const sp = await findSpeaker(speakerName);
  const settings = { rules: JA_AUDIO_RULES, speaker: [sp.name, sp.id], synth: SYNTH, table: FIXED_READINGS, sayAs: SAY_AS_JA };
  const gen = genHash(settings);
  // 有聲調的單字另外帶上音高塑形的版本：改塑形規則只重產這些，例句和沒聲調的單字不動
  const genShaped = genHash({ ...settings, pitchShape: PITCH_SHAPE });
  // 聲調①（頭高）第一拍本來就是高，PITCH_SHAPE 2（第一拍的低改成 0.5）對它沒有影響：沿用第 1 版的檔，不重產
  const genShapedHead = genHash({ ...settings, pitchShape: 1 });
  // 例句、搭配裡照原樣出現卡片單字、單字又有聲調的：那一段也塑形，檔名另外帶句子塑形的版本
  const genSentence = genHash({ ...settings, pitchShape: PITCH_SHAPE, sentenceShape: SENTENCE_SHAPE });
  const sentenceShaped = (src: AudioSource, t: string) => src.pitch !== null && sentenceHasWord(t, src.word);
  console.log(`語者：${sp.name}（style ${sp.id}），設定雜湊 ${gen}（有聲調的單字 ${genShaped}）${dry ? "，只比對不上傳" : ""}`);

  let stop = false;
  process.on("SIGINT", () => {
    if (stop) process.exit(130);
    stop = true;
    console.log("\n收到 Ctrl-C：做完這個字就停（再按一次立刻結束）。下次執行會接著做。");
  });

  const onlyPages = pageIds();
  const pages = (await queryPages(notion, lessons)).filter((p) => !onlyPages.size || onlyPages.has(p.id.replace(/-/g, ""))).slice(0, limit);
  console.log(`${lessons.length ? lessons.join("、") : "全部日文單字"}：${pages.length} 個字`);
  const rows: Row[] = [];
  const keepRows: string[][] = [];
  const label = safeName(lessons.join("+") || "all");
  const runStamp = stamp();
  const flush = () => {
    writeCsv(join(OUT, `report-${label}-${runStamp}.csv`), REPORT_HEADER, rows.map(reportRow));
    writeCsv(join(OUT, `keep-one-${label}-${runStamp}.csv`), ["課次", "單字", "種類", "原本靠 KEEP_ONE 的地方", "例句", "判定", "說明", "mp3"], keepRows);
  };
  let done = 0;
  let made = 0;
  for (const page of pages) {
    if (stop) break;
    const src: AudioSource = { word: textProp(page, "單字"), reading: textProp(page, "音標/假名"), pitch: numProp(page, "聲調"), ex1: textProp(page, "例句"), ex2: textProp(page, "例句2"), usage: textProp(page, "搭配・用法") };
    const lesson = selectProp(page, "課次");
    const existing = filesProp(page, AUDIO_PROPERTY);
    // 這頁該有的音檔：單字、例句各一個，搭配一行一個（檔名＝種類＋內容雜湊＋設定雜湊）
    const targets: { kind: AudioKind; label: string; text: string; name: string }[] = [];
    for (const kind of AUDIO_KINDS) {
      const t = audioText(kind, src);
      if (t) targets.push({ kind, label: KIND_LABEL[kind], text: t, name: audioFileName(kind, contentHash(kind, t), kind === "w" ? (src.pitch === null ? gen : src.pitch === 1 ? genShapedHead : genShaped) : sentenceShaped(src, t) ? genSentence : gen) });
    }
    usageAudioTexts(src).forEach((t, i) => targets.push({ kind: "u", label: `${KIND_LABEL.u}${i + 1}`, text: t, name: audioFileName("u", contentHash("u", t), sentenceShaped(src, t) ? genSentence : gen) }));
    const wanted = new Set(targets.map((t) => t.name));
    const base = { lesson, word: src.word, pageId: page.id, input: "", mine: "", engine: "", pitch: src.pitch === null ? "" : String(src.pitch), engineAccent: "", notation: "", contour: "", note: "", file: "" };
    if (isAffix(src.word) && !affixInput(src.word, src.reading)) rows.push({ ...base, kind: "w", verdict: WORD_VERDICT.skip, status: "跳過（讀音沒有假名，App 用瀏覽器發音）" });

    const uploads: { kind: AudioKind; name: string; id: string }[] = [];
    try {
      for (const { kind, label, text, name } of targets) {
        const have = existing.some((f) => f.name === name);
        if (have && !force) {
          rows.push({ ...base, kind, label, verdict: "", status: "Notion 上已有、沒變（略過）", file: name });
          continue;
        }
        const listen = join(OUT, "files", safeName(lesson || "未分類"), `${safeName(src.word)}_${label}.mp3`);
        if (kind === "w") {
          const r = await makeWord(src, sp, !dry);
          rows.push({ ...base, kind, label, input: r.input, mine: r.plan.kana, engine: r.plan.engineKana, engineAccent: String(r.plan.engineAccent ?? ""), notation: r.nota, contour: r.contour, verdict: r.plan.verdict, note: r.plan.note, file: dry ? "" : listen, status: dry ? "只比對" : "新產生" });
          if (r.wav) uploads.push({ kind, name, id: await save(notion, r.wav, name, listen) });
        } else {
          // 搭配：讀音沒把握的（夾中文、沒標振假名、引擎還是唸不對、數字＋整串讀音；句型公式在 usageSpeech 就不念了）不產，App 照舊用瀏覽器發音
          if (kind === "u") {
            const c = await makeSentence(text, sp, false);
            const why = c.done.verdict === SENTENCE_VERDICT.check ? c.done.note : digitOverride(c.segs, c.done.override) ? "數字後面的振假名包含數字讀音（20歳（はたち））" : "";
            if (why) {
              rows.push({ ...base, kind, label, input: c.input, mine: segReading(c.segs), engine: c.engine, verdict: c.done.verdict, note: why, status: "跳過（讀音沒把握，App 用瀏覽器發音）" });
              continue;
            }
          }
          const shape = sentenceShaped(src, text) ? { kana: readingKana(src.reading, src.word), pitch: src.pitch! } : undefined;
          const r = await makeSentence(text, sp, !dry, shape);
          rows.push({ ...base, kind, label, input: r.input, mine: segReading(r.segs), engine: r.engine, contour: shape ? `單字塑形 ${r.shaped} 處` : "", verdict: r.done.verdict, note: r.done.note, file: dry ? "" : listen, status: dry ? "只比對" : "新產生" });
          for (const hit of keepOneHits(r.segs)) keepRows.push([lesson, src.word, label, hit, text, r.done.verdict, r.done.note, dry ? "" : listen]);
          if (r.wav) uploads.push({ kind, name, id: await save(notion, r.wav, name, listen) });
        }
      }
      if (uploads.length || (!dry && existing.some((f) => !wanted.has(f.name)))) await attach(notion, page.id, existing, wanted, uploads);
      made += uploads.length;
    } catch (e) {
      rows.push({ ...base, kind: "w", verdict: "", note: e instanceof Error ? e.message : String(e), status: "錯誤（下次重跑會再試）" });
      console.error(`  ✗ ${src.word}：${e instanceof Error ? e.message : e}`);
    }
    done++;
    if (done % 10 === 0 || done === pages.length) {
      console.log(`  ${done}/${pages.length}，這次上傳 ${made} 個檔`);
      flush();
    }
  }
  flush();
  const count = (v: string) => rows.filter((r) => r.verdict.startsWith(v)).length;
  console.log(
    `\n${stop ? "中斷" : "完成"}：${done}/${pages.length} 個字，這次上傳 ${made} 個檔。` +
      `一致 ${count("一致")}、已覆蓋 ${count("已用我的資料覆蓋")}、需抽查 ${rows.filter((r) => r.verdict.includes("需抽查")).length}、跳過 ${count("跳過")}` +
      `\n報告：${join(OUT, `report-${label}-${runStamp}.csv`)}\nKEEP_ONE：${join(OUT, `keep-one-${label}-${runStamp}.csv`)}（${keepRows.length} 句）`,
  );
}

/** 轉 mp3、存一份在本機（方便聽），上傳到 Notion，回傳上傳 id */
async function save(notion: Client, wav: Buffer, name: string, listen: string): Promise<string> {
  const mp3 = toMp3(wav);
  mkdirSync(join(listen, ".."), { recursive: true });
  writeFileSync(listen, mp3);
  return uploadMp3(notion, mp3, name);
}

/** 寫回「發音檔」欄：保留沒變的、換掉有變的、拿掉不再需要的（例句、搭配刪掉或改了） */
async function attach(notion: Client, pageId: string, existing: FileProp[], wanted: Set<string>, uploads: { kind: AudioKind; name: string; id: string }[]) {
  const uploaded = new Set(uploads.map((u) => u.name));
  const keep = existing.filter((f) => wanted.has(f.name) && !uploaded.has(f.name));
  const files = [
    ...keep.map((f) => ({ type: "file" as const, file: { url: f.url }, name: f.name })),
    ...uploads.map((u) => ({ type: "file_upload" as const, file_upload: { id: u.id }, name: u.name })),
  ];
  await retry("寫回發音檔", () => notion.pages.update({ page_id: pageId, properties: { [AUDIO_PROPERTY]: { files } } as never }));
}

// ── 漢字庫的例詞（--kanji）───────────────────────────────

/**
 * 漢字庫「例詞」每一行（詞｜讀音｜中文）產一個音檔，放在那個漢字頁的「發音檔」欄（k-內容雜湊-設定雜湊.mp3）。
 * 合成跟單字一樣（makeWord）：送詞、比對讀音，對不上改送讀音；例詞沒有聲調，不塑形。
 */
async function runKanji(notion: Client, speakerName: string) {
  const dry = flag("dry-run");
  const force = flag("force");
  const sp = await findSpeaker(speakerName);
  const settings = { rules: JA_AUDIO_RULES, speaker: [sp.name, sp.id], synth: SYNTH, table: FIXED_READINGS, sayAs: SAY_AS_JA };
  const gen = genHash({ ...settings, kanji: 1 });
  const dGen = genHash({ ...settings, detail: 1 });
  const only = pageIds();
  console.log(`語者：${sp.name}，漢字例詞設定雜湊 ${gen}、詳解例句 ${dGen}${dry ? "，只比對不上傳" : ""}`);
  let stop = false;
  process.on("SIGINT", () => {
    if (stop) process.exit(130);
    stop = true;
    console.log("\n收到 Ctrl-C：做完這個字就停（再按一次立刻結束）。下次執行會接著做。");
  });
  const pages: PageObjectResponse[] = [];
  let cursor: string | undefined;
  do {
    const res = await retry("讀取漢字庫", () =>
      notion.dataSources.query({ data_source_id: KANJI_DS, sorts: [{ timestamp: "created_time", direction: "ascending" }], start_cursor: cursor, page_size: 100 }),
    );
    pages.push(...res.results.filter(isFullPage));
    cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
  } while (cursor);

  const rows: string[][] = [];
  let made = 0;
  let done = 0;
  for (const page of pages) {
    if (stop) break;
    if (only.size && !only.has(page.id.replace(/-/g, ""))) continue;
    const kanji = textProp(page, "漢字");
    const chapter = selectProp(page, "章") || "未分章";
    const examples = textProp(page, "例詞")
      .split("\n")
      .map((l) => l.split("｜").map((x) => x.trim()))
      .filter((x) => x[0] && x.length >= 2 && /[\u3040-\u30ff]/.test(x[1]));
    const existing = filesProp(page, AUDIO_PROPERTY);
    const targets = [...new Map(examples.map(([word, reading]) => {
      const name = audioFileName("k", contentHash("k", kanjiExampleText(word, reading)), gen);
      return [name, { word, reading, name }] as const;
    })).values()];
    const uploads: { kind: AudioKind; name: string; id: string }[] = [];
    try {
      // 「📘 詳解」的例句（d-）：跟課本例句一樣照「漢字（かな）」逐拍比對
      const detail = parseDetail(await bizBlocks(notion, page.id));
      const sentences = [...new Map((detail?.examples ?? []).filter((e) => /[\p{L}\p{N}]/u.test(e.ja)).map((e) => [e.ja, { ja: e.ja, name: audioFileName("d", detailExampleHash(e.ja), dGen) }])).values()];
      const wanted = new Set([...targets.map((t) => t.name), ...sentences.map((s) => s.name)]);
      for (const [i, s] of sentences.entries()) {
        if (existing.some((f) => f.name === s.name) && !force) {
          rows.push([chapter, kanji, s.ja, "", "", "", "", "Notion 上已有、沒變（略過）"]);
          continue;
        }
        const r = await makeSentence(s.ja, sp, !dry);
        rows.push([chapter, kanji, s.ja, "", r.input, r.engine, r.done.verdict, dry ? "只比對" : "新產生"]);
        const listen = join(OUT, "files", "漢字詳解", safeName(chapter), `${safeName(kanji)}_${i + 1}.mp3`);
        if (r.wav) uploads.push({ kind: "d", name: s.name, id: await save(notion, r.wav, s.name, listen) });
      }
      for (const t of targets) {
        if (existing.some((f) => f.name === t.name) && !force) {
          rows.push([chapter, kanji, t.word, t.reading, "", "", "", "Notion 上已有、沒變（略過）"]);
          continue;
        }
        const src: AudioSource = { word: t.word, reading: t.reading, pitch: null, ex1: "", ex2: "", usage: "" };
        if (!isAffix(t.word) && !wordInput(t.word)) continue;
        const r = await makeWord(src, sp, !dry);
        const listen = join(OUT, "files", "漢字", safeName(chapter), `${safeName(kanji)}_${safeName(t.word)}.mp3`);
        rows.push([chapter, kanji, t.word, t.reading, r.input, r.plan.engineKana, r.plan.override ? "已用讀音覆蓋" : "一致", dry ? "只比對" : "新產生"]);
        if (r.wav) uploads.push({ kind: "k", name: t.name, id: await save(notion, r.wav, t.name, listen) });
      }
      if (!dry && (uploads.length || existing.some((f) => !wanted.has(f.name)))) await attach(notion, page.id, existing, wanted, uploads);
      made += uploads.length;
    } catch (e) {
      rows.push([chapter, kanji, "", "", "", "", e instanceof Error ? e.message : String(e), "錯誤（下次重跑會再試）"]);
      console.error(`  ✗ ${kanji}：${e instanceof Error ? e.message : e}`);
    }
    done++;
    if (done % 10 === 0 || done === pages.length) console.log(`  ${done}/${pages.length}，這次上傳 ${made} 個檔`);
  }
  const report = join(OUT, `report-kanji-${stamp()}.csv`);
  writeCsv(report, ["章", "漢字", "例詞", "讀音", "送引擎的文字", "引擎讀音", "判定", "狀態"], rows);
  console.log(`\n${stop ? "中斷" : "完成"}：${done}/${pages.length} 個漢字，這次上傳 ${made} 個檔\n報告：${report}`);
}

// ── N3 單字・文型的「📘 詳解」例句（--n3）─────────────────

/**
 * N3 單字（JLPT テスト 単語）、N3 文法補強每頁「📘 詳解」的例句各產一個 d-內容雜湊-設定雜湊.mp3，放在那頁的「發音檔」欄（2026-12-18 新增）。
 * 合成同漢字詳解例句。--only 文型／單字 只做一個庫；--page <id,…> 只做指定的頁。可中斷接續（已有、沒變的略過）。
 */
async function runN3(notion: Client, speakerName: string) {
  const dry = flag("dry-run");
  const force = flag("force");
  const sp = await findSpeaker(speakerName);
  const settings = { rules: JA_AUDIO_RULES, speaker: [sp.name, sp.id], synth: SYNTH, table: FIXED_READINGS, sayAs: SAY_AS_JA };
  const dGen = genHash({ ...settings, detail: 1 }); // 跟漢字詳解例句同一套設定
  const wGen = genHash({ ...settings, n3: 1 }); // N3 單字本身（沒有聲調，不塑形）
  const onlyDb = opt("only");
  const only = pageIds();
  console.log(`語者：${sp.name}，詳解例句設定雜湊 ${dGen}${dry ? "，只比對不上傳" : ""}`);
  let stop = false;
  process.on("SIGINT", () => {
    if (stop) process.exit(130);
    stop = true;
    console.log("\n收到 Ctrl-C：做完這一頁就停（再按一次立刻結束）。下次執行會接著做。");
  });
  const rows: string[][] = [];
  let made = 0;
  for (const [db, ds] of Object.entries(N3_DS)) {
    if (stop || (onlyDb && onlyDb !== db)) continue;
    const pages: PageObjectResponse[] = [];
    let cursor: string | undefined;
    do {
      const res = await retry("讀取 N3", () => notion.dataSources.query({ data_source_id: ds, sorts: [{ timestamp: "created_time", direction: "ascending" }], start_cursor: cursor, page_size: 100 }));
      pages.push(...res.results.filter(isFullPage));
      cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
    } while (cursor);
    let done = 0;
    for (const page of pages) {
      if (stop) break;
      done++;
      if (only.size && !only.has(page.id.replace(/-/g, ""))) continue;
      const title = Object.values(page.properties).find((p) => p.type === "title");
      const name = title && title.type === "title" ? title.title.map((t) => t.plain_text).join("") : page.id;
      try {
        const detail = parseDetail(await bizBlocks(notion, page.id));
        const sentences = [...new Map((detail?.examples ?? []).filter((e) => /[\p{L}\p{N}]/u.test(e.ja)).map((e) => [e.ja, { ja: e.ja, name: audioFileName("d", detailExampleHash(e.ja), dGen) }])).values()];
        const existing = filesProp(page, AUDIO_PROPERTY);
        // N3 單字本身（w-）：跟漢字例詞一樣送詞、比對讀音，對不上改送讀音
        const src: AudioSource = { word: name, reading: textProp(page, "讀音 / 요미가나"), pitch: null, ex1: "", ex2: "", usage: "" };
        const wText = db === "單字" && (isAffix(src.word) || wordInput(src.word)) ? audioText("w", src) : null;
        const wName = wText ? audioFileName("w", contentHash("w", wText), wGen) : null;
        // 欄位裡不是 d-／w- 的檔（以後別的用途）照留
        const wanted = new Set([...sentences.map((s) => s.name), ...(wName ? [wName] : []), ...existing.filter((f) => !["d", "w"].includes(parseAudioFileName(f.name)?.kind ?? "")).map((f) => f.name)]);
        const uploads: { kind: AudioKind; name: string; id: string }[] = [];
        if (wName && (!existing.some((f) => f.name === wName) || force)) {
          const r = await makeWord(src, sp, !dry);
          rows.push([db, name, `（單字）${src.reading}`, r.input, r.plan.engineKana, r.plan.verdict === WORD_VERDICT.noPitch ? (r.plan.override ? "已用讀音覆蓋" : "一致") : r.plan.verdict, dry ? "只比對" : "新產生"]);
          const listen = join(OUT, "files", `N3${db}`, `${safeName(name)}_單字.mp3`);
          if (r.wav) uploads.push({ kind: "w", name: wName, id: await save(notion, r.wav, wName, listen) });
        }
        for (const [i, s] of sentences.entries()) {
          if (existing.some((f) => f.name === s.name) && !force) {
            rows.push([db, name, s.ja, "", "", "", "Notion 上已有、沒變（略過）"]);
            continue;
          }
          const r = await makeSentence(s.ja, sp, !dry);
          rows.push([db, name, s.ja, r.input, r.engine, r.done.verdict, dry ? "只比對" : "新產生"]);
          const listen = join(OUT, "files", `N3${db}`, `${safeName(name)}_${i + 1}.mp3`);
          if (r.wav) uploads.push({ kind: "d", name: s.name, id: await save(notion, r.wav, s.name, listen) });
        }
        if (!dry && (uploads.length || existing.some((f) => !wanted.has(f.name)))) await attach(notion, page.id, existing, wanted, uploads);
        made += uploads.length;
      } catch (e) {
        rows.push([db, name, "", "", "", e instanceof Error ? e.message : String(e), "錯誤（下次重跑會再試）"]);
        console.error(`  ✗ ${name}：${e instanceof Error ? e.message : e}`);
      }
      if (done % 50 === 0 || done === pages.length) console.log(`  ${db} ${done}/${pages.length}，這次上傳 ${made} 個檔`);
    }
  }
  const report = join(OUT, `report-n3-${stamp()}.csv`);
  writeCsv(report, ["庫", "頁", "例句", "送引擎的文字", "引擎讀音", "判定", "狀態"], rows);
  console.log(`\n${stop ? "中斷" : "完成"}：這次上傳 ${made} 個檔\n報告：${report}`);
}

// ── ビジネス講義的台詞（--biz）───────────────────────────

/** 講義頁的 block → parseBizPage 的輸入（表格展開成 table_row、子 block 攤平） */
async function bizBlocks(notion: Client, id: string): Promise<BizBlock[]> {
  const out: BizBlock[] = [];
  let cursor: string | undefined;
  do {
    const res = await retry("讀取講義頁", () => notion.blocks.children.list({ block_id: id, start_cursor: cursor, page_size: 100 }));
    for (const b of res.results as Record<string, any>[]) {
      if (b.type === "table") {
        const rows = await retry("讀取表格", () => notion.blocks.children.list({ block_id: b.id, page_size: 100 }));
        for (const r of rows.results as Record<string, any>[]) if (r.type === "table_row") out.push({ type: "table_row", text: "", cells: r.table_row.cells.map((c: { plain_text: string }[]) => c.map((x) => x.plain_text).join("")) });
        continue;
      }
      out.push({ type: b.type, text: (b[b.type]?.rich_text ?? []).map((x: { plain_text: string }) => x.plain_text).join("") });
      if (b.has_children && b.type !== "child_page" && b.type !== "child_database") out.push(...(await bizBlocks(notion, b.id)));
    }
    cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
  } while (cursor);
  return out;
}

/** 每句台詞（「漢字（かな）」照例句的方式比對讀音）產一個 b-內容雜湊-設定雜湊.mp3，放在講義頁的「發音檔」欄 */
async function runBiz(notion: Client, speakerName: string) {
  const dry = flag("dry-run");
  const force = flag("force");
  const sp = await findSpeaker(speakerName);
  const gen = genHash({ rules: JA_AUDIO_RULES, speaker: [sp.name, sp.id], synth: SYNTH, table: FIXED_READINGS, sayAs: SAY_AS_JA, biz: 1 });
  console.log(`語者：${sp.name}，講義設定雜湊 ${gen}${dry ? "，只比對不上傳" : ""}`);
  const res = await retry("讀取ビジネス講義", () => notion.dataSources.query({ data_source_id: BIZ_DS, page_size: 100 }));
  const rows: string[][] = [];
  let made = 0;
  for (const page of res.results.filter(isFullPage)) {
    const name = `${selectProp(page, "教材")} ${numProp(page, "課") ?? ""} ${textProp(page, "標題")}`;
    const lines = bizSpeechLines(parseBizPage(await bizBlocks(notion, page.id)));
    const existing = filesProp(page, AUDIO_PROPERTY);
    const targets = lines.map((text) => ({ text, name: audioFileName("b", bizLineHash(text), gen) }));
    const wanted = new Set(targets.map((t) => t.name));
    const uploads: { kind: AudioKind; name: string; id: string }[] = [];
    try {
      for (const [i, t] of targets.entries()) {
        if (existing.some((f) => f.name === t.name) && !force) {
          rows.push([name, t.text, "", "", "", "Notion 上已有、沒變（略過）"]);
          continue;
        }
        const r = await makeSentence(bizSpeechText(t.text), sp, !dry);
        rows.push([name, t.text, r.input, r.engine, r.done.verdict, dry ? "只比對" : "新產生"]);
        const listen = join(OUT, "files", "ビジネス", safeName(name), `${String(i + 1).padStart(2, "0")}.mp3`);
        if (r.wav) uploads.push({ kind: "b", name: t.name, id: await save(notion, r.wav, t.name, listen) });
      }
      if (!dry && (uploads.length || existing.some((f) => !wanted.has(f.name)))) await attach(notion, page.id, existing, wanted, uploads);
      made += uploads.length;
      console.log(`  ${name}：${targets.length} 句，上傳 ${uploads.length}`);
    } catch (e) {
      rows.push([name, "", "", "", e instanceof Error ? e.message : String(e), "錯誤（下次重跑會再試）"]);
      console.error(`  ✗ ${name}：${e instanceof Error ? e.message : e}`);
    }
  }
  const report = join(OUT, `report-biz-${stamp()}.csv`);
  writeCsv(report, ["講義", "台詞", "送引擎的文字", "引擎讀音", "判定", "狀態"], rows);
  console.log(`\n完成：這次上傳 ${made} 個檔\n報告：${report}`);
}

// ── 話読聞書短文的朗讀（--story）─────────────────────────

/** VOICEVOX 的 wav（16-bit mono）→ PCM 資料 */
function pcmOf(wav: Buffer): Buffer {
  let i = 12;
  while (i + 8 <= wav.length) {
    const id = wav.toString("ascii", i, i + 4);
    const size = wav.readUInt32LE(i + 4);
    if (id === "data") return wav.subarray(i + 8, i + 8 + size);
    i += 8 + size + (size % 2);
  }
  throw new Error("wav 裡找不到 data");
}
function wavOf(pcm: Buffer, rate: number): Buffer {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
const silence = (sec: number) => Buffer.alloc(Math.round(sec * SYNTH.outputSamplingRate) * 2);

/** 文字裡會讓引擎停頓的地方有幾處：「、」、句中的「？！」、前面有字的「「『」、後面還有字的「」』」，連在一起的算一處 */
function pauseGroups(text: string, whole: string): number {
  const plain = (t: string) => t.replace(/([一-龯々〆ヶ])（[ぁ-ゖァ-ヺー]+）/g, "$1");
  const t = plain(text);
  const total = plain(whole).replace(/[。？！?!」』\s]+$/, "").length;
  let n = 0;
  let prev = false;
  [...t].forEach((c, i) => {
    const hit = c === "、" || ((c === "？" || c === "！") && i < total) || ((c === "「" || c === "『") && i > 0) || ((c === "」" || c === "』") && i < total);
    if (hit && !prev) n++;
    prev = hit;
  });
  return n;
}

/** 一句（好幾個小段）的每段在這句 wav 裡的起訖秒：引擎的停頓（pause_mora）照文字對到「、」，用那個停頓當小段的分界；
 *  停頓數和文字對不上就回 null（改成一段一段合成） */
function unitTimes(phrases: AccentPhrase[], units: string[], total: number): [number, number][] | null {
  const len = (m: Mora | null) => (m ? (m.consonant_length ?? 0) + m.vowel_length : 0);
  let t = SYNTH.prePhonemeLength;
  const pauses: [number, number][] = [];
  for (const p of phrases) {
    for (const m of p.moras) t += len(m);
    if (p.pause_mora) {
      pauses.push([t, t + len(p.pause_mora)]);
      t += len(p.pause_mora);
    }
  }
  if (units.length === 1) return [[0, total]];
  const whole = units.join("");
  if (pauses.length !== pauseGroups(whole, whole) || Math.abs(t + SYNTH.postPhonemeLength - total) > 0.15) return null;
  const out: [number, number][] = [];
  let start = 0;
  for (let i = 0; i < units.length - 1; i++) {
    const k = pauseGroups(units.slice(0, i + 1).join(""), whole) - 1;
    const [a, b] = pauses[k] ?? [];
    if (a === undefined || a <= start) return null;
    out.push([start, a + 0.05]);
    start = Math.max(a + 0.05, b - 0.05);
  }
  out.push([start, total]);
  return out;
}

/** 每課課本索引的話読聞書短文 → 一個 mp3（{書號}_Tanbun_{課}_{雜湊}.mp3，放在課文音檔頁）；
 *  合成時記下每個小段（lineUnits，跟頁面上能點的一樣）的秒數，寫進 lessonTiming.json，不必再用 Whisper 對時間 */
async function runStory(notion: Client, speakerName: string) {
  const dry = flag("dry-run");
  const force = flag("force");
  const sp = await findSpeaker(speakerName);
  const books = (opt("book") ? [opt("book")] : AUDIO_BOOKS) as AudioBook[];
  const only = opts("lesson").map(Number);
  const gen = genHash({ rules: JA_AUDIO_RULES, speaker: [sp.name, sp.id], synth: SYNTH, table: FIXED_READINGS, sayAs: SAY_AS_JA, story: 1 });
  const TIMING = "src/lib/lessonTiming.json";
  const timing: TimingFile = existsSync(TIMING) ? JSON.parse(readFileSync(TIMING, "utf8")) : {};
  const children = async (id: string) => {
    const out: Record<string, any>[] = [];
    let cursor: string | undefined;
    do {
      const res = await retry("讀取頁面", () => notion.blocks.children.list({ block_id: id, start_cursor: cursor, page_size: 100 }));
      out.push(...(res.results as Record<string, any>[]));
      cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
    } while (cursor);
    return out;
  };
  const rich = (b: Record<string, any>) => (b[b.type]?.rich_text ?? []) as { plain_text: string; annotations: { bold: boolean } }[];
  const boldOf = (b: Record<string, any>) => {
    const out: string[] = [];
    for (const r of rich(b)) {
      if (!r.annotations.bold) break;
      out.push(r.plain_text);
    }
    return out.join("");
  };
  const report: string[][] = [];
  console.log(`語者：${sp.name}，短文設定雜湊 ${gen}${dry ? "，只合成不上傳" : ""}`);
  const index = await findChildPages(TEXTBOOK_INDEX_PARENTS, children as never);
  for (const book of books) {
    const audioPage = book === "初級" ? LESSON_AUDIO_PAGE_SHOKYU : LESSON_AUDIO_PAGE;
    const code = book === "初級" ? "7008004" : "7012019";
    const existing = (await children(audioPage)).filter((b) => b.type === "audio" && b.audio.type === "file");
    const pages = index.filter((p) => (book === "初級" ? /^課本索引｜L\d/.test(p.title) : p.title.startsWith("初中級課本索引")));
    for (let n = 1; n <= 15; n++) {
      if (only.length && !only.includes(n)) continue;
      const page = pages.find((p) => new RegExp(`L${n}(?!\\d)`).test(p.title));
      if (!page) {
        console.warn(`${book} L${n}：找不到課本索引頁，跳過`);
        continue;
      }
      const transcript = parseIndexPage((await children(page.id)).map((b): IndexBlock => ({ type: b.type, text: rich(b).map((r) => r.plain_text).join(""), bold: boldOf(b) })));
      const key = storyKey(n, book);
      const lines = trackLines({ kind: "story", parts: [] }, transcript);
      if (!lines.length) {
        console.log(`${book} L${n}：沒有短文，跳過`);
        continue;
      }
      const name = `${code}_Tanbun_${String(n).padStart(2, "0")}_${genHash({ text: lines.map((l) => l.text), gen })}.mp3`;
      const mine = existing.filter((b) => audioKey(b.audio.file.url) === key);
      const fileName = (b: Record<string, any>) => decodeURIComponent(new URL(b.audio.file.url).pathname.split("/").pop() ?? "");
      if (!force && mine.some((b) => fileName(b) === name) && timing[key]) {
        console.log(`${book} L${n}：Notion 上已有、沒變（略過）`);
        continue;
      }
      // 一行（一篇短文）照句號分句；一句整句合成（語調自然），再用停頓位置切小段
      const pcm: Buffer[] = [];
      const entries: TimingEntry[] = [];
      let offset = 0;
      let split = 0;
      const push = (buf: Buffer) => {
        pcm.push(buf);
        offset += buf.length / 2 / SYNTH.outputSamplingRate;
      };
      for (const [li, line] of lines.entries()) {
        if (li) push(silence(0.8));
        const units = lineUnits([line]);
        const sentences: string[][] = [];
        for (const u of units) {
          // 「あれ！」と… の「！」」不算句尾
          if (!sentences.length || /(?:。[」』）)]*|[？！?!])\s*$/.test(sentences.at(-1)!.at(-1)!)) sentences.push([]);
          sentences.at(-1)!.push(u);
        }
        for (const [si, us] of sentences.entries()) {
          if (si) push(silence(0.25));
          const r = await makeSentence(us.join(""), sp, true);
          const body = pcmOf(r.wav!);
          const times = unitTimes(r.phrases as AccentPhrase[], us, body.length / 2 / SYNTH.outputSamplingRate);
          if (times) {
            times.forEach(([a, b], i) => {
              entries.push([lineHash(us[i]), +(offset + a).toFixed(2), +(offset + b).toFixed(2)]);
              report.push([key, us[i], (offset + a).toFixed(2), (offset + b).toFixed(2)]);
            });
            push(body);
          } else {
            split++;
            for (const u of us) {
              const w = pcmOf((await makeSentence(u, sp, true)).wav!);
              entries.push([lineHash(u), +offset.toFixed(2), +(offset + w.length / 2 / SYNTH.outputSamplingRate).toFixed(2)]);
              report.push([key, u, offset.toFixed(2), (offset + w.length / 2 / SYNTH.outputSamplingRate).toFixed(2)]);
              push(w);
            }
          }
        }
      }
      const mp3 = toMp3(wavOf(Buffer.concat(pcm), SYNTH.outputSamplingRate));
      const listen = join(OUT, "files", "短文", book, `L${String(n).padStart(2, "0")}.mp3`);
      mkdirSync(join(listen, ".."), { recursive: true });
      writeFileSync(listen, mp3);
      timing[key] = entries;
      if (!dry) {
        const id = await uploadMp3(notion, mp3, name);
        await retry("加音檔", () => notion.blocks.children.append({ block_id: audioPage, children: [{ type: "audio", audio: { type: "file_upload", file_upload: { id } } }] } as never));
        // 舊版的短文音檔（文字或設定改了）拿掉
        for (const b of mine) await retry("移除舊音檔", () => notion.blocks.delete({ block_id: b.id }));
      }
      console.log(`${book} L${n}：${entries.length} 小段，${offset.toFixed(1)} 秒${split ? `（${split} 句停頓對不上，改一段一段合成）` : ""}${dry ? "" : "，已上傳"}`);
    }
  }
  const sorted = Object.fromEntries(Object.entries(timing).sort(([x], [y]) => x.localeCompare(y)));
  writeFileSync(TIMING, `${JSON.stringify(sorted).replace(/\],"/g, '],\n"')}\n`);
  writeCsv(join(OUT, "files", "短文", "report.csv"), ["key", "text", "start", "end"], report);
  console.log(`\n寫入 ${TIMING}；試聽檔在 ${join(OUT, "files", "短文")}`);
}

// ── 進入點 ───────────────────────────────────────────

async function main() {
  loadEnv();
  mkdirSync(OUT, { recursive: true });
  const version = await engineReady();
  console.log(`VOICEVOX ${version}`);
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
  } catch {
    die("找不到 ffmpeg。請先執行：brew install ffmpeg");
  }
  const token = process.env.NOTION_TOKEN;
  const notion = token ? new Client({ auth: token }) : null;
  if (flag("voice-test")) return voiceTest(notion);
  if (!notion) die("沒有 NOTION_TOKEN（放在 study-hub 的 .env.local）");
  if (flag("story")) {
    const sk = opt("speaker");
    if (!sk) die(`要指定 --speaker（例如 ${VOICE_TEST_SPEAKERS.join("、")}）`);
    return runStory(notion, sk);
  }
  if (flag("n3")) {
    const sk = opt("speaker");
    if (!sk) die(`要指定 --speaker（例如 ${VOICE_TEST_SPEAKERS.join("、")}）`);
    return runN3(notion, sk);
  }
  if (flag("biz")) {
    const sk = opt("speaker");
    if (!sk) die(`要指定 --speaker（例如 ${VOICE_TEST_SPEAKERS.join("、")}）`);
    return runBiz(notion, sk);
  }
  if (flag("kanji")) {
    const sk = opt("speaker");
    if (!sk) die(`要指定 --speaker（例如 ${VOICE_TEST_SPEAKERS.join("、")}）`);
    return runKanji(notion, sk);
  }
  const lessons = opts("lesson");
  if (!lessons.length && !flag("all")) die('要指定 --lesson "初中級 L1"（可以給好幾個）或 --all');
  const speaker = opt("speaker");
  if (!speaker) die(`要指定 --speaker（例如 ${VOICE_TEST_SPEAKERS.join("、")}）`);
  await run(notion, flag("all") ? [] : lessons, speaker);
}

main().catch((e) => die(e instanceof Error ? e.stack ?? e.message : String(e)));
