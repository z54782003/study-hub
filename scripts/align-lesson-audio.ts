/**
 * 課文音檔對時間（只在本機跑，不部署）：用 Whisper 聽寫課文音檔，和課本索引的課文逐字對齊，
 * 每句按標點分成小段（lessonTiming.ts 的 phrases），算出每段從幾秒播到幾秒，寫進 src/lib/lessonTiming.json（只有雜湊碼和秒數，沒有課文）。
 *
 * 準備：
 *   whisper.cpp 原生版（~/dev/tools/whisper.cpp/build/bin/whisper-cli）和模型 models/ggml-large-v3-turbo.bin
 *   ffmpeg；.env.local 有 NOTION_TOKEN
 *
 * 用法：
 *   npm run align-audio -- --lesson 1            （一課；可用逗號 1,2,3）
 *   npm run align-audio -- --all
 *   --book 初級   初級（預設初中級）
 *   --track A08   只做這一軌      --force   重新聽寫（不用上次的 Whisper 結果）
 *   --no-snap     不把切點吸到停頓上（audioSnap.ts；預設會吸）
 * 短文朗讀（VOICEVOX）不在這裡做，秒數由 gen-audio --story 寫。
 *
 * 輸出（audio-out/lesson-align/，不進 git）：mp3、Whisper 結果，和 report.csv（每句對到幾成、秒數）。
 * Notion 改了課文（不是只補振假名、翻譯）就重跑那一課。
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Client, isFullBlock } from "@notionhq/client";
import { findChildPages } from "../src/lib/childPages";
import { LESSON_AUDIO_PAGE, LESSON_AUDIO_PAGE_SHOKYU, TEXTBOOK_INDEX_PARENTS } from "../src/lib/config";
import { audioKey, LESSON_PLANS, lessonRows, parseIndexPage, type AudioBook, type IndexBlock, type TranscriptLine } from "../src/lib/lessonAudio";
import { findGaps, frameDb, snapToGaps } from "../src/lib/audioSnap";
import { isSeparator, lineHash, lineUnits, normalizeLine, trackLines, type TimingEntry, type TimingFile } from "../src/lib/lessonTiming";

const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(`--${name}`);
const opt = (name: string) => argv.flatMap((a, i) => (a === `--${name}` && argv[i + 1] ? [argv[i + 1]] : []))[0];

const WHISPER = process.env.WHISPER_CLI ?? join(homedir(), "dev/tools/whisper.cpp/build/bin/whisper-cli");
const MODEL = process.env.WHISPER_MODEL ?? join(homedir(), "dev/tools/whisper.cpp/models/ggml-large-v3-turbo.bin");
const OUT = "audio-out/lesson-align";
const TIMING = "src/lib/lessonTiming.json";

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

// ── Notion ─────────────────────────────────────────

loadEnv();
if (!process.env.NOTION_TOKEN) die(".env.local 沒有 NOTION_TOKEN");
const notion = new Client({ auth: process.env.NOTION_TOKEN });

async function allChildren(id: string) {
  const out = [];
  let cursor: string | undefined;
  do {
    const res = await notion.blocks.children.list({ block_id: id, start_cursor: cursor, page_size: 100 });
    out.push(...res.results.filter(isFullBlock));
    cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
  } while (cursor);
  return out;
}

type RichBlock = Record<string, { rich_text?: { plain_text: string; annotations: { bold: boolean } }[] }>;
const richText = (b: object) => ((b as RichBlock)[(b as { type: string }).type]?.rich_text ?? []).map((r) => r.plain_text).join("");
const boldPrefix = (b: object) => {
  const out: string[] = [];
  for (const r of (b as RichBlock)[(b as { type: string }).type]?.rich_text ?? []) {
    if (!r.annotations.bold) break;
    out.push(r.plain_text);
  }
  return out.join("");
};

// ── Whisper ────────────────────────────────────────

/** t＝這個字開始（算句首用）、e＝DTW 時間（算句尾用），秒 */
type Char = { c: string; t: number; e: number };

