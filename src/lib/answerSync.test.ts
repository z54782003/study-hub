import { beforeEach, describe, expect, it } from "vitest";
import { FAILED_KEY, flushFailedAnswers, sessionMounted, type Pending } from "./answerSync";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
});

const p = (id: string): Pending => ({ item: { kind: "quiz", id } as Pending["item"], correct: true });
const saved = () => JSON.parse(store.get(FAILED_KEY) ?? "[]").map((x: Pending) => x.item.id);

describe("flushFailedAnswers", () => {
  beforeEach(() => store.clear());

  it("送成功的拿掉，送失敗的留著", async () => {
    store.set(FAILED_KEY, JSON.stringify([p("a"), p("b"), p("c")]));
    const sent: string[] = [];
    const n = await flushFailedAnswers(async (x) => {
      sent.push(x.item.id);
      if (x.item.id === "b") throw new Error("offline");
    });
    expect(sent).toEqual(["a", "b", "c"]);
    expect(n).toBe(2);
    expect(saved()).toEqual(["b"]);
  });

  it("全部成功就清掉 key", async () => {
    store.set(FAILED_KEY, JSON.stringify([p("a")]));
    await flushFailedAnswers(async () => {});
    expect(store.has(FAILED_KEY)).toBe(false);
  });

  it("複習畫面開著時不送（由它自己送）", async () => {
    store.set(FAILED_KEY, JSON.stringify([p("a")]));
    const done = sessionMounted();
    let called = false;
    expect(await flushFailedAnswers(async () => void (called = true))).toBe(0);
    expect(called).toBe(false);
    expect(saved()).toEqual(["a"]);
    done();
    expect(await flushFailedAnswers(async () => {})).toBe(1);
  });

  it("送的期間新增的失敗作答不會被蓋掉", async () => {
    store.set(FAILED_KEY, JSON.stringify([p("a")]));
    await flushFailedAnswers(async () => {
      store.set(FAILED_KEY, JSON.stringify([p("new")]));
      throw new Error("offline");
    });
    expect(saved()).toEqual(["new", "a"]);
  });
});
