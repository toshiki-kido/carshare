// 全国の貸出場所データ。都道府県ごとに分けてあり、必要な地域の分だけを読み込む（一度読んだ分は端末に残る）。
// stations/index.json … 確認日・車種の一覧・県ごとの数・約25km四方ごとの数　　stations/01〜47.json … その県の貸出場所
(() => {
  'use strict';
  const COMPANIES = ['mitsui', 'times', 'orix'], CELL = .25, DIR = './stations/';
  const list = [], files = new Map(), listeners = [];
  let index = null, opening = null, whole = null;
  async function json(path) {
    const response = await fetch(path);
    if (!response.ok) throw Error('貸出場所のデータを読み込めませんでした。');
    return response.json();
  }
  function open() {
    return opening || (opening = json(DIR + 'index.json').then(data => {
      index = data;
      index.cells = data.cells.map(([pref, lat, lng, ...n]) => ({ pref, lat: lat / 1e3, lng: lng / 1e3, n: Object.fromEntries(COMPANIES.map((company, i) => [company, n[i]])) }));
      index.total = Object.fromEntries(COMPANIES.map((company, i) => [company, Object.values(data.prefs).reduce((sum, pref) => sum + pref.n[i], 0)]));
      return index;
    }).catch(error => { opening = null; throw error; }));
  }
  const url = {
    times: row => 'https://share.timescar.jp/view/station/detail.jsp?scd=' + row[0],
    orix: row => 'https://station.orix-carshare.com/orix-carshare/spot/detail?code=' + row[0],
    mitsui: row => 'https://www.carshares.jp/station/' + (row[5].endsWith('/') ? row[5] : row[5] + '/' + row[1] + '/')
  };
  // 1行 = [番号, 名前, 都道府県より後ろの住所, 緯度, 経度, 位置のめやす（三井はページの場所）, 車種の番号…]
  function expand(file) {
    const rows = [];
    for (const company of COMPANIES) for (const row of file[company]) {
      const lat = row[3] / 1e5, lng = row[4] / 1e5, sin = Math.sin(lat * Math.PI / 180);
      rows.push({ id: company + '-' + row[0], company, name: row[1], address: file.name + row[2], lat, lng, url: url[company](row), approx: company === 'mitsui' ? 0 : row[5], models: row.slice(6).map(i => index.models[i]).filter(Boolean),
        // 地図の拡大率0での位置。毎回の計算を減らすために持っておく。
        x: (lng + 180) / 360 * 256, y: (.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * 256 });
    }
    return rows;
  }
  const ready = code => files.get(code) === true;
  function load(codes) {
    return Promise.all(codes.map(code => {
      const now = files.get(code); if (now) return now;
      const job = json(DIR + code + '.json?h=' + index.prefs[code].h).then(file => { for (const row of expand(file)) list.push(row); files.set(code, true); for (const tell of listeners) tell(); }).catch(error => { files.delete(code); throw error; });
      files.set(code, job); return job;
    }));
  }
  const count = codes => codes.reduce((sum, code) => sum + index.prefs[code].n.reduce((a, b) => a + b, 0), 0);
  // 範囲の中に貸出場所がある県
  function inside(south, west, north, east) {
    const found = new Set();
    for (const cell of index.cells) if (cell.lat > south - CELL && cell.lat < north + CELL && cell.lng > west - CELL && cell.lng < east + CELL) found.add(cell.pref);
    return [...found];
  }
  // その地点の周り（なければ一番近い所）の県
  function near(point) {
    const found = inside(point.lat - .05, point.lng - .05, point.lat + .05, point.lng + .05); if (found.length) return found;
    let best = Infinity, pref = ''; for (const cell of index.cells) { const far = Math.pow((cell.lng - point.lng) * Math.cos(point.lat * Math.PI / 180), 2) + Math.pow(cell.lat - point.lat, 2); if (far < best) { best = far; pref = cell.pref; } }
    return pref ? [pref] : [];
  }
  const around = point => open().then(() => load(near(point)));
  // 全部の県。名前や車種で全国から探す時だけ使う。
  const everything = () => whole || (whole = open().then(() => load(Object.keys(index.prefs))).catch(error => { whole = null; throw error; }));
  window.StationData = { open, load, around, everything, inside, near, ready, count, list, onload: tell => listeners.push(tell), get index() { return index; }, get complete() { return Boolean(index) && Object.keys(index.prefs).every(ready); } };
})();