/** 聽寫一軌，回傳每個字（比對用的寫法）和它的時間（秒） */
function transcribe(key: string, url: string, prompt: string): Char[] {
  const mp3 = join(OUT, "mp3", `${key}.mp3`);
  const wav = join(OUT, "wav", `${key}.wav`);
  const base = join(OUT, "whisper", key);
  if (!existsSync(mp3)) execFileSync("curl", ["-sfL", "-o", mp3, url]);
  if (!existsSync(wav)) execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", mp3, "-ar", "16000", "-ac", "1", wav]);
  if (flag("force") || !existsSync(`${base}.json`)) {
    execFileSync(
      WHISPER,
      ["-m", MODEL, "-l", "ja", "-f", wav, "-ojf", "-of", base, "-dtw", "large.v3.turbo", "-nfa", "-mc", "0", "-np", "--prompt", prompt.slice(0, 120)],
      { stdio: ["ignore", "ignore", "pipe"] },
    );
  }
  type Tok = { text: string; offsets: { from: number; to: number }; t_dtw?: number };
  const json = JSON.parse(readFileSync(`${base}.json`, "utf8")) as { transcription: { tokens: Tok[] }[] };
  const toks = json.transcription.flatMap((s) => s.tokens).filter((t) => !/^\[_/.test(t.text));
  // 每個字的時間用 DTW（單位 10ms；要關掉 flash attention（-nfa）才會算），token 裡的字平均分配到下一個 token 之前。
  // 長 token（ありがとうございます）的 DTW 落在後段：offsets 比 DTW 早、差距在合理範圍（每字 0.25 秒內）
  // 時，開頭改用 offsets，但不早於前一個 token（段落開頭的 offsets 常擠在同一點、早好幾秒，不能全信）。
  const at = toks.map((t) => (t.t_dtw != null && t.t_dtw >= 0 ? t.t_dtw / 100 : t.offsets.from / 1000));
  const chars: Char[] = [];
  let prev = 0;
  toks.forEach((t, i) => {
    const s = [...normalizeLine(t.text)];
    if (!s.length) return;
    const from = t.offsets.from / 1000;
    const begin = from < at[i] && at[i] - from <= 0.25 * s.length ? Math.max(from, prev) : at[i];
    const next = i + 1 < toks.length ? at[i + 1] : t.offsets.to / 1000;
    const span = Math.max(0, next - at[i]);
    s.forEach((c, j) => chars.push({ c, t: j ? at[i] + (span * j) / s.length : begin, e: at[i] + (span * j) / s.length }));
    prev = at[i];
  });
  return chars;
}

// ── 對齊 ───────────────────────────────────────────

/** 課文字串和聽寫字串做編輯距離對齊，回傳課文每個字對到的聽寫字（-1＝沒對到或不一樣） */
function alignChars(a: string[], b: string[]): number[] {
  const n = a.length;
  const m = b.length;
  const W = m + 1;
  const d = new Uint32Array((n + 1) * W);
  for (let i = 0; i <= n; i++) d[i * W] = i;
  for (let j = 0; j <= m; j++) d[j] = j;
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++) {
      const sub = d[(i - 1) * W + j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
      d[i * W + j] = Math.min(sub, d[(i - 1) * W + j] + 1, d[i * W + j - 1] + 1);
    }
  const out = new Array<number>(n).fill(-1);
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    const cur = d[i * W + j];
    if (cur === d[(i - 1) * W + j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
      if (a[i - 1] === b[j - 1]) out[i - 1] = j - 1;
      i--;
      j--;
    } else if (cur === d[(i - 1) * W + j] + 1) i--;
    else j--;
  }
  return out;
}

type LineTiming = { line: TranscriptLine; start: number; end: number; ratio: number };

/** 每句的秒數：句子第一個對到的字開始，到下一句開始（或最後一個對到的字＋1 秒）結束 */
function timeLines(lines: TranscriptLine[], chars: Char[], duration: number): LineTiming[] {
  const spoken = lines.filter((l) => !isSeparator(l) && normalizeLine(l.text));
  const a: string[] = [];
  const owner: number[] = [];
  spoken.forEach((l, k) => {
    for (const c of normalizeLine(l.text)) {
      a.push(c);
      owner.push(k);
    }
  });
  const map = alignChars(a, chars.map((c) => c.c));
  const firstT = spoken.map(() => NaN);
  const lastT = spoken.map(() => NaN);
  const hit = spoken.map(() => 0);
  const lead = spoken.map(() => 0); // 句首有幾個字沒對到
  a.forEach((_, i) => {
    const j = map[i];
    const k = owner[i];
    if (j < 0) {
      if (!hit[k]) lead[k]++;
      return;
    }
    hit[k]++;
    if (Number.isNaN(firstT[k])) firstT[k] = chars[j].t;
    lastT[k] = chars[j].e;
  });
  // 一個字都沒對到的句子：夾在前後兩句中間
  const starts = firstT.map((t, k) => {
    const prev = lastT.slice(0, k).filter((x) => !Number.isNaN(x)).at(-1) ?? 0;
    // 句首好幾個字沒聽寫出來（「それでは、……4時ごろ」只聽到 4時）：從上一句講完開始
    // 最多往前（沒對到的字數×0.4＋1）秒：前面幾句被拿掉（版本不同）時不會一路拉到很前面
    if (!Number.isNaN(t)) return lead[k] >= 2 ? Math.min(t, Math.max(prev + 0.4, t - lead[k] * 0.4 - 1)) : t;
    const next = firstT.slice(k + 1).find((x) => !Number.isNaN(x)) ?? duration;
    return (prev + next) / 2;
  });
  return spoken.map((line, k) => {
    const start = Math.max(0, starts[k] - 0.25);
    const nextStart = k + 1 < spoken.length ? starts[k + 1] - 0.25 : duration;
    const tail = Number.isNaN(lastT[k]) ? nextStart : lastT[k] + 1.0;
    const end = Math.max(start + 0.3, Math.min(nextStart, tail, duration));
    return { line, start: Math.round(start * 100) / 100, end: Math.round(end * 100) / 100, ratio: hit[k] / [...normalizeLine(line.text)].length };
  });
}

/** 16-bit 單聲道 wav → -1～1 */
function readWav(file: string): { samples: Float32Array; rate: number } {
  const buf = readFileSync(file);
  const rate = buf.readUInt32LE(24);
  let p = 12;
  while (p + 8 <= buf.length && buf.toString("ascii", p, p + 4) !== "data") p += 8 + buf.readUInt32LE(p + 4);
  const n = Math.floor(Math.min(buf.readUInt32LE(p + 4), buf.length - p - 8) / 2);
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) samples[i] = buf.readInt16LE(p + 8 + i * 2) / 32768;
  return { samples, rate };
}

