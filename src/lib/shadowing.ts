import type { Cue } from "./lessonTiming";

/** 跟讀設定：reps＝每段播幾次（0＝一直重複這段），gap＝播完停多久（那段長度的幾倍，0＝不停） */
export type ShadowSettings = { reps: number; gap: number };

export const SHADOW_REPS = [1, 2, 3, 0] as const;
export const SHADOW_GAPS = [0, 1, 1.5, 2] as const;
export const DEFAULT_SHADOW: ShadowSettings = { reps: 1, gap: 1 };

/** 存在 localStorage 的設定（壞掉或不在選項裡就用預設） */
export function parseShadow(raw: string | null): ShadowSettings {
  try {
    const v = JSON.parse(raw ?? "");
    const reps = (SHADOW_REPS as readonly number[]).includes(v?.reps) ? v.reps : DEFAULT_SHADOW.reps;
    const gap = (SHADOW_GAPS as readonly number[]).includes(v?.gap) ? v.gap : DEFAULT_SHADOW.gap;
    return { reps, gap };
  } catch {
    return DEFAULT_SHADOW;
  }
}

/** 第 i 段播完（這是第 rep 次）之後要播哪一段：同一段再一次、下一段有秒數的，或 null＝這軌播完了 */
export function nextShadowStep(cues: (Cue | null)[], i: number, rep: number, s: ShadowSettings): { i: number; rep: number } | null {
  if (s.reps === 0 || rep < s.reps) return { i, rep: rep + 1 };
  for (let j = i + 1; j < cues.length; j++) if (cues[j]) return { i: j, rep: 1 };
  return null;
}

/** 播完一段後停多久（毫秒）：段落長度 × 倍數，再加 0.4 秒反應時間；不停就留 0.15 秒換氣 */
export const shadowGapMs = (cue: Cue, s: ShadowSettings) => (s.gap ? Math.round(((cue.end - cue.start) * s.gap + 0.4) * 1000) : 150);
