// 課文音檔逐段播放：把 Whisper 估的切點吸到音檔真正的停頓上（scripts/align-lesson-audio.ts 用）。
// Whisper（DTW）給的時間常差 0.2～0.5 秒：切點落在說話中間，結尾混進下一段開頭、或開頭少半個字；
// 短句「はい」還會整段對歪。音檔是錄音室錄的，段落之間有乾淨的停頓，照音量找出停頓，
// 每段的開頭吸到「最近的停頓結束處」，前一段就播到那個停頓裡。

export type Gap = { s: number; e: number };
export type Seg = { start: number; end: number };

const FRAME = 0.01;

/** 每 10ms 的音量（dB），samples 是 -1～1 的單聲道 */
export function frameDb(samples: Float32Array, rate: number): Float32Array {
  const f = Math.round(rate * FRAME);
  const n = Math.floor(samples.length / f);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = i * f; j < (i + 1) * f; j++) sum += samples[j] * samples[j];
    out[i] = 10 * Math.log10(sum / f + 1e-10);
  }
  return out;
}

const pct = (xs: Float32Array, p: number) => {
  const s = Float32Array.from(xs).sort();
  return s[Math.min(s.length - 1, Math.floor(s.length * p))];
};

/** 停頓：音量低於門檻、至少 minLen 秒的區間（促音「っ」的閉塞約 0.1 秒，不能算停頓：そっか、さっき 會從字中間切開）。門檻＝說話音量（第 90 百分位）往下 35 dB，但至少比底噪高 6 dB */
export function findGaps(db: Float32Array, minLen = 0.15): Gap[] {
  if (!db.length) return [];
  const thr = Math.max(pct(db, 0.9) - 35, pct(db, 0.05) + 6);
  const gaps: Gap[] = [];
  let from = -1;
  for (let i = 0; i <= db.length; i++) {
    const quiet = i < db.length && db[i] < thr;
    if (quiet && from < 0) from = i;
    if (!quiet && from >= 0) {
      if ((i - from) * FRAME >= minLen) gaps.push({ s: from * FRAME, e: i * FRAME });
      from = -1;
    }
  }
  return gaps;
}

/** 估的開頭（含 lead 秒的提前量）→ 實際開始說話的時間 */
const LEAD = 0.25;
/** 吸到停頓時：開頭提前幾秒（子音不被切掉）、結尾在停頓裡多留幾秒（尾音） */
const PRE = 0.12;
const TAIL = 0.25;
/** 估的開頭離停頓結束多遠以內才吸過去；沒吸的代價（等於差多少秒）；相鄰兩段開頭最少隔幾秒 */
const WINDOW = 1.0;
const MISS = 0.45;
const MIN_SPEECH = 0.2;
/** 長停頓後這麼短（秒）的一截聲音接著又停：句首的促音（ぜっ、ちょっ），見 snapToGaps */
const TINY = 0.22;
/** 連讀時找谷的範圍：估的開頭前後幾秒 */
const VALLEY_BEFORE = 0.3;
const VALLEY_AFTER = 0.12;
const LATER_START = 0.1;
const LATER_END = 0.15;

/**
 * segs 是同一軌依序的小段（Whisper 估的秒數，start 已提前 LEAD 秒）。
 * 每段的開頭在「附近的停頓結束處」和「不吸」之間選，選法用動態規劃讓總偏差最小，而且開頭要照順序、
 * 相鄰兩段至少隔 MIN_SPEECH 秒（兩段不會吸到同一個停頓）。吸到停頓的段，前一段就播到那個停頓裡。
 * 最後一段的結尾吸到它講完之後的第一個停頓。
 */
