(() => {
  'use strict';
  const defaults = {
    tiles: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    tilesAttribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    route: 'https://router.project-osrm.org/route/v1/driving/',
    routeFallbacks: ['https://routing.openstreetmap.de/routed-car/route/v1/driving/'],
    search: 'https://photon.komoot.io/api/',
    addressSearch: 'https://msearch.gsi.go.jp/address-search/AddressSearch',
    postalSearch: 'https://geoapi.heartrails.com/api/json?method=searchByPostal&postal='
  };
  let config;
  const addressLike = text => /[市区町村郡条]|丁目|番地|\d/.test(text.normalize('NFKC'));
  async function json(url, timeout = 12000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(url, { signal: controller.signal, credentials: 'omit' });
      if (!response.ok) throw Error(response.status === 429 ? 'アクセスが集中しています。少し待って再試行してください。' : '地図サービスに接続できませんでした。');
      return await response.json();
    } catch (error) {
      if (controller.signal.aborted) throw Error('接続に時間がかかっています。通信を確認して再試行してください。');
      throw error;
    } finally { clearTimeout(timer); }
  }
  function getConfig() {
    return config || (config = json('./map-config.json', 4000).then(value => ({ ...defaults, ...value })).catch(() => ({ ...defaults })));
  }
  async function route(config, coordinates) {
    const urls = [...new Set([config.route, ...(config.routeFallbacks || [])])];
    let lastError;
    for (const endpoint of urls) {
      try {
        const data = await json(endpoint + coordinates + '?overview=simplified&geometries=geojson&steps=false');
        if (data.code !== 'Ok' || !data.routes?.length) throw Error('往復できる道路ルートが見つかりません。道路や駐車場の近くを選んでください。');
        return data;
      } catch (error) { lastError = error; }
    }
    throw Error('経路を取得できませんでした。通信を確認して「往復ルートを再計算」を押してください。' + (lastError?.message?.includes('道路') ? ' 道路沿いの地点もお試しください。' : ''));
  }
  // 日本だけを検索対象にする（西,南,東,北）。
  const area = [122.8, 23.9, 146, 45.7];
  const inArea = (lat, lng) => lng >= area[0] && lng <= area[2] && lat >= area[1] && lat <= area[3];
  const digits = { 〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  // 「北一条西二丁目」と「北1条西2-」を同じ表記として比べる。
  function normalize(text) {
    return String(text || '').normalize('NFKC').toLowerCase().replace(/\s/g, '').replace(/^(北海道|東京都|京都府|大阪府|[^都道府県市区町村]{2,3}県)(?=.)/, '')
      .replace(/([一二三四五六七八九])?十([一二三四五六七八九])?/g, (_, tens, ones) => String((tens ? digits[tens] : 1) * 10 + (ones ? digits[ones] : 0)))
      .replace(/[〇一二三四五六七八九]/g, c => digits[c])
      .replace(/[‐‑–—−ー](?=\d)/g, '-').replace(/丁目|番地の?|番/g, '-').replace(/号/g, '');
  }
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function searchPlaces(config, query, center) {
    const data = await json(config.search + '?q=' + encodeURIComponent(query) + '&limit=10&bbox=' + area.join(',') + '&lat=' + center.lat + '&lon=' + center.lng, 6000);
    if (!Array.isArray(data?.features)) throw Error('検索結果を読み込めませんでした。');
    const places = [];
    for (const feature of data.features) {
      if (!Array.isArray(feature?.geometry?.coordinates)) continue;
      const [lng, lat] = feature.geometry.coordinates, p = feature.properties || {};
      if (!inArea(lat, lng)) continue;
      const name = p.name || [p.street, p.housenumber].filter(Boolean).join(' ') || '検索した地点';
      places.push({ lat, lng, name, area: [p.city || p.county, p.district || p.locality].filter(v => v && v !== name).join(' '), kind: p.osm_value || p.type || '', tags: p.osm_key ? p.osm_key + '=' + p.osm_value : '' });
    }
    return places;
  }
  async function searchAddresses(config, query) {
    const data = await json(config.addressSearch + '?q=' + encodeURIComponent(query), 8000);
    if (!Array.isArray(data)) throw Error('住所の検索結果を読み込めませんでした。');
    const wanted = normalize(query), places = [];
    for (const feature of data) {
      if (!Array.isArray(feature?.geometry?.coordinates)) continue;
      const [lng, lat] = feature.geometry.coordinates, name = feature.properties?.title || '', found = normalize(name);
      if (!found || !inArea(lat, lng)) continue;
      // 似た地名だけの候補は外し、番地まで入力された場合は町丁目の位置を使う。
      const block = wanted.startsWith(found) && /^[-\d]*$/.test(wanted.slice(found.length));
      if (found.includes(wanted) || block) places.push({ lat, lng, name, area: '住所・地名', kind: '', address: true });
    }
    return places;
  }
  const far = (place, center) => Math.pow((place.lng - center.lng) * Math.cos(center.lat * Math.PI / 180), 2) + Math.pow(place.lat - center.lat, 2);
  async function search(config, query, center) {
    let places = [], failure = null, addresses = addressLike(query) ? searchAddresses(config, query).catch(() => null) : null;
    const started = Date.now();
    try { places = await searchPlaces(config, query, center); }
    catch (error) {
      // 混雑時の一時的な失敗は一度だけ再試行し、その間に住所検索も始める。
      addresses = addresses || searchAddresses(config, query).catch(() => null);
      failure = error;
      // 時間切れだった場合は、さらに待たせないよう再試行しない。
      if (Date.now() - started < 3000) { await pause(700); try { places = await searchPlaces(config, query, center); failure = null; } catch (retryError) { failure = retryError; } }
    }
    if (!places.length || addresses) {
      const fallback = await (addresses || searchAddresses(config, query).catch(() => null));
      if (fallback?.length) { places = places.concat(fallback); failure = null; }
    }
    if (!places.length && failure) throw failure;
    const wanted = normalize(query), station = wanted.replace(/駅$/, '');
    const score = place => { const name = normalize(place.name); return name === wanted ? 0 : name === station ? 1 : name.startsWith(wanted) ? 2 : 3; };
    const unique = [];
    for (const place of places.slice().sort((a, b) => score(a) - score(b) || far(a, center) - far(b, center))) {
      if (!unique.some(other => other.name === place.name && Math.abs(other.lat - place.lat) < .01 && Math.abs(other.lng - place.lng) < .01)) unique.push(place);
    }
    return unique.slice(0, 7);
  }
  async function postal(config, code) {
    const data = await json(config.postalSearch + code, 8000);
    return (data?.response?.location || []).map(p => ({ lat: +p.y, lng: +p.x, name: p.city + p.town, area: '〒' + code.slice(0, 3) + '-' + code.slice(3), kind: '', address: true })).filter(p => inArea(p.lat, p.lng));
  }
  window.MapServices = { json, config: getConfig, route, search, postal };
})();
