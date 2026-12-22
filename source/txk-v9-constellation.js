/* Sculptural chapter orbs and evidence-based cross-work paths. */
(() => {
'use strict';
const esc = s => String(s || '').normalize('NFC').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let returnFocus = null;
function close() {
  const modal = document.getElementById('txk-constellation-modal');
  if (modal) modal.hidden = true;
  returnFocus?.focus?.();
}
globalThis.txkV9CloseConstellation = close;
globalThis.txkV9Constellation = (story, index = -1) => {
  const st = story || globalThis.txkGetReaderState?.().story;
  if (!st?.chapters?.length) return;
  const safeIdx = Math.max(0, Math.min(st.chapters.length - 1, Number.isInteger(index) && index >= 0 ? index : 0));
  const chapter = st.chapters[safeIdx];
  const lib = typeof stories !== 'undefined' ? stories : (globalThis.txkGetStories?.() || []);
  const links = globalThis.TXKV9Knowledge?.links?.(st, chapter, lib) || [];
  let complete = {};
  try { complete = JSON.parse(localStorage.getItem('tx8_completed') || '{}'); } catch {}
  let modal = document.getElementById('txk-constellation-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'txk-constellation-modal';
    document.body.append(modal);
  }
  modal.dataset.owner = 'v9';
  returnFocus = document.activeElement;
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Chòm sao ký ức');

  const width = Math.max(840, st.chapters.length * 64 + 100), height = 440;
  const points = st.chapters.map((ch, i) => ({
    ch, i,
    x: 60 + i * (width - 120) / Math.max(1, st.chapters.length - 1),
    y: 190 + Math.sin(i * 0.7) * 75
  }));
  const defs = `<defs>${[
    ['gold', '#fffadc', '#e9b950', '#765018'],
    ['aqua', '#e6ffff', '#5ecadb', '#164761'],
    ['silver', '#ffffff', '#9aadc5', '#34485d'],
    ['violet', '#fff0ff', '#b8a1ee', '#513e82']
  ].map(([id, a, b, c]) => `<radialGradient id="v9-orb-${id}" cx="30%" cy="22%" r="82%"><stop stop-color="${a}"/><stop offset=".32" stop-color="${b}"/><stop offset=".78" stop-color="${c}"/><stop offset="1" stop-color="${b}"/></radialGradient>`).join('')}</defs>`;
  const edges = points.slice(1).map((p, i) => `<path d="M${points[i].x},${points[i].y} Q${(points[i].x + p.x) / 2},${p.y - 60} ${p.x},${p.y}" fill="none" stroke="${complete[p.ch.id] && complete[points[i].ch.id] ? '#62d5d9' : '#62738e'}" stroke-opacity=".65" stroke-width="${complete[p.ch.id] ? 2 : 1}"/>`).join('');
  function orb(x, y, color, active = false) {
    return `<circle cx="${x}" cy="${y}" r="22" fill="transparent"/><ellipse cx="${x}" cy="${y + 15}" rx="20" ry="5" fill="#000" opacity=".2"/><circle class="v9-orb-halo ${active ? 'is-current' : ''}" cx="${x}" cy="${y}" r="29" fill="url(#v9-orb-${color})" opacity=".18"/><circle cx="${x}" cy="${y}" r="17" fill="url(#v9-orb-${color})" stroke="#d9f5ff" stroke-opacity=".6"/><ellipse cx="${x - 5}" cy="${y - 8}" rx="7" ry="3.5" fill="#fff" opacity=".7" transform="rotate(-25 ${x - 5} ${y - 8})"/><path d="M${x - 6} ${y + 9}q9 4 16-5" stroke="#eafaff" fill="none" opacity=".55"/>`;
  }
  const nodes = points.map(p => {
    const rawNum = String(p.ch.sourceNumber ?? p.ch.number ?? '').trim();
    const label = rawNum ? `Ch.${rawNum}` : (p.i === 0 ? 'Mở đầu' : `Ch.${p.i + 1}`);
    const num = rawNum || (p.i === 0 ? 'Mở đầu' : String(p.i + 1));
    return `<g role="button" tabindex="0" data-ch="${p.i}" aria-label="Chương ${esc(num)}: ${esc(p.ch.title)}">${orb(p.x, p.y, p.i === index ? 'gold' : complete[p.ch.id] ? 'aqua' : 'silver', p.i === index)}<text class="txk-star-label" x="${p.x}" y="${p.y + 42}" text-anchor="middle">${esc(label)}</text></g>`;
  }).join('');

  const origin = points[safeIdx];
  const span = Math.max(0, links.length - 1) * 90;
  const startX = Math.max(60, Math.min(width - 60 - span, origin.x - span / 2));
  const cross = links.map((hit, i) => {
    const x = startX + i * 90, y = 370;
    return `<path d="M${origin.x} ${origin.y} Q${(origin.x + x) / 2} 280 ${x} ${y}" stroke="#c3a4ec" stroke-width="1.5" stroke-dasharray="5 6" fill="none"/><g role="button" tabindex="0" data-cross="${i}" aria-label="Liên kết tác phẩm ${i + 1}">${orb(x, y, 'violet')}<text class="txk-star-label" x="${x}" y="${y + 36}" text-anchor="middle">Liên kết ${i + 1}</text></g>`;
  }).join('');

  modal.innerHTML = `<div class="txk-v7-shell txk-v7-shell--sky"><header class="txk-v7-head"><h3>Chòm sao ký ức · ${esc(st.title)}</h3><button type="button" id="v9-stars-close" aria-label="Đóng Chòm sao">Đóng</button></header><div class="txk-v7-body"><p>Vàng kim: đang đọc · Ngọc lam: hoàn thành · Bạc: chưa đọc · Thạch anh tím: liên kết từ khóa</p><div id="txk-constellation-stage"><svg class="txk-constellation-svg" style="min-width:${width}px" viewBox="0 0 ${width} ${height}" aria-label="Bản đồ chương">${defs}${edges}${cross}${nodes}</svg></div><div id="v9-star-detail" aria-live="polite">Chọn một hành tinh chương để xem thông tin.</div></div></div>`;
  modal.querySelector('#v9-stars-close').onclick = close;
  modal.onclick = e => { if (e.target === modal) close(); };

  const stage = modal.querySelector('#txk-constellation-stage'), detail = modal.querySelector('#v9-star-detail');
  stage.onclick = e => {
    const item = e.target.closest('[data-ch],[data-cross]');
    if (!item) return;
    const crossIndex = item.dataset.cross;
    const hit = crossIndex === undefined
      ? { work: st, chapter: st.chapters[Number(item.dataset.ch)], index: Number(item.dataset.ch) }
      : links[Number(crossIndex)];
    if (!hit?.chapter) return;
    const excerpt = globalThis.TXKV9Knowledge?.passages?.([hit.chapter], (hit.common || []).slice(0, 6).join(' '))?.[0]?.text?.slice(0, 350) || '';
    const isCross = crossIndex !== undefined;
    detail.innerHTML = isCross
      ? `<strong>${esc(hit.work.title)} · Liên kết đa tác phẩm</strong><details><summary>Có thể chứa tình tiết mới — Chạm để xem tên chương &amp; trích đoạn</summary><p><strong>Chương ${esc(hit.chapter.sourceNumber ?? hit.chapter.number ?? (hit.index + 1))} · ${esc(hit.chapter.title)}</strong></p><p>Dấu hiệu chung: ${esc([...(hit.sharedNames || []), ...(hit.common || [])].slice(0, 8).join(', '))}</p><blockquote>${esc(excerpt)}</blockquote></details><button type="button">Mở chương</button>`
      : `<strong>${esc(hit.work.title)} · Chương ${esc(hit.chapter.sourceNumber ?? hit.chapter.number ?? (hit.index + 1))} · ${esc(hit.chapter.title)}</strong><button type="button">Mở chương</button>`;
    detail.querySelector('button').onclick = () => {
      close();
      if (isCross) globalThis.txkPushCrossWorkOrigin?.(st.id, safeIdx);
      if (typeof toggleReaderTOC === 'function') toggleReaderTOC(false);
      if (typeof closeModal === 'function' && document.getElementById('story-detail-modal')?.classList.contains('open')) {
        closeModal('story-detail-modal');
      }
      if (typeof openReader === 'function') openReader(hit.work.id, hit.index);
    };
  };
  stage.onkeydown = e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-ch],[data-cross]')) {
      e.preventDefault();
      e.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
  };
  modal.onkeydown = e => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    if (e.key === 'Tab') {
      const controls = [...modal.querySelectorAll('button,[tabindex="0"],summary')].filter(el => el.getClientRects().length);
      if (!controls.length) return;
      const first = controls[0], last = controls.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };
  modal.hidden = false;
  modal.querySelector('#v9-stars-close').focus();
  stage.scrollLeft = Math.max(0, origin.x - stage.clientWidth / 2);
};
})();
