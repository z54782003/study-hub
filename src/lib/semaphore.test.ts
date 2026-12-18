import { describe, expect, it } from "vitest";
import { semaphore } from "./semaphore";

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("semaphore", () => {
  it("同時最多 limit 個，放出一個就輪到下一個（先來先做）", async () => {
    const s = semaphore(2);
    const order: number[] = [];
    let running = 0;
    let peak = 0;
    const job = async (n: number, wait: Promise<void>) => {
      await s.acquire();
      running++;
      peak = Math.max(peak, running);
      order.push(n);
      await wait;
      running--;
      s.release();
    };
    const gates = [0, 1, 2, 3].map(() => {
      let open!: () => void;
      return { p: new Promise<void>((r) => (open = r)), open: () => open() };
    });
    const all = gates.map((g, i) => job(i, g.p));
    await tick();
    expect(order).toEqual([0, 1]);
    expect(s.waiting).toBe(2);
    gates[0].open();
    await tick();
    await tick();
    expect(order).toEqual([0, 1, 2]);
    gates.forEach((g) => g.open());
    await Promise.all(all);
    expect(peak).toBe(2);
    expect(s.active).toBe(0);
    expect(s.waiting).toBe(0);
  });
});