export function snapToGaps(segs: Seg[], gaps: Gap[], duration: number, db?: Float32Array): Seg[] {
  const K = segs.length;
  if (!K || !gaps.length) return segs.map((s) => ({ ...s }));
  const onset = segs.map((s) => s.start + LEAD);
  // 每段的候選：-1＝不吸（用原本的估計），否則是停頓編號
  const cands = onset.map((o) => [-1, ...gaps.flatMap((g, gi) => (Math.abs(g.e - o) <= WINDOW ? [gi] : []))]);
  const pos = (k: number, c: number) => (c < 0 ? onset[k] : gaps[c].e);
  // 句首促音（「絶対」的ぜっ｜たい）：長停頓後只有一小截聲音（< TINY 秒）就又安靜不到 0.3 秒，這個短停頓是促音的閉塞，不是段落分界
  // （初級光碟念題號「2」也是一小截聲音，但後面停得比較久，不算）。
  // 前一段要是跨過那個長停頓、結尾只剩這一小截，就是把下一句的第一拍切走了，不能這樣選（「あ、」自己一段的不受影響：它的開頭就在長停頓結束處）
  const tinyAfterPause = gaps.map((g, i) => i > 0 && g.s - gaps[i - 1].e < TINY && g.e - g.s < 0.3 && gaps[i - 1].e - gaps[i - 1].s >= 0.3);
  const cost = (k: number, c: number) => (c < 0 ? MISS : Math.max(0, Math.abs(gaps[c].e - onset[k]) - 0.05));
  const best: number[][] = [];
  const back: number[][] = [];
  for (let k = 0; k < K; k++) {
    best.push(
      cands[k].map((c, ci) => {
        if (!k) return cost(k, c);
        let m = Infinity;
        let arg = -1;
        cands[k - 1].forEach((pc, pi) => {
          const ok = pos(k, c) - pos(k - 1, pc) >= MIN_SPEECH && !(c >= 0 && c === pc);
          if (ok && best[k - 1][pi] < m) {
            m = best[k - 1][pi];
            arg = pi;
          }
        });
        back[k] ??= [];
        back[k][ci] = arg;
        return m + cost(k, c);
      }),
    );
  }
  let ci = best[K - 1].indexOf(Math.min(...best[K - 1]));
  if (!Number.isFinite(best[K - 1][ci])) return segs.map((s) => ({ ...s }));
  const pick = new Array<number>(K);
  for (let k = K - 1; k >= 0; k--) {
    pick[k] = cands[k][ci];
    if (k) ci = back[k][ci];
  }
  // 吸到促音閉塞的段改吸前面那個長停頓（只動這一段的開頭，其他段照動態規劃的結果）
  for (let k = 1; k < K; k++) {
    const c = pick[k];
    if (c > 0 && tinyAfterPause[c] && pick[k - 1] !== c - 1 && pos(k - 1, pick[k - 1]) < gaps[c - 1].s) pick[k] = c - 1;
  }

  // 沒有停頓可吸（「、」後面直接連著念）：切在估的開頭附近音量最低的地方（字和字之間），不要切在母音中間
  const valley = (o: number) => {
    if (!db) return null;
    const from = Math.max(0, Math.round((o - VALLEY_BEFORE) / FRAME));
    const to = Math.min(db.length - 1, Math.round((o + VALLEY_AFTER) / FRAME));
    let best = -1;
    for (let i = from; i <= to; i++) if (best < 0 || db[i] < db[best]) best = i;
    return best < 0 ? null : best * FRAME;
  };
  const cut = pick.map((c, k) => {
    if (c >= 0 || !k) return null;
    const v = valley(onset[k]);
    // 不能切到前一段開頭之前
    const prev = pick[k - 1] >= 0 ? gaps[pick[k - 1]].e : onset[k - 1];
    return v != null && v > prev + 0.15 ? v : null;
  });
  const out = segs.map((s, k) => {
    const c = pick[k];
    const v = cut[k];
    return { start: c >= 0 ? Math.max(gaps[c].s, gaps[c].e - PRE) : v != null ? v : s.start, end: s.end };
  });
  for (let k = 0; k < K; k++) {
    const next = k + 1 < K ? pick[k + 1] : -1;
    if (k + 1 < K && cut[k + 1] != null) out[k].end = cut[k + 1]! + 0.02;
    else if (next >= 0) {
      const g = gaps[next];
      // 前一段的結尾＝下一段開頭前的那個停頓（留尾音，但不超過停頓）；估的結尾比停頓早很多（中間是長停頓）也一樣
      out[k].end = Math.min(g.e - 0.03, g.s + TAIL);
    } else if (k === K - 1) {
      // 最後一段：講完後的第一個停頓（只找原本結尾附近，原本結尾＝最後一個字＋1 秒）
      const g = gaps.find((x) => x.s > out[k].start + MIN_SPEECH && x.s >= segs[k].end - 1.3 && x.s <= segs[k].end + 0.5);
      if (g) out[k].end = Math.min(g.e, g.s + TAIL, duration);
    }
    if (out[k].end < out[k].start + 0.3) out[k].end = Math.min(duration, out[k].start + 0.3);
  }
  // 吸錯停頓時寧可多播一點：開頭最多比原本晚 LATER_START 秒（不切掉字頭）、結尾最多比原本晚 LATER_END 秒（不念到下一句）；
  // 往前提早、往前收尾（原本切到下一句的開頭）照吸的結果
  return out.map((s, k) => {
    const start = Math.min(s.start, segs[k].start + LATER_START);
    const end = Math.max(start + 0.3, Math.min(s.end, segs[k].end + LATER_END));
    return { start: Math.round(start * 100) / 100, end: Math.round(Math.min(duration, end) * 100) / 100 };
  });
}
