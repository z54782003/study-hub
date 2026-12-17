// 單字庫「發音檔」欄的檔名：{種類}-{內容雜湊 8 碼}-{產生設定雜湊 6 碼}.mp3
//   種類：w＝單字、e1＝例句、e2＝例句2、u＝搭配・用法的一行（一頁可以有好幾個，靠內容雜湊對到是哪一行）
//   d＝漢字庫「📘 詳解」的一句例句（2026-12-18 起，同樣放在漢字頁的「發音檔」欄，靠內容雜湊對到是哪一句）
//   k＝漢字庫「例詞」的一行（2026-12-06 起，放在漢字頁的「發音檔」欄；一頁好幾個，靠內容雜湊對到是哪個例詞）
//   內容雜湊：Notion 的文字（單字＋音標/假名＋聲調／例句／搭配那一行要念的日文）。App 用它判斷音檔還是不是最新的，對不上就退回瀏覽器發音。
//   產生設定雜湊：語者、讀音表、比對規則的版本。腳本用它判斷要不要重產（換語者就全部重產）。
// 腳本（scripts/gen-audio.ts）和伺服器端（src/lib/data.ts）共用；用到 node:crypto，不要在瀏覽器端 import。
import { createHash } from "node:crypto";
import type { AudioRef } from "./types";
import { usageSpeechTexts } from "./usage";
import { affixInput } from "./jaAudio";

export type AudioKind = "w" | "e1" | "e2" | "u" | "k" | "b" | "d";
/** 每頁最多一個的種類；搭配（u）一行一個，另外用 usageAudioTexts */
export type SingleKind = Exclude<AudioKind, "u" | "k" | "b" | "d">;
export const AUDIO_KINDS: SingleKind[] = ["w", "e1", "e2"];
export const AUDIO_PROPERTY = "發音檔";

export type AudioSource = { word: string; reading: string; pitch: number | null; ex1: string; ex2: string; usage: string };

const sha1 = (s: string) => createHash("sha1").update(s).digest("hex");

/** 這種音檔的文字；沒有就不產（例句2 空白、例句只有「—」這類符號、單字帶「〜」） */
export function audioText(kind: SingleKind, src: AudioSource): string | null {
  // 帶「〜」的字（〜先）也產：送讀音（affixInput），讀音沒有假名就不產
  if (kind === "w") return !src.word.trim() || (/[〜～~]/.test(src.word) && !affixInput(src.word, src.reading)) ? null : JSON.stringify([src.word, src.reading, src.pitch]);
  const t = (kind === "e1" ? src.ex1 : src.ex2).trim();
  return /[\p{L}\p{N}]/u.test(t) ? t : null;
}

/** 搭配・用法裡要產音檔的句子（和單字卡喇叭念的一樣） */
export const usageAudioTexts = (src: AudioSource) => usageSpeechTexts(src.usage);

export const contentHash = (kind: AudioKind, text: string) => sha1(`${kind}\n${text}`).slice(0, 8);

export const audioFileName = (kind: AudioKind, content: string, gen: string) => `${kind}-${content}-${gen}.mp3`;

export function parseAudioFileName(name: string): { kind: AudioKind; content: string; gen: string } | null {
  const m = name.match(/^(w|e1|e2|u|k|b|d)-([0-9a-f]{8})-([0-9a-f]{6})\.mp3$/);
  return m ? { kind: m[1] as AudioKind, content: m[2], gen: m[3] } : null;
}

/** 腳本用：產生設定的雜湊（語者、讀音表…）；任何一項改了，所有音檔都會重產 */
export const genHash = (settings: unknown) => sha1(JSON.stringify(settings)).slice(0, 6);

/** 單字、例句各一個；搭配照「要念的日文」對到音檔 */
export type CurrentAudio = Partial<Record<SingleKind, AudioRef>> & { u?: Record<string, AudioRef> };

/**
 * 伺服器端：從 Notion 頁面的「發音檔」欄挑出還是最新的音檔（內容雜湊和目前的文字對得上）。
 * Notion 檔案網址一小時後失效，fallback 是 App 的轉址路徑，播放時過期了就走它。
 */
