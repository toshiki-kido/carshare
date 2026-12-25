const PREFIX = 'carshare-' + encodeURIComponent(self.registration.scope) + '-';
const CACHE = PREFIX + 'v55';
const urls = ["./hokkaido-stations.json?v=55","./station-cars.js?v=55","./hokkaido-places.json?v=55","./place-search.js?v=55","./station-map.js?v=55","./station-map.css?v=55","./fine-controls.js?v=55","./fine-controls.css?v=55","./assets/cars/t-freed.jpg","./assets/cars/t-fit.jpg","./assets/cars/t-roox.jpg","./assets/cars/t-mazda2.jpg","./assets/cars/t-nbox.jpg","./assets/cars/t-wagonr_smile.jpg","./assets/cars/t-roomy.jpg","./assets/cars/t-cx5.jpg","./assets/cars/t-leaf.png","./assets/cars/t-serena.jpg","./assets/cars/m-forester-old.jpg","./map-config.json","./map-ui.css?v=55","./map-ui.js?v=55","./map-services.js?v=55","./selected-car.js?v=55","./assets/orix-logo.png","./assets/pins/mitsui.png","./assets/pins/times.png","./assets/pins/orix.png","./assets/cars/o-note.webp","./assets/cars/o-fit.webp","./assets/cars/o-rocky.webp","./stay.js?v=55","./controls.js?v=55","./map.js?v=55","./vendor/leaflet/leaflet.js","./vendor/leaflet/leaflet.css","./assets/cars/t-cx30.jpg","./assets/cars/m-sienta.jpg","./assets/cars/m-yaris.jpg", "./assets/cars/m-raize.jpg", "./assets/cars/m-vezel.jpg", "./assets/cars/m-harrier.jpg", "./assets/cars/m-rav4.jpg", "./assets/cars/m-forester.jpg", "./assets/cars/m-voxy.jpg", "./assets/cars/m-alphard.jpg", "./assets/cars/m-nx.jpg", "./assets/cars/t-yariscross.jpg", "./assets/cars/t-raize.jpg", "./assets/cars/t-chr.jpg", "./assets/cars/t-noah.jpg", "./assets/cars/t-aqua.jpg", "./assets/cars/t-yaris.jpg", "./assets/cars/t-note_e-power.jpg", "./assets/cars/t-solio.jpg", "./assets/cars/t-hustler.jpg", "./assets/cars/t-swift.jpg", "./assets/cars/t-sienta.jpg", "./assets/cars/t-prius.jpg"].concat(['./', './index.html', './carshare.html', './manifest.webmanifest', './pwa.js', './icons/icon-32.png?v=55', './icons/icon-180.png?v=55', './icons/icon-192.png?v=55', './icons/icon-512.png?v=55', './icons/icon-maskable-512.png?v=55']);
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(urls))));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener('message', event => { if (event.data?.type === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  // 貸出場所のデータは毎日変わりうるので、つながる時は新しいものを使う。つながらない・遅い時は保存分。
  if (url.pathname.endsWith('/hokkaido-stations.json')) {
    event.respondWith(caches.open(CACHE).then(async cache => {
      const saved = await cache.match(event.request);
      const fresh = fetch(event.request, { cache: 'no-cache' }).then(async response => {
        if (!response.ok) throw Error(String(response.status));
        await cache.put(event.request, response.clone());
        return response;
      });
      if (!saved) return fresh;
      return Promise.race([fresh, new Promise(resolve => setTimeout(resolve, 4000, saved))]).catch(() => saved);
    }));
    return;
  }
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match(event.request)) || cache.match(new URL('./index.html', self.registration.scope).href);
    }));
  } else {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(event.request)) || fetch(event.request)));
  }
});



