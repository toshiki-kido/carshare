(() => {
  'use strict';
  const nav = document.querySelector('.nav');
  if (!nav) return;
  const bar = document.createElement('button');
  bar.id = 'selectedCarBar';
  bar.type = 'button';
  bar.className = 'selected-car-bar';
  bar.hidden = true;
  nav.append(bar);
  let anchor = null, pending = false, signature = '';
  const names = { mitsui: '三井', times: 'タイムズ', orix: 'オリックス', compare: '3社を比較' };

  function selection() {
    if (quickMode) {
      const button = document.querySelector('[data-vehicle][aria-pressed="true"]:not([hidden])');
      if (!button) return null;
      return {
        anchor: button,
        title: button.querySelector('strong')?.textContent || '選択中の車種',
        photos: [...button.querySelectorAll('.vehicle-photos > figure > img')].map(img => ({ src: img.getAttribute('src'), name: img.alt })),
      };
    }
    const brands = view === 'compare' ? ['mitsui', 'times', 'orix'] : [view];
    const photos = brands.flatMap(brand => (selectionPhotos(brand) || []).map(key => carPhotos[key])).filter(Boolean);
    return {
      anchor: document.getElementById('configs'),
      title: brands.map(brand => names[brand] + '：' + document.getElementById(brand + 'Class').selectedOptions[0].textContent.split('｜')[0]).join(' / '),
      photos: photos.map(photo => ({ src: photo.src, name: photo.name })),
    };
  }

  function visibility() {
    if (!anchor || !anchor.getClientRects().length) { bar.hidden = true; document.body.classList.remove('has-selected-car'); return; }
    // The overlay does not alter the nav height, so crossing this threshold never jumps the page.
    bar.hidden = anchor.getBoundingClientRect().bottom > nav.getBoundingClientRect().bottom;
    document.body.classList.toggle('has-selected-car', !bar.hidden);
  }

  function refresh() {
    pending = false;
    const current = selection();
    if (!current) { anchor = null; bar.hidden = true; document.body.classList.remove('has-selected-car'); return; }
    anchor = current.anchor;
    const next = JSON.stringify([view, current.title, current.photos]);
    if (next !== signature) {
      signature = next;
      const images = document.createElement('span');
      images.className = 'selected-car-images';
      current.photos.slice(0, 3).forEach(photo => {
        const img = document.createElement('img');
        img.src = photo.src; img.alt = photo.name; img.width = 72; img.height = 44;
        images.append(img);
      });
      if (current.photos.length > 3) {
        const count = document.createElement('span');
        count.className = 'selected-car-count'; count.textContent = '+' + (current.photos.length - 3);
        images.append(count);
      }
      const copy = document.createElement('span'); copy.className = 'selected-car-copy';
      const label = document.createElement('small'); label.textContent = names[view] + ' · 選択中';
      const title = document.createElement('strong'); title.textContent = current.title;
      copy.append(label, title);
      const change = document.createElement('span'); change.className = 'selected-car-change'; change.textContent = '変更 ↑';
      bar.replaceChildren(images, copy, change);
      bar.setAttribute('aria-label', current.title + '。車種選択に戻る');
    }
    visibility();
  }
  function schedule() { if (!pending) { pending = true; requestAnimationFrame(refresh); } }
  bar.addEventListener('click', () => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    anchor?.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth', block: 'start' });
    // Return keyboard focus as well as the viewport to the selection controls.
    const target = quickMode ? anchor : document.getElementById((view === 'compare' ? 'mitsui' : view) + 'Class');
    target?.focus({ preventScroll: true });
  });
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  document.addEventListener('click', schedule);
  document.addEventListener('input', schedule);
  document.addEventListener('change', schedule);
  window.addEventListener('pageshow', schedule);
  refresh();
})();
