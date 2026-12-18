import { describe, expect, it } from "vitest";
import { nextShadowStep, parseShadow, shadowGapMs } from "./shadowing";

const c = (start: number, end: number) => ({ start, end });
const cues = [c(0, 1), null, c(2, 4), c(4, 5)];

describe("shadowing", () => {
  it("repeats a phrase, then moves to the next one with timing", () => {
    expect(nextShadowStep(cues, 0, 1, { reps: 2, gap: 1 })).toEqual({ i: 0, rep: 2 });
    expect(nextShadowStep(cues, 0, 2, { reps: 2, gap: 1 })).toEqual({ i: 2, rep: 1 }); // 跳過沒秒數的
    expect(nextShadowStep(cues, 3, 1, { reps: 1, gap: 1 })).toBeNull(); // 最後一段
  });
  it("loops forever when reps is 0", () => {
    expect(nextShadowStep(cues, 3, 99, { reps: 0, gap: 0 })).toEqual({ i: 3, rep: 100 });
  });
  it("waits in proportion to the phrase length", () => {
    expect(shadowGapMs(c(2, 4), { reps: 1, gap: 1.5 })).toBe(3400);
    expect(shadowGapMs(c(2, 4), { reps: 1, gap: 0 })).toBe(150);
  });
  it("falls back to defaults for bad stored settings", () => {
    expect(parseShadow(null)).toEqual({ reps: 1, gap: 1 });
    expect(parseShadow('{"reps":0,"gap":2}')).toEqual({ reps: 0, gap: 2 });
    expect(parseShadow('{"reps":7,"gap":"x"}')).toEqual({ reps: 1, gap: 1 });
  });
});
