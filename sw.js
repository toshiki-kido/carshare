const PREFIX = 'carshare-' + encodeURIComponent(self.registration.scope) + '-';
const CACHE = PREFIX + 'v54';
const urls = ["./hokkaido-stations.json?v=54","./station-cars.js?v=54","./hokkaido-places.json?v=54","./place-search.js?v=54","./station-map.js?v=54","./station-map.css?v=54","./fine-controls.js?v=54","./fine-controls.css?v=54","./assets/cars/t-freed.jpg","./assets/cars/t-fit.jpg","./assets/cars/t-roox.jpg","./assets/cars/t-mazda2.jpg","./assets/cars/t-nbox.jpg","./assets/cars/t-wagonr_smile.jpg","./assets/cars/t-roomy.jpg","./assets/cars/t-cx5.jpg","./assets/cars/t-leaf.png","./assets/cars/t-serena.jpg","./assets/cars/m-forester-old.jpg","./map-config.json","./map-ui.css?v=54","./map-ui.js?v=54","./map-services.js?v=54","./selected-car.js?v=54","./assets/orix-logo.png","./assets/pins/mitsui.png","./assets/pins/times.png","./assets/pins/orix.png","./assets/cars/o-note.webp","./assets/cars/o-fit.webp","./assets/cars/o-rocky.webp","./stay.js?v=54","./controls.js?v=54","./map.js?v=54","./vendor/leaflet/leaflet.js","./vendor/leaflet/leaflet.css","./assets/cars/t-cx30.jpg","./assets/cars/m-sienta.jpg","./assets/cars/m-yaris.jpg", "./assets/cars/m-raize.jpg", "./assets/cars/m-vezel.jpg", "./assets/cars/m-harrier.jpg", "./assets/cars/m-rav4.jpg", "./assets/cars/m-forester.jpg", "./assets/cars/m-voxy.jpg", "./assets/cars/m-alphard.jpg", "./assets/cars/m-nx.jpg", "./assets/cars/t-yariscross.jpg", "./assets/cars/t-raize.jpg", "./assets/cars/t-chr.jpg", "./assets/cars/t-noah.jpg", "./assets/cars/t-aqua.jpg", "./assets/cars/t-yaris.jpg", "./assets/cars/t-note_e-power.jpg", "./assets/cars/t-solio.jpg", "./assets/cars/t-hustler.jpg", "./assets/cars/t-swift.jpg", "./assets/cars/t-sienta.jpg", "./assets/cars/t-prius.jpg"].concat(['./', './index.html', './carshare.html', './manifest.webmanifest', './pwa.js', './icons/icon-32.png?v=54', './icons/icon-180.png?v=54', './icons/icon-192.png?v=54', './icons/icon-512.png?v=54', './icons/icon-maskable-512.png?v=54']);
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
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match(event.request)) || cache.match(new URL('./index.html', self.registration.scope).href);
    }));
  } else {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(event.request)) || fetch(event.request)));
  }
});



