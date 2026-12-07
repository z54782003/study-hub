// Study Hub 離線支援：看過的頁面沒網路時還能打開（唯讀）。作答、打勾仍然要連線。
const VERSION = "v3";
// 網路慢（沒斷線）時，有舊內容就先給舊的，不等瀏覽器自己逾時（可能 30–60 秒）
const NET_TIMEOUT_MS = 8000;
const MAX_PAGES = 120;
const MAX_STATIC = 400;
const PAGES = `pages-${VERSION}`;
const STATIC = `static-${VERSION}`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== PAGES && k !== STATIC).map((k) => caches.delete(k))))
      // 每次部署都有新雜湊的 _next/static 檔，舊的只增不減：啟用時也修剪
      .then(() => caches.open(STATIC).then((c) => trim(c, MAX_STATIC)))
      .then(() => self.clients.claim()),
  );
});

// 只留最近的 max 個（cache.keys() 依放進去的順序）
async function trim(cache, max) {
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(keys.length - max, 0))) await cache.delete(k);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // API、音檔、PDF、登入頁不快取
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/tadoku-pdf/") || url.pathname === "/login") return;
  if (req.headers.has("range")) return;

  // 建置產物檔名帶雜湊，內容不會變：先用快取
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(STATIC).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) {
          cache.put(req, res.clone());
          trim(cache, MAX_STATIC);
        }
        return res;
      }),
    );
    return;
  }

  // 頁面（含換頁時的 RSC 資料）：先連線拿最新的；連不上、或慢到 NET_TIMEOUT_MS 才用上次看到的
  event.respondWith(
    caches.open(PAGES).then(async (cache) => {
      const load = async () => {
        const res = await fetch(req);
        // 被導去登入頁的回應不存
        if (res.ok && !res.redirected) {
          cache.put(req, res.clone());
          trim(cache, MAX_PAGES);
        }
        return res;
      };
      // 只拿「同一個網址」的舊內容。換頁的 RSC 資料（?form=て 之類）絕對不能用別的參數頂替，
      // 不然畫面會停在原本的內容、看起來像點了沒反應（2026-11-29 動詞變化表）。
      const hit = await cache.match(req);
      // 只有整頁打開才逾時給舊的；換頁的 RSC 資料照舊等網路（剛作答、打勾後換頁要看到新的）
      if (hit && req.mode === "navigate" && !req.headers.has("rsc")) {
        // 逾時就先給舊的；網路晚點回來照樣更新快取
        const net = load();
        event.waitUntil(net.catch(() => {}));
        return Promise.race([net.catch(() => hit), new Promise((resolve) => setTimeout(() => resolve(hit), NET_TIMEOUT_MS))]);
      }
      try {
        return await load();
      } catch (e) {
        // 連不上：先用同一個網址的舊內容（換頁資料也可以）
        if (hit) return hit;
        // 整頁打開（不是換頁資料）且完全沒網路：退而求其次用同一頁其他參數的版本
        // 抓不到就丟錯，Next 會改成整頁重新載入。
        if (req.mode === "navigate" && !req.headers.has("rsc")) {
          const near = await cache.match(req, { ignoreSearch: true });
          if (near) return near;
        }
        throw e;
      }
    }),
  );
});
