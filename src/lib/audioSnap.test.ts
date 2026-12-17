import { describe, expect, it } from "vitest";
import { findGaps, frameDb, snapToGaps } from "./audioSnap";

/** 造一段音：speech 裡的區間有聲音（正弦波），其他是靜音；16 kHz */
function synth(duration: number, speech: [number, number][]) {
  const rate = 16000;
  const x = new Float32Array(Math.round(duration * rate));
  for (const [s, e] of speech) for (let i = Math.round(s * rate); i < Math.round(e * rate); i++) x[i] = 0.3 * Math.sin(i / 5);
  return frameDb(x, rate);
}

describe("findGaps", () => {
  it("找出說話之間的停頓，促音那種短閉塞不算", () => {
    const db = synth(4, [[0.5, 1.2], [1.3, 1.8], [2.3, 3.5]]); // 1.2–1.3 只有 0.1 秒
    const gaps = findGaps(db);
    expect(gaps.map((g) => [g.s, g.e].map((t) => Math.round(t * 100) / 100))).toEqual([
      [0, 0.5],
      [1.8, 2.3],
      [3.5, 4],
    ]);
  });
});

describe("snapToGaps", () => {
  const db = synth(6, [[0.5, 1.5], [2.0, 2.3], [2.8, 4.0], [4.6, 5.4]]);
  const gaps = findGaps(db);

  it("開頭吸到停頓結束前一點點，前一段播到停頓裡", () => {
    // Whisper 估的：第二段開頭晚了 0.2 秒、第一段結尾混到第二段
    const out = snapToGaps([{ start: 0.3, end: 1.9 }, { start: 1.95, end: 2.6 }], gaps, 6, db);
    expect(out[0].end).toBeLessThanOrEqual(1.9);
    expect(out[0].end).toBeGreaterThan(1.5);
    expect(out[1].start).toBeGreaterThan(1.5);
    expect(out[1].start).toBeLessThan(2.0);
  });

  it("短句「はい」不會和下一段吸到同一個停頓", () => {
    const out = snapToGaps(
      [{ start: 1.85, end: 2.55 }, { start: 2.45, end: 4.1 }, { start: 4.4, end: 5.6 }],
      gaps,
      6,
      db,
    );
    expect(out[0].start).toBeLessThan(2.0);
    expect(out[0].end).toBeGreaterThan(2.3);
    expect(out[0].end).toBeLessThan(2.8);
    expect(out[1].start).toBeGreaterThan(2.3);
    expect(out[1].start).toBeLessThan(2.8);
  });

  it("開頭最多比原本晚 0.1 秒、結尾最多比原本晚 0.15 秒", () => {
    const out = snapToGaps([{ start: 0.3, end: 1.2 }, { start: 2.3, end: 3.0 }], gaps, 6, db);
    expect(out[0].end).toBeLessThanOrEqual(1.35);
    expect(out[1].start).toBeLessThanOrEqual(2.4);
  });

  it("句首促音（ぜっ｜たい）的閉塞不當成分界，第一拍留在這一段", () => {
    // 前一句 0.5–2.0；停頓 2.0–2.6；「ぜっ」2.6–2.78；促音閉塞 2.78–2.98；「たいに…」2.98–4.0
    const db2 = synth(5, [[0.5, 2.0], [2.6, 2.78], [2.98, 4.0]]);
    const g2 = findGaps(db2);
    // Whisper 把第二句開頭估在閉塞後面（B43 的「絶対にお客様に売らないでください」）
    const out = snapToGaps([{ start: 0.3, end: 2.7 }, { start: 2.75, end: 4.1 }], g2, 5, db2);
    expect(out[1].start).toBeLessThan(2.6);
    expect(out[0].end).toBeLessThanOrEqual(2.6);
  });

  it("「あ、」自己一段時，下一段照樣吸到「あ」後面的停頓", () => {
    const db2 = synth(5, [[0.5, 2.0], [2.6, 2.75], [2.95, 4.0]]);
    const g2 = findGaps(db2);
    const out = snapToGaps([{ start: 0.3, end: 2.1 }, { start: 2.35, end: 2.9 }, { start: 2.8, end: 4.1 }], g2, 5, db2);
    expect(out[1].start).toBeLessThan(2.6);
    expect(out[2].start).toBeGreaterThan(2.75);
  });

  it("沒有停頓就照原本的秒數", () => {
    const segs = [{ start: 1, end: 2 }];
    expect(snapToGaps(segs, [], 6)).toEqual(segs);
  });
});
