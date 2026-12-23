/* V9.1: evidence-based local retrieval. No API keys, invented lore or automatic uploads. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').normalize('NFC').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fold = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();
const words = s => [...new Set(fold(s).match(/[a-z0-9]{3,}/g) || [])].filter(w => !['nhung', 'chung', 'trong', 'nhan', 'chuong', 'nay', 'cua', 'mot', 'cac', 'voi', 'cho', 'nguoi', 'khong'].includes(w));
function retrieve(chapters, query) { return globalThis.TXKV9Knowledge?.passages?.(chapters, query) || []; }
globalThis.TXKV9Retrieval = { retrieve, words };

const returnStack = [];
let selected = '', turn = 0;
globalThis.txkPushCrossWorkOrigin = (id, index) => {
  if (!id || !Number.isInteger(index) || index < 0) return;
  returnStack.push({ id, index });
  if (returnStack.length > 10) returnStack.shift();
};

const oldToggle = globalThis.txkToggleCompanion;
function state() { return globalThis.txkGetReaderState?.(); }
function card(hit) {
  return `<article class="v9-result"><small>Chương ${esc(hit.chapter.sourceNumber ?? hit.chapter.number ?? (hit.index + 1))} · ${esc(hit.chapter.title)}</small><p>${esc(hit.text.slice(0, 700))}${hit.text.length > 700 ? '…' : ''}</p></article>`;
}
function render() {
  const st = state(), body = $('txk-companion-body');
  if (!st?.chapter || !body) return;
  const safe = globalThis.TXKV9Knowledge?.allowed?.(st.story, Number.isInteger(st.index) ? st.index : -1) || [];
  body.innerHTML = `<p>Trợ lý văn học · Dẫn chứng từ đầu tác phẩm đến chương đang mở. Chế độ ngoại tuyến trích xuất văn bản; AI kết nối chỉ bật khi được cấu hình.</p>${selected ? `<blockquote>${esc(selected)}</blockquote>` : ''}<div class="v9-quick"><button type="button" data-v9="context">Tìm ngữ cảnh từ / nhân vật</button><button type="button" data-v9="summary">Tóm tắt bằng trích đoạn</button><button type="button" data-v9="define">Giải nghĩa từ / thuật ngữ</button><button type="button" data-v9="person">Nhân vật này là ai?</button><button type="button" data-v9="meaning">Ẩn ý &amp; phục bút</button><button type="button" data-v9="links">Liên kết Vũ trụ</button></div><form id="v9-ask"><label for="v9-query">Từ, tên nhân vật hoặc sự kiện</label><input id="v9-query" maxlength="300" value="${esc(selected.slice(0, 300))}" required><button type="submit">Tra cứu</button></form><div id="v9-answer" aria-live="polite"></div>${returnStack.length ? '<button type="button" id="v9-return">Quay lại chương đối chiếu</button>' : ''}`;
  const answer = $('v9-answer');
  const search = () => {
    const hits = retrieve(safe, $('v9-query').value);
    answer.innerHTML = hits.length
      ? '<p>Các đoạn có từ khóa trùng khớp; đọc ngữ cảnh trước khi suy luận quan hệ hoặc ẩn ý.</p>' + hits.map(card).join('')
      : '<p>Chưa tìm thấy từ khóa trong các chương được phép tra cứu. Thử tên riêng hoặc cụm từ ngắn hơn.</p>';
  };
  $('v9-ask').onsubmit = async e => {
    e.preventDefault();
    const query = $('v9-query').value;
    search();
    await globalThis.txkAskConfiguredAI?.({ query, selected, story: st.story, chapter: st.chapter, index: st.index }, answer);
  };
  body.querySelector('[data-v9="define"]').onclick = () => {
    search();
    const d = globalThis.TXKV9Knowledge?.definition?.($('v9-query').value);
    answer.insertAdjacentHTML('afterbegin', d ? `<p><strong>${esc(d.term)}</strong>: ${esc(d.text)} <small>(Nghĩa phổ thông; không phải lore được tác giả xác nhận.)</small></p>` : '<p>Chưa có mục từ được xác minh. Các đoạn dưới đây cung cấp ngữ cảnh sử dụng.</p>');
  };
  body.querySelector('[data-v9="person"]').onclick = () => {
    search();
    answer.insertAdjacentHTML('afterbegin', '<p>Đối chiếu các lần xuất hiện dưới đây. Không sử dụng hồ sơ nhân vật có thể tiết lộ chương sau.</p>');
  };
  body.querySelector('[data-v9="meaning"]').onclick = () => {
    search();
    answer.insertAdjacentHTML('afterbegin', '<p>Đây là các đoạn để đối chiếu cách lặp từ và hình ảnh. Chế độ ngoại tuyến không khẳng định dụng ý hay dự đoán diễn biến.</p>');
  };
  body.querySelector('[data-v9="context"]').onclick = () => { $('v9-query').focus(); if ($('v9-query').value) search(); };
  body.querySelector('[data-v9="summary"]').onclick = () => {
    const rows = globalThis.TXKV9Knowledge?.summary?.(safe) || [];
    answer.innerHTML = '<p>Các câu/đoạn tiêu biểu được chọn tự động theo từ khóa và dấu mốc, giữ nguyên lời văn. Chỉ hiển thị tối đa 12 chương gần nhất.</p>' + rows.map(card).join('');
  };
  body.querySelector('[data-v9="links"]').onclick = () => renderLinks(st, answer);
  if ($('v9-return')) {
    $('v9-return').onclick = () => {
      const dest = returnStack.pop();
      if (dest && typeof openReader === 'function') openReader(dest.id, dest.index);
      const dr = $('txk-companion-drawer');
      if (dr) dr.hidden = true;
    };
  }
}
async function renderLinks(st, out) {
  const generation = ++turn;
  out.textContent = 'Đang đối chiếu từ khóa giữa các tác phẩm…';
  await new Promise(resolve => setTimeout(resolve, 0));
  const lib = typeof stories !== 'undefined' ? stories : (globalThis.txkGetStories?.() || []);
  const matches = globalThis.TXKV9Knowledge?.links?.(st.story, st.chapter, lib) || [];
  if (generation !== turn || state()?.chapter?.id !== st.chapter.id) return;
  out.innerHTML = '<p>Gợi ý theo từ khóa chung, chưa khẳng định liên hệ cốt truyện. Tên chương &amp; trích đoạn được che cho đến khi em chọn xem.</p>';
  if (!matches.length) { out.insertAdjacentHTML('beforeend', '<p>Chưa đủ bằng chứng để gợi ý chương liên quan.</p>'); return; }
  for (const hit of matches.slice(0, 4)) {
    const el = document.createElement('article');
    el.className = 'v9-result';
    const num = hit.chapter.sourceNumber ?? hit.chapter.number ?? (hit.index + 1);
    el.innerHTML = `<strong>${esc(hit.work.title)} · Chương ${esc(num)}</strong><details><summary>Có thể chứa tình tiết mới — Chạm để xem tên chương &amp; trích đoạn</summary><p>Dấu hiệu chung: ${esc([...hit.sharedNames, ...hit.common].slice(0, 8).join(', '))}</p>${card(retrieve([hit.chapter], hit.common.slice(0, 8).join(' '))[0] || { chapter: hit.chapter, text: '', index: hit.index })}<button type="button">Mở đọc đối chiếu</button></details>`;
    el.querySelector('button').onclick = () => {
      globalThis.txkPushCrossWorkOrigin(st.story.id, st.index);
      if (typeof openReader === 'function') openReader(hit.work.id, hit.index);
      const dr = $('txk-companion-drawer');
      if (dr) dr.hidden = true;
    };
    out.append(el);
  }
}
globalThis.txkToggleCompanion = () => {
  oldToggle?.();
  if (!$('txk-companion-drawer')?.hidden) render();
};
let iconSerial = 0;
function sculptIcon(kind = 'star') {
  const map = {
    star: 'assets/art/v10-ai-spark.webp',
    letter: 'assets/art/v10-letter.webp',
    quote: 'assets/art/v10-afterglow-quill.webp',
    ai: 'assets/art/v10-ai-spark.webp',
    streak: 'assets/art/v10-streak.webp',
    music: 'assets/art/v10-music-note.webp'
  };
  const src = map[kind] || map.star;
  return `<img class="v9-sculpture txk-3d-icon" src="${src}" alt="" width="24" height="24" loading="lazy" decoding="async" aria-hidden="true">`;
}
function enhanceSymbols(root) {
  if (!root?.querySelectorAll) return;
  const sel = '[data-ag],.txk-afterglow-eyebrow,.txk-letter-trigger,.txk-v7-head h3,#txk-streak-letter-btn';
  const items = root.matches?.(sel) ? [root, ...root.querySelectorAll(sel)] : [...root.querySelectorAll(sel)];
  for (const el of items) {
    if (el.querySelector('.v9-sculpture')) continue;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (/[✉✦]/u.test(node.data)) {
        const isLetter = node.data.includes('✉') || el.id === 'txk-streak-letter-btn' || el.dataset?.ag === 'letter';
        const isQuote = el.classList?.contains('txk-afterglow-eyebrow') || el.dataset?.ag === 'quote';
        node.data = node.data.replace(/[✉✦]/gu, '').trimStart();
        el.insertAdjacentHTML('afterbegin', sculptIcon(isLetter ? 'letter' : isQuote ? 'quote' : 'star'));
        break;
      }
    }
  }
}
function boot() {
  enhanceSymbols(document);
  let pendingNodes = new Set();
  let enhanceRaf = 0;
  const observer = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType === 1 && !node.closest?.('svg') && !node.classList?.contains('v9-sculpture')) {
          pendingNodes.add(node);
        }
      }
    }
    if (pendingNodes.size && !enhanceRaf) {
      enhanceRaf = requestAnimationFrame(() => {
        enhanceRaf = 0;
        const batch = Array.from(pendingNodes);
        pendingNodes.clear();
        for (const n of batch) enhanceSymbols(n);
      });
    }
  });
  /* V12.0 60FPS: Disabled document.body subtree MutationObserver; run once on boot */

  const pop = $('selection-popover');
  if (pop && !pop.querySelector('[data-v9-ask-btn]')) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.v9AskBtn = '1';
    b.innerHTML = `<img class="txk-3d-icon" src="assets/art/v10-ai-spark.webp" alt="" width="18" height="18" aria-hidden="true"> <span>Hỏi trợ lý AI</span>`;
    let captured = '';
    b.addEventListener('pointerdown', e => {
      captured = String(getSelection() || '').trim().slice(0, 1600);
      e.preventDefault();
    });
    b.addEventListener('click', () => {
      selected = (captured || String(getSelection() || '').trim()).slice(0, 1600);
      captured = '';
      const drawer = $('txk-companion-drawer');
      if (!drawer || drawer.hidden) globalThis.txkToggleCompanion?.();
      else render();
    });
    pop.append(b);
  }

  const title = $('reader-main-title');
  if (title) {
    new MutationObserver(() => {
      selected = '';
      turn++;
      if ($('txk-companion-drawer') && !$('txk-companion-drawer').hidden) render();
    }).observe(title, { childList: true, subtree: true, characterData: true });
  }

  const reader = $('reader-modal');
  if (reader) {
    const sync = () => {
      document.documentElement.classList.toggle('v9-reader-open', reader.classList.contains('open'));
      document.documentElement.classList.toggle('v9-reader-night', reader.matches('.reader-theme-midnight,.reader-theme-night'));
      if (!reader.classList.contains('open')) { selected = ''; turn++; }
      else if (!$('txk-companion-drawer')?.hidden) render();
    };
    new MutationObserver(sync).observe(reader, { attributes: true, attributeFilter: ['class'] });
    sync();
  }

  const pill = $('txk-live-action-pill');
  if (pill && !$('v9-dock-play')) {
    const b = document.createElement('button');
    b.id = 'v9-dock-play';
    b.type = 'button';
    b.innerHTML = `<img class="txk-3d-icon" src="assets/art/v10-music-note.webp" alt="" width="18" height="18" aria-hidden="true"> <span>Nhạc nền</span>`;
    b.onclick = () => {
      const hasAudio = typeof currentMiniPlayerAudio === 'function' && currentMiniPlayerAudio();
      const hasAmb = typeof ambienceEnabled !== 'undefined' && ambienceEnabled;
      if (hasAudio || hasAmb) globalThis.txkMiniPlayerToggle?.();
      else if (state()?.track) globalThis.toggleChapterSoundtrack?.();
      else globalThis.showToast?.('Chương này chưa gắn nhạc nền.');
    };
    pill.querySelector('.txk-lap-actions')?.prepend(b);
  }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
else boot();
})();
