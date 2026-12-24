// 单词记忆助手 Service Worker —— 离线缓存
// 仅 HTTPS / localhost 启用；子路径（如 /vocab/）和根路径都适用。
const CACHE = 'vocab-app-v4';
const ASSETS = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function offline() {
  return new Response('离线且没有缓存', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;          // 跨域（GitHub API）直接走网络
  if (url.pathname.endsWith('_data.json')) return;          // 数据文件不缓存

  // 页面：网络优先，但最多等 3 秒；超时/断网立即用缓存，保证随时能打开
  if (e.request.mode === 'navigate') {
    const net = fetch(e.request).then(res => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    });
    const race = Promise.race([
      net,
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000)),
    ]);
    e.respondWith(
      race.catch(() => caches.match(e.request).then(c => c || caches.match('./')).then(c => c || offline()))
    );
    return;
  }

  // 静态资源：缓存优先
  e.respondWith(
    caches.match(e.request).then(cached => cached || fetch(e.request).then(res => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(offline))
  );
});
