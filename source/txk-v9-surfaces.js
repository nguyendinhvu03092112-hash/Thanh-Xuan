(() => {
'use strict';
const $ = id => document.getElementById(id);
function icons(root) {
  if (!root?.querySelectorAll) return;
  const targets = root.matches?.('svg.icon:not([data-v9-sculpted])') ? [root] : [...root.querySelectorAll('svg.icon:not([data-v9-sculpted])')];
  for (const svg of targets) {
    svg.dataset.v9Sculpted = 'true';
    const use = svg.querySelector('use'), ref = use?.getAttribute('href');
    if (ref?.startsWith('#')) {
      const symbol = $(ref.slice(1));
      if (symbol) {
        svg.setAttribute('viewBox', symbol.getAttribute('viewBox') || '0 0 24 24');
        const frag = document.createDocumentFragment();
        for (const child of symbol.children) frag.append(child.cloneNode(true));
        use.replaceWith(frag);
      }
    }
    const shapes = [...svg.querySelectorAll('path,line,polyline,polygon,circle,rect,ellipse')];
    if (!shapes.length) continue;
    const ns = 'http://www.w3.org/2000/svg', depth = document.createElementNS(ns, 'g');
    depth.setAttribute('transform', 'translate(.5 .8)');
    depth.setAttribute('opacity', '.32');
    depth.setAttribute('aria-hidden', 'true');
    for (const shape of shapes) {
      const back = shape.cloneNode(true);
      back.removeAttribute('id');
      back.style.stroke = '#12374d';
      back.style.strokeWidth = '2.4';
      back.style.fill = 'none';
      depth.append(back);
      shape.style.stroke = 'url(#v9-icon-metal)';
      if (shape.getAttribute('fill') && shape.getAttribute('fill') !== 'none') shape.style.fill = 'url(#v9-icon-metal)';
    }
    svg.prepend(depth);
  }
}
function setup() {
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  defs.setAttribute('aria-hidden', 'true');
  defs.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  defs.innerHTML = '<defs><linearGradient id="v9-icon-metal" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#1d5472"/><stop offset=".45" stop-color="#0f354d"/><stop offset=".75" stop-color="#9e7428"/><stop offset="1" stop-color="#1b526c"/></linearGradient></defs>';
  document.body.prepend(defs);
  icons(document);

  let iconQueued = false;
  const iconQueue = new Set();
  new MutationObserver(records => {
    for (const r of records) {
      for (const node of r.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.matches('svg.icon:not([data-v9-sculpted])')) iconQueue.add(node);
        else if (!node.closest('svg')) iconQueue.add(node);
      }
    }
    if (!iconQueued && iconQueue.size) {
      iconQueued = true;
      requestAnimationFrame(() => {
        iconQueued = false;
        for (const root of iconQueue) icons(root);
        iconQueue.clear();
      });
    }
  }).observe(document.body, { childList: true, subtree: true });

  const front = document.querySelector('.reader-frontispiece');
  if (front && !front.querySelector('.v9-front-actions')) {
    const actions = document.createElement('div');
    actions.className = 'v9-front-actions';
    actions.innerHTML = '<button type="button" id="v9-front-music"><img class="txk-3d-icon" src="assets/art/v10-music-note.webp" alt="" width="20" height="20" aria-hidden="true"><span>Nhạc nền</span></button><button type="button" id="v9-front-mood"><img class="txk-3d-icon" src="assets/art/v10-afterglow-quill.webp" alt="" width="20" height="20" aria-hidden="true"><span>Dư âm chương</span></button><button type="button" id="v9-front-stars"><img class="txk-3d-icon" src="assets/art/v10-constellation.webp" alt="" width="20" height="20" aria-hidden="true"><span>Chòm sao ký ức</span></button>';
    front.append(actions);
    $('v9-front-music').onclick = () => {
      const hasAudio = typeof currentMiniPlayerAudio === 'function' && currentMiniPlayerAudio();
      const hasAmb = typeof ambienceEnabled !== 'undefined' && ambienceEnabled;
      if (hasAudio || hasAmb) globalThis.txkMiniPlayerToggle?.();
      else if (globalThis.txkGetReaderState?.().track) globalThis.toggleChapterSoundtrack?.();
      else globalThis.showToast?.('Chương này chưa gắn nhạc nền.');
    };
    $('v9-front-mood').onclick = () => $('txk-afterglow-card')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth', block: 'center' });
    $('v9-front-stars').onclick = () => {
      const s = globalThis.txkGetReaderState?.();
      globalThis.txkV9Constellation?.(s?.story, s?.index);
    };
  }

  const native = $('txk-mp-toggle');
  if (native) {
    new MutationObserver(() => {
      const button = $('v9-dock-play');
      if (button) {
        button.textContent = native.getAttribute('aria-label') || 'Phát / Dừng';
        button.setAttribute('aria-pressed', native.getAttribute('aria-pressed') || 'false');
      }
    }).observe(native, { attributes: true, attributeFilter: ['aria-label', 'aria-pressed'] });
  }

  const title = $('reader-main-title');
  let pending;
  function related() {
    clearTimeout(pending);
    pending = setTimeout(() => {
      const st = globalThis.txkGetReaderState?.(), after = $('txk-afterglow-card');
      if (!st?.chapter || !after) return;
      let box = $('v9-related-inline');
      if (!box) {
        box = document.createElement('section');
        box.id = 'v9-related-inline';
        box.className = 'v9-result';
        after.after(box);
      }
      box.replaceChildren();
      const h = document.createElement('h3');
      h.textContent = 'Liên kết Vũ trụ';
      box.append(h);
      const lib = typeof stories !== 'undefined' ? stories : (globalThis.txkGetStories?.() || []);
      const links = globalThis.TXKV9Knowledge?.links?.(st.story, st.chapter, lib) || [];
      const note = document.createElement('p');
      note.textContent = links.length
        ? `${links.length} chương ở tác phẩm khác có dấu hiệu từ khóa chung. Mở Trợ lý để xem dẫn chứng và kiểm soát tiết lộ.`
        : 'Chưa đủ dấu hiệu chung để gợi ý liên kết.';
      box.append(note);
      if (links.length) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Xem các chương liên quan';
        button.onclick = () => {
          if (!$('txk-companion-drawer') || $('txk-companion-drawer').hidden) globalThis.txkToggleCompanion?.();
          document.querySelector('[data-v9="links"]')?.click();
        };
        box.append(button);
      }
    }, 180);
  }
  if (title) new MutationObserver(related).observe(title, { childList: true, subtree: true, characterData: true });
  document.addEventListener('visibilitychange', () => document.documentElement.classList.toggle('v9-document-hidden', document.hidden));
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup, { once: true });
else setup();
})();