export function currentAudio(
  pageId: string,
  src: AudioSource,
  files: { name: string; url: string; expires: string | null }[],
): CurrentAudio {
  const out: CurrentAudio = {};
  const usage = usageAudioTexts(src);
  for (const f of files) {
    const p = parseAudioFileName(f.name);
    if (!p) continue;
    if (p.kind === "k" || p.kind === "b" || p.kind === "d") continue;
    if (p.kind === "u") {
      const text = usage.find((t) => contentHash("u", t) === p.content);
      if (text) (out.u ??= {})[text] = { url: f.url, expires: f.expires, fallback: `/api/vocab-audio/${pageId}/u-${p.content}` };
      continue;
    }
    const text = audioText(p.kind, src);
    if (text && contentHash(p.kind, text) === p.content)
      out[p.kind] = { url: f.url, expires: f.expires, fallback: `/api/vocab-audio/${pageId}/${p.kind}` };
  }
  return out;
}

// ── 漢字庫的例詞 ─────────────────────────────────────

/** 漢字例詞音檔的內容：詞＋讀音（改了任一個就退回瀏覽器發音） */
export const kanjiExampleText = (word: string, reading: string) => JSON.stringify([word, reading]);
export const kanjiExampleKey = (word: string, reading: string) => `${word}｜${reading}`;

/** 伺服器端：漢字頁「發音檔」欄裡對得上目前例詞的音檔，key＝「詞｜讀音」 */
export function kanjiExampleAudio(
  pageId: string,
  examples: { word: string; reading: string }[],
  files: { name: string; url: string; expires: string | null }[],
): Record<string, AudioRef> {
  const out: Record<string, AudioRef> = {};
  const byHash = new Map(examples.map((e) => [contentHash("k", kanjiExampleText(e.word, e.reading)), e]));
  for (const f of files) {
    const p = parseAudioFileName(f.name);
    const e = p?.kind === "k" ? byHash.get(p.content) : undefined;
    if (e) out[kanjiExampleKey(e.word, e.reading)] = { url: f.url, expires: f.expires, fallback: `/api/vocab-audio/${pageId}/k-${p!.content}` };
  }
  return out;
}

// ── ビジネス講義的スクリプト・範例會話 ─────────────────────

/** 一句台詞一個音檔（b-內容雜湊），內容＝台詞的日文（不含說話者、翻譯）；改了就退回瀏覽器發音 */
export const bizLineHash = (text: string) => contentHash("b", text);

/** 伺服器端：講義頁「發音檔」欄裡對得上目前台詞的音檔，key＝台詞 */
export function bizAudio(pageId: string, texts: string[], files: { name: string; url: string; expires: string | null }[]): Record<string, AudioRef> {
  const out: Record<string, AudioRef> = {};
  const byHash = new Map(texts.map((t) => [bizLineHash(t), t]));
  for (const f of files) {
    const p = parseAudioFileName(f.name);
    const t = p?.kind === "b" ? byHash.get(p.content) : undefined;
    if (t) out[t] = { url: f.url, expires: f.expires, fallback: `/api/vocab-audio/${pageId}/b-${p!.content}` };
  }
  return out;
}

// ── 漢字庫「📘 詳解」的例句 ───────────────────────────

/** 一句例句一個音檔（d-內容雜湊），內容＝例句的日文（「漢字（かな）」照原樣）；改了就退回瀏覽器發音 */
export const detailExampleHash = (ja: string) => contentHash("d", ja);

/** 伺服器端：漢字頁「發音檔」欄裡對得上目前詳解例句的音檔，key＝例句日文 */
export function detailAudio(pageId: string, texts: string[], files: { name: string; url: string; expires: string | null }[]): Record<string, AudioRef> {
  const out: Record<string, AudioRef> = {};
  const byHash = new Map(texts.map((t) => [detailExampleHash(t), t]));
  for (const f of files) {
    const p = parseAudioFileName(f.name);
    const t = p?.kind === "d" ? byHash.get(p.content) : undefined;
    if (t) out[t] = { url: f.url, expires: f.expires, fallback: `/api/vocab-audio/${pageId}/d-${p!.content}` };
  }
  return out;
}
