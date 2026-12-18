/** 簡單的計數號誌：acquire 拿到 slot 才往下，release 交給下一個排隊的 */
export function semaphore(limit: number) {
  let active = 0;
  const queue: (() => void)[] = [];
  return {
    async acquire() {
      if (active < limit) {
        active++;
        return;
      }
      await new Promise<void>((resolve) => queue.push(resolve));
    },
    release() {
      const next = queue.shift();
      if (next) next(); // slot 直接交給下一個，active 不變
      else active--;
    },
    get active() {
      return active;
    },
    get waiting() {
      return queue.length;
    },
  };
}
