import { describe, expect, it } from "vitest";
import { dictationItems, dictationTarget, gradeDictation } from "./dictation";

describe("課文聽寫", () => {
  it("只出整句都有秒數、夠長的句子", () => {
    const lines = [
      { speaker: "A", text: "はい。" },
      { speaker: "B", text: "駅（えき）まで、歩（ある）いて行（い）きます。" },
      { speaker: null, text: "⋮" },
      { speaker: "A", text: "じゃあ、また明日（あした）。" },
    ];
    // 小段：はい。／駅まで、／歩いて行きます。／⋮／じゃあ、／また明日。
    const cues = [{ start: 0, end: 1 }, { start: 1, end: 2 }, { start: 2, end: 3 }, null, { start: 5, end: 6 }, null];
    const items = dictationItems(lines, cues);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ first: 1, start: 1, end: 3 });
  });
  it("振假名的詞照使用者寫的漢字或假名比", () => {
    expect(dictationTarget("駅（えき）まで歩（ある）いて行（い）きます。", "えきまで歩いていきます")).toBe("えきまで歩いていきます。");
    expect(dictationTarget("（私（わたし）は）学生（がくせい）です。", "がくせいです")).toBe("がくせいです。");
    expect(dictationTarget("（私（わたし）は）学生（がくせい）です。", "わたしはがくせいです")).toBe("わたしはがくせいです。");
  });
  it("標出漏掉的字，標點、片假名平假名不扣", () => {
    const g = gradeDictation("コーヒーを飲（の）みませんか。", "こーひーのみませんか");
    expect(g.total).toBe(11);
    expect(g.correct).toBe(10);
    expect(g.chars.find((c) => !c.ok)?.c).toBe("を");
    expect(g.exact).toBe(false);
    expect(gradeDictation("コーヒーを飲（の）みませんか。", "コーヒーを飲みませんか").exact).toBe(true);
    expect(gradeDictation("はい、そうです。", "はいそうですね").extra).toBe(1);
  });
});