const durationOf = (file: string) =>
  Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim());

// ── main ───────────────────────────────────────────

async function main() {
  if (!existsSync(WHISPER)) die(`找不到 whisper-cli：${WHISPER}`);
  if (!existsSync(MODEL)) die(`找不到模型：${MODEL}`);
  for (const d of ["mp3", "wav", "whisper"]) mkdirSync(join(OUT, d), { recursive: true });

  const book: AudioBook = opt("book") === "初級" ? "初級" : "初中級";
  const lessons = flag("all") ? LESSON_PLANS.map((p) => p.n) : (opt("lesson") ?? "").split(",").filter(Boolean).map(Number);
  if (!lessons.length) die("要指定 --lesson N 或 --all");
  const only = opt("track");

  const urls: Record<string, string> = {};
  for (const b of await allChildren(book === "初級" ? LESSON_AUDIO_PAGE_SHOKYU : LESSON_AUDIO_PAGE))
    if (b.type === "audio" && b.audio.type === "file") {
      const key = audioKey(b.audio.file.url);
      if (key) urls[key] = b.audio.file.url;
    }
  const pages = (await findChildPages(TEXTBOOK_INDEX_PARENTS, allChildren)).filter((p) =>
    book === "初級" ? /^課本索引｜L\d/.test(p.title) : p.title.startsWith("初中級課本索引"),
  );

  const timing: TimingFile = existsSync(TIMING) ? JSON.parse(readFileSync(TIMING, "utf8")) : {};
  const report: string[] = ["key,label,line,ratio,start,end,text"];
  const weak: string[] = [];

  for (const n of lessons) {
    const page = pages.find((p) => new RegExp(`L${n}(?!\\d)`).test(p.title));
    if (!page) {
      console.warn(`L${n}：找不到課本索引頁，跳過`);
      continue;
    }
    const transcript = parseIndexPage((await allChildren(page.id)).map((b): IndexBlock => ({ type: b.type, text: richText(b), bold: boldPrefix(b) })));
    for (const row of lessonRows(n, Object.keys(urls), book)) {
      if (!row.key || (only && row.key !== only)) continue;
      // 短文朗讀是 VOICEVOX 合成的，秒數在合成時就記下了（gen-audio --story），不要用 Whisper 蓋掉
      if (row.kind === "story") continue;
      // 一小段一個時間（點一段只播那段）：小段當成一句來對
      const lines: TranscriptLine[] = lineUnits(trackLines(row, transcript)).map((text) => ({ speaker: null, text }));
      const text = lines.filter((l) => !isSeparator(l)).map((l) => l.text.replace(/[（(][ぁ-ゖァ-ヺー]+[）)]/g, "")).join("");
      if (!text) {
        console.log(`L${n} ${row.key} ${row.label}：沒有課文，跳過`);
        continue;
      }
      const chars = transcribe(row.key, urls[row.key], text);
      const wavFile = join(OUT, "wav", `${row.key}.wav`);
      const duration = durationOf(wavFile);
      const res = timeLines(lines, chars, duration);
      // 切點吸到音檔真正的停頓上（Whisper 的時間常差 0.2～0.5 秒）
      if (!flag("no-snap")) {
        const { samples, rate } = readWav(wavFile);
        const db = frameDb(samples, rate);
        const snapped = snapToGaps(res, findGaps(db), duration, db);
        res.forEach((r, i) => Object.assign(r, snapped[i]));
      }
      const avg = res.reduce((s, r) => s + r.ratio, 0) / res.length;
      // 寧可不能點，也不要點了播錯句：對不到一半的句子不給秒數（夾在兩句都很準的句子中間的短句例外：
      // 5 字以內的「はーい」「乾杯！」聽寫常漏，但時間由前後句決定；第一句、最後一句不算）；整軌平均不到六成（音檔和スクリプト對不上）整軌不給
      const sure = (i: number) => (res[i]?.ratio ?? 0) >= 0.8;
      const keep = (i: number) => res[i].ratio >= 0.5 || (sure(i - 1) && sure(i + 1) && [...normalizeLine(res[i].line.text)].length <= 5);
      // 一段分成兩軌（前半／後半）時每軌本來就只對到一半，不看整軌平均
      const whole = avg >= 0.6 || !!row.part;
      if (whole) timing[row.key] = res.flatMap((r, i): TimingEntry[] => (keep(i) ? [[lineHash(r.line.text), r.start, r.end]] : []));
      else delete timing[row.key];
      const dropped = !whole ? res.length : res.filter((_, i) => !keep(i)).length;
      console.log(`L${n} ${row.key} ${row.label}：${res.length} 句，平均對到 ${Math.round(avg * 100)}%${dropped ? `，${dropped} 句不給秒數` : ""}`);
      res.forEach((r, i) => {
        report.push([row.key, row.label, i + 1, r.ratio.toFixed(2), r.start, r.end, `"${r.line.text.replace(/"/g, '""')}"`].join(","));
        if (r.ratio < 0.5 && whole && !row.part) weak.push(`  ${row.key} #${i + 1}（${Math.round(r.ratio * 100)}%）${r.line.text}`);
      });
    }
  }

  const sorted = Object.fromEntries(Object.entries(timing).sort(([x], [y]) => x.localeCompare(y)));
  writeFileSync(TIMING, `${JSON.stringify(sorted).replace(/\],"/g, '],\n"')}\n`);
  writeFileSync(join(OUT, "report.csv"), `${report.join("\n")}\n`);
  console.log(`\n寫入 ${TIMING}；報告 ${OUT}/report.csv`);
  if (weak.length) console.log(`對到不到一半的句子（不含整軌不給的；${weak.length}）：\n${weak.join("\n")}`);
}

main().catch((e) => die(e instanceof Error ? e.message : String(e)));
