/* ============================================================================
   THANH XUÂN KÝ — V7 BEYOND A WEBSITE SUITE (PURE CLIENT, ZERO LAG, NO PWA)
   1. Living Book Covers (Desktop 3D tilt + pearl-gold light sweep)
   2. Emotional Color Transition inside #reader-modal
   3. Chapter Afterglow Card (Dư âm chương truyện)
   4. Letters Across Time (Thư xuyên thời gian — localStorage vault)
   5. Memory Constellation (Chòm sao ký ức — interactive SVG star-map)
   ============================================================================ */
(function initTXKV7Suite() {
  'use strict';

  const LETTERS_KEY = 'txk_v7_time_letters_v1';
  const MOODS = ['combat', 'emotion', 'mystery', 'lyrical'];
  const afterglowCache = new Map();
  let v7Booted = false;

  function escapeHtml(s) {
    return String(s || '').normalize('NFC').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // ==========================================================================
  // 1. LIVING BOOK COVERS (Pure GPU transform, desktop fine pointer only)
  // ==========================================================================
  function initLivingBookCovers() {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const MAX_TILT = 5.2;
    let rafId = 0, active = null, rx = 0, ry = 0;

    const isDisabled = () => {
      const de = document.documentElement;
      return de.classList.contains('txk-is-scrolling') || de.getAttribute('data-txk-perf') === 'eco';
    };

    function ensureSheen(cover) {
      if (!cover.matches('.text-cover, .unavailable-cover')) return;
      if (cover.querySelector(':scope > .txk-cover-sheen')) return;
      const s = document.createElement('span');
      s.className = 'txk-cover-sheen';
      s.setAttribute('aria-hidden', 'true');
      cover.appendChild(s);
    }

    function flush() {
      rafId = 0;
      if (!active || isDisabled()) return;
      active.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translate3d(0,-2px,0)`;
    }

    document.addEventListener('pointerover', e => {
      const cover = e.target.closest?.('.book-cover');
      if (!cover || cover.closest('.book-3d-front') || isDisabled()) return;
      ensureSheen(cover);
      active = cover;
    }, { passive: true });

    /* V10.1 zero-lag tilt */ if (false) document.addEventListener('pointermove', e => {
      if (!active || isDisabled()) return;
      const r = active.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
      const ny = ((e.clientY - r.top) / Math.max(1, r.height)) * 2 - 1;
      ry = Math.max(-MAX_TILT, Math.min(MAX_TILT, nx * MAX_TILT));
      rx = Math.max(-MAX_TILT, Math.min(MAX_TILT, -ny * MAX_TILT));
      if (!rafId) rafId = requestAnimationFrame(flush);
    }, { passive: true });

    document.addEventListener('pointerout', e => {
      if (!active || active.contains(e.relatedTarget)) return;
      active.style.transform = '';
      active = null;
    }, { passive: true });
  }

  // ==========================================================================
  // 2. MOOD ANALYZER + EMOTIONAL COLOR TRANSITION + CHAPTER AFTERGLOW
  // ==========================================================================
  const MOOD_PATTERNS = [
    { mood: 'combat', label: 'Cao trào · Chiến đấu', re: /\b(chiến đấu|phó bản|cơ giáp|xung kích|nổ tung|lưỡi kiếm|tấn công|quái vật|báo động|tử chiến|chấn động|dị giới|năng lượng|đột kích|tứ trụ)\b/giu },
    { mood: 'emotion', label: 'Hoài niệm · Lắng đọng', re: /\b(nước mắt|thanh xuân|ký ức|hoài niệm|im lặng|tiếng sóng|mưa rơi|lặng lẽ|chạm khẽ|nhớ lại|mỉm cười|chia tay|mùa hạ|nỗi buồn|thổn thức)\b/giu },
    { mood: 'mystery', label: 'Bí ẩn · Chuyển cảnh', re: /\b(bí ẩn|bóng tối|tín hiệu|nhiễu sóng|cánh cổng|thứ nguyên|dị tượng|lạnh gáy|vô định|khoảng không|kỳ lạ|thì thầm|màn sương|vết nứt)\b/giu }
  ];

  function analyzeChapterAfterglow(chapter) {
    if (!chapter) return null;
    const key = `${chapter.id}:${(chapter.content || '').length}`;
    if (afterglowCache.has(key)) return afterglowCache.get(key);

    const text = String(chapter.content || '');
    let bestMood = { mood: 'lyrical', label: 'Thanh bình · Dư âm', score: 0 };
    for (const p of MOOD_PATTERNS) {
      const hits = (text.match(p.re) || []).length;
      if (hits > bestMood.score) bestMood = { mood: p.mood, label: p.label, score: hits };
    }

    const paras = text.split(/\n\s*\n/).map(s => s.trim()).filter(s => s.length >= 42 && !/^PS:/i.test(s) && !/^[-–—―]/.test(s));
    const tailStart = Math.floor(paras.length * 0.35);
    const candidates = paras.slice(tailStart).concat(paras.slice(0, tailStart));
    const quote = candidates.find(s => s.length >= 52 && s.length <= 200) || candidates[0] || (chapter.title || '');
    const clipped = quote.length > 200 ? quote.slice(0, 198).trim() + '…' : quote;

    const result = { mood: bestMood.mood, label: bestMood.label, quote: clipped };
    afterglowCache.set(key, result);
    return result;
  }

  function setReaderMood(mood) {
    const modal = document.getElementById('reader-modal');
    if (!modal) return;
    const nextClass = MOODS.includes(mood) ? `txk-mood-${mood}` : '';
    for (const m of MOODS) {
      const cls = `txk-mood-${m}`;
      if (cls !== nextClass && modal.classList.contains(cls)) modal.classList.remove(cls);
    }
    if (nextClass && !modal.classList.contains(nextClass)) modal.classList.add(nextClass);
  }
  globalThis.txkSetReaderMood = setReaderMood;

  function renderChapterAfterglow() {
    const modal = document.getElementById('reader-modal');
    if (!modal || !modal.classList.contains('open')) return;
    if (document.getElementById('txk-inline-prose-field')) return;
    const state = globalThis.txkGetReaderState?.();
    if (!state?.chapter || !state?.story) return;

    const info = analyzeChapterAfterglow(state.chapter);
    if (!info) return;
    setReaderMood(info.mood);

    const nav = modal.querySelector('nav.chapter-navigation');
    if (!nav || !nav.parentElement) return;
    let card = document.getElementById('txk-afterglow-card');
    if (!card) {
      card = document.createElement('section');
      card.id = 'txk-afterglow-card';
      card.setAttribute('aria-label', 'Dư âm chương truyện');
      nav.parentElement.insertBefore(card, nav);
    }

    const hasNext = state.index < (state.story.chapters?.length || 0) - 1;
    const renderKey = `${state.chapter.id}:${info.mood}:${hasNext}`;
    if (card.dataset.renderedKey === renderKey) return;
    card.dataset.renderedKey = renderKey;
    card.innerHTML = `
      <div class="txk-afterglow-top">
        <span class="txk-afterglow-eyebrow">✦ Dư âm chương truyện</span>
        <span class="txk-afterglow-mood">${escapeHtml(info.label)}</span>
      </div>
      <blockquote class="txk-afterglow-quote">“${escapeHtml(info.quote)}”</blockquote>
      <div class="txk-afterglow-actions">
        <button type="button" class="txk-afterglow-btn" data-ag="letter">✉ Viết thư xuyên thời gian</button>
        <button type="button" class="txk-afterglow-btn" data-ag="quote">✦ Tạo thẻ ký ức</button>
        <button type="button" class="txk-afterglow-btn txk-afterglow-btn--primary" data-ag="next" ${hasNext ? '' : 'disabled'}>${hasNext ? 'Chương tiếp theo →' : 'Đã đến chương cuối'}</button>
      </div>
    `;

    card.onclick = e => {
      const btn = e.target.closest('button[data-ag]');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.ag;
      if (act === 'letter') {
        openTimeLetterModal({
          tab: 'compose',
          storyId: state.story.id,
          chapterId: state.chapter.id,
          chapterTitle: state.chapter.title,
          quote: info.quote
        });
      } else if (act === 'quote') {
        globalThis.txkOpenQuoteCardText?.(info.quote);
      } else if (act === 'next') {
        globalThis.txkNavigateReaderChapter?.(1);
      }
    };
  }

  // ==========================================================================
  // 3. LETTERS ACROSS TIME (Thư xuyên thời gian)
  // ==========================================================================
  function readLetters() {
    try {
      const arr = JSON.parse(localStorage.getItem(LETTERS_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }

  function writeLetters(arr) {
    try {
      localStorage.setItem(LETTERS_KEY, JSON.stringify(arr.slice(0, 100)));
    } catch {}
  }

  let letterTab = 'compose';
  let letterPresetDays = 7;
  let letterContext = {};

  function openTimeLetterModal(ctx = {}) {
    letterContext = ctx || {};
    letterTab = ctx.tab === 'vault' ? 'vault' : 'compose';
    let modal = document.getElementById('txk-time-letter-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'txk-time-letter-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', 'Thư xuyên thời gian');
      modal.innerHTML = `
        <div class="txk-v7-shell">
          <div class="txk-v7-head">
            <h3>✉ Thư xuyên thời gian</h3>
            <button type="button" class="icon-button" id="txk-letter-close" aria-label="Đóng">✕</button>
          </div>
          <div class="txk-v7-tabs">
            <button type="button" data-ltab="compose" aria-pressed="true">Viết thư mới</button>
            <button type="button" data-ltab="vault" aria-pressed="false">Hộp thư thời gian</button>
          </div>
          <div class="txk-v7-body" id="txk-letter-body"></div>
        </div>
      `;
      document.body.appendChild(modal);
      modal.querySelector('#txk-letter-close').addEventListener('click', () => { modal.hidden = true; });
      modal.addEventListener('click', e => { if (e.target === modal) modal.hidden = true; });
      modal.querySelectorAll('button[data-ltab]').forEach(b => {
        b.addEventListener('click', () => {
          letterTab = b.dataset.ltab;
          renderTimeLetterBody();
        });
      });
    }
    modal.hidden = false;
    renderTimeLetterBody();
  }
  globalThis.txkOpenTimeLetterModal = openTimeLetterModal;

  function renderTimeLetterBody() {
    const modal = document.getElementById('txk-time-letter-modal');
    const body = document.getElementById('txk-letter-body');
    if (!modal || !body) return;
    const letters = readLetters();
    const now = Date.now();
    const unlockedCount = letters.filter(l => l.unlockAt <= now && !l.openedAt).length;

    modal.querySelectorAll('button[data-ltab]').forEach(b => {
      b.setAttribute('aria-pressed', String(b.dataset.ltab === letterTab));
      if (b.dataset.ltab === 'vault') {
        b.textContent = unlockedCount > 0 ? `Hộp thư (${letters.length} · ${unlockedCount} mới mở)` : `Hộp thư (${letters.length})`;
      }
    });

    if (letterTab === 'compose') {
      const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
      body.innerHTML = `
        <form id="txk-letter-form" style="display:grid;gap:12px">
          <div>
            <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:4px">Gửi tới</label>
            <input id="txk-letter-to" type="text" value="Bản thân trong tương lai" placeholder="VD: Chính mình, Vũ, Tiến, Ngọc…" style="width:100%;padding:9px 12px;border-radius:12px;border:1px solid rgba(20,54,82,0.2)">
          </div>
          ${letterContext.quote ? `<p style="margin:0;padding:8px 12px;border-radius:10px;background:rgba(22,92,114,0.08);font-size:0.82rem;font-style:italic">“${escapeHtml(letterContext.quote.slice(0, 160))}”</p>` : ''}
          <div>
            <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:6px">Ngày mở niêm phong</label>
            <div class="txk-letter-presets">
              <button type="button" data-days="7" aria-pressed="${letterPresetDays === 7}">+7 ngày</button>
              <button type="button" data-days="30" aria-pressed="${letterPresetDays === 30}">+30 ngày</button>
              <button type="button" data-days="365" aria-pressed="${letterPresetDays === 365}">+1 năm</button>
              <input id="txk-letter-date" type="date" min="${tomorrow}" style="padding:5px 10px;border-radius:999px;border:1px solid rgba(20,54,82,0.2);font-size:0.78rem">
            </div>
          </div>
          <div>
            <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:4px">Lời nhắn gửi lại thời gian</label>
            <textarea id="txk-letter-text" rows="5" required maxlength="4000" placeholder="Viết cảm xúc của bạn ngay lúc đọc xong chương này…" style="width:100%;padding:10px 12px;border-radius:12px;border:1px solid rgba(20,54,82,0.2);resize:vertical"></textarea>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px">
            <button type="submit" class="txk-afterglow-btn txk-afterglow-btn--primary">✦ Niêm phong lá thư</button>
          </div>
        </form>
      `;

      body.querySelectorAll('.txk-letter-presets button[data-days]').forEach(b => {
        b.addEventListener('click', () => {
          letterPresetDays = Number(b.dataset.days);
          body.querySelector('#txk-letter-date').value = '';
          body.querySelectorAll('.txk-letter-presets button[data-days]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        });
      });

      body.querySelector('#txk-letter-form').addEventListener('submit', e => {
        e.preventDefault();
        const text = (body.querySelector('#txk-letter-text')?.value || '').trim();
        if (!text) return;
        const to = (body.querySelector('#txk-letter-to')?.value || '').trim() || 'Bản thân trong tương lai';
        const customDate = body.querySelector('#txk-letter-date')?.value;
        const unlockAt = customDate ? new Date(`${customDate}T00:00:00`).getTime() : (Date.now() + letterPresetDays * 86400000);
        const list = readLetters();
        list.unshift({
          id: `ltr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          recipientName: to,
          chapterTitle: letterContext.chapterTitle || '',
          quoteSnapshot: (letterContext.quote || '').slice(0, 200),
          body: text,
          createdAt: Date.now(),
          unlockAt,
          openedAt: null
        });
        writeLetters(list);
        if (typeof showToast === 'function') showToast('Đã niêm phong lá thư vào Hộp thư thời gian!', 'success');
        letterTab = 'vault';
        renderTimeLetterBody();
      });
      return;
    }

    if (!letters.length) {
      body.innerHTML = `<p style="margin:12px 0;opacity:0.74;text-align:center">Chưa có lá thư nào. Hãy viết lá thư đầu tiên gửi cho tương lai nhé.</p>`;
      return;
    }

    body.innerHTML = letters.map(l => {
      const unlocked = Date.now() >= l.unlockAt;
      const daysLeft = Math.max(1, Math.ceil((l.unlockAt - Date.now()) / 86400000));
      const dateStr = new Date(l.unlockAt).toLocaleDateString('vi-VN');
      return `
        <article class="txk-letter-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
            <strong>Gửi: ${escapeHtml(l.recipientName)}</strong>
            <span style="font-size:0.74rem;font-weight:700;padding:3px 9px;border-radius:999px;background:${unlocked ? 'rgba(27,138,107,0.14);color:#11624b' : 'rgba(226,179,86,0.18);color:#7e5a1b'}">
              ${unlocked ? '✦ Đã mở khóa' : `🔒 Mở sau ${daysLeft} ngày (${dateStr})`}
            </span>
          </div>
          ${l.chapterTitle ? `<p style="margin:0 0 6px;font-size:0.76rem;opacity:0.72">Viết khi đọc: ${escapeHtml(l.chapterTitle)}</p>` : ''}
          ${unlocked
            ? `<p style="margin:6px 0 8px;line-height:1.6;white-space:pre-wrap">${escapeHtml(l.body)}</p>`
            : `<p style="margin:6px 0 8px;font-style:italic;opacity:0.65">Lá thư đang được thời gian cất giữ cho đến ngày ${dateStr}…</p>`}
          <div style="display:flex;justify-content:flex-end">
            <button type="button" class="txk-afterglow-btn" data-del-letter="${l.id}" style="min-height:32px;padding:4px 10px;font-size:0.74rem">Xóa</button>
          </div>
        </article>
      `;
    }).join('');

    // Mark unlocked letters as opened
    let changed = false;
    for (const l of letters) {
      if (Date.now() >= l.unlockAt && !l.openedAt) { l.openedAt = Date.now(); changed = true; }
    }
    if (changed) writeLetters(letters);

    body.querySelectorAll('button[data-del-letter]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!window.confirm('Xóa lá thư thời gian này?')) return;
        writeLetters(readLetters().filter(x => x.id !== btn.dataset.delLetter));
        renderTimeLetterBody();
      });
    });
  }

  // ==========================================================================
  // 4. MEMORY CONSTELLATION (Chòm sao ký ức — Interactive SVG Star Map)
  // ==========================================================================
  function readCompletedMap() {
    try { return JSON.parse(localStorage.getItem('tx8_completed') || '{}') || {}; } catch { return {}; }
  }

  function openMemoryConstellation(story, currentIndex = -1) {
    if (globalThis.txkV9Constellation) return globalThis.txkV9Constellation(story,currentIndex);
    const targetStory = story || globalThis.txkGetReaderState?.()?.story;
    if (!targetStory || !Array.isArray(targetStory.chapters) || !targetStory.chapters.length) {
      if (typeof showToast === 'function') showToast('Chưa có dữ liệu chương để vẽ Chòm sao ký ức.', 'info');
      return;
    }

    let modal = document.getElementById('txk-constellation-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'txk-constellation-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', 'Chòm sao ký ức');
      modal.innerHTML = `
        <div class="txk-v7-shell txk-v7-shell--sky">
          <div class="txk-v7-head">
            <h3 id="txk-constellation-title">✦ Chòm sao ký ức</h3>
            <button type="button" class="icon-button" id="txk-constellation-close" aria-label="Đóng" style="color:#fff">✕</button>
          </div>
          <div class="txk-v7-body">
            <div class="txk-constellation-legend">
              <span><strong style="color:#f3c969">●</strong> Đang đọc</span>
              <span><strong style="color:#5dd6e8">●</strong> Đã hoàn thành</span>
              <span><strong style="color:rgba(210,228,244,0.45)">●</strong> Chưa đọc</span>
            </div>
            <div id="txk-constellation-stage"></div>
            <div id="txk-star-tooltip">Chạm hoặc rê vào một ngôi sao để xem tên chương và mở đọc ngay.</div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
      modal.querySelector('#txk-constellation-close').addEventListener('click', () => { modal.hidden = true; });
      modal.addEventListener('click', e => { if (e.target === modal) modal.hidden = true; });
    }

    const chapters = targetStory.chapters;
    const completed = readCompletedMap();
    const W = Math.max(800, chapters.length * 48), H = 380;
    const pts = chapters.map((ch, i) => {
      const t = chapters.length === 1 ? 0.5 : i / (chapters.length - 1);
      const x = 56 + t * (W - 112);
      const wave = Math.sin(i * 0.72) * 86 + Math.cos(i * 0.31) * 38;
      const y = Math.max(48, Math.min(H - 48, H / 2 + wave));
      const isCur = i === currentIndex;
      const isDone = Boolean(completed[ch.id]);
      return { x, y, i, ch, isCur, isDone };
    });

    const lines = pts.slice(1).map((p, idx) => {
      const prev = pts[idx];
      const lit = prev.isDone && p.isDone;
      return `<line x1="${prev.x.toFixed(1)}" y1="${prev.y.toFixed(1)}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" stroke="${lit ? 'rgba(93,214,232,0.52)' : 'rgba(200,224,244,0.18)'}" stroke-width="${lit ? 1.8 : 1.1}"/>`;
    }).join('');

    const stars = pts.map(p => {
      const fill = p.isCur ? '#f3c969' : (p.isDone ? '#5dd6e8' : 'rgba(214,232,248,0.42)');
      const r = p.isCur ? 6.2 : (p.isDone ? 4.8 : 3.8);
      return `
        <g class="txk-star-node" data-star-idx="${p.i}" tabindex="0" role="button" aria-label="Chương ${p.ch.sourceNumber ?? p.ch.number ?? (p.i + 1)}: ${escapeHtml(p.ch.title)}">
          ${p.isCur ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="13" fill="rgba(243,201,105,0.22)"/>` : ''}
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="14" fill="transparent"/>
          <text class="txk-star-label" x="${p.x.toFixed(1)}" y="${(p.y + 26).toFixed(1)}" text-anchor="middle">Ch.${p.ch.sourceNumber ?? p.ch.number ?? p.i+1}</text><circle class="txk-star-core" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r}" fill="${fill}"/>
        </g>
      `;
    }).join('');

    modal.querySelector('#txk-constellation-title').textContent = `✦ Chòm sao ký ức · ${targetStory.title}`;
    const stage = modal.querySelector('#txk-constellation-stage');
    stage.innerHTML = `<svg class="txk-constellation-svg" style="min-width:${W}px" viewBox="0 0 ${W} ${H}" aria-label="Bản đồ các chương">${lines}${stars}</svg>`;
    const tip = modal.querySelector('#txk-star-tooltip');

    const showTip = idx => {
      const p = pts[idx];
      if (!p || !tip) return;
      const status = p.isCur ? 'Đang đọc' : (p.isDone ? 'Đã hoàn thành' : 'Chưa đọc');
      tip.innerHTML = `<span><strong>Chương ${p.ch.sourceNumber ?? p.ch.number ?? (p.i + 1)}</strong>: ${escapeHtml(p.ch.title)}</span><span style="opacity:0.75">${status}</span>`;
    };

    stage.onpointerover = e => {
      const g = e.target.closest?.('g[data-star-idx]');
      if (g) showTip(Number(g.dataset.starIdx));
    };
    stage.onfocusin = e => {
      const g = e.target.closest?.('g[data-star-idx]');
      if (g) showTip(Number(g.dataset.starIdx));
    };
    stage.onkeydown = e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const g = e.target.closest?.('g[data-star-idx]');
      if (!g) return;
      e.preventDefault();
      g.click();
    };
    stage.onclick = e => {
      const g = e.target.closest?.('g[data-star-idx]');
      if (!g) return;
      const idx = Number(g.dataset.starIdx);
      modal.hidden = true;
      if (typeof toggleReaderTOC === 'function') toggleReaderTOC(false);
      if (typeof closeModal === 'function' && document.getElementById('story-detail-modal')?.classList.contains('open')) {
        closeModal('story-detail-modal');
      }
      if (typeof openReader === 'function') openReader(targetStory.id, idx);
    };

    modal.hidden = false;
  }
  globalThis.txkOpenMemoryConstellation = openMemoryConstellation;

  // ==========================================================================
  // 5. ENTRY TRIGGERS & BOOTSTRAP
  // ==========================================================================
  function injectEntryButtons() {
    // A. Prominent Constellation card docked right under Reader TOC header
    const tocHeader = document.querySelector('#reader-toc-drawer .toc-header');
    if (tocHeader && !document.getElementById('txk-toc-constellation-btn')) {
      const btn = document.createElement('button');
      btn.id = 'txk-toc-constellation-btn';
      btn.type = 'button';
      btn.className = 'txk-constellation-trigger txk-toc-constellation-card';
      btn.innerHTML = '<span><strong>✦ Chòm sao ký ức</strong><small>Mở bản đồ liên kết chương</small></span><span aria-hidden="true">↗</span>';
      btn.addEventListener('click', () => {
        const st = globalThis.txkGetReaderState?.();
        openMemoryConstellation(st?.story, st?.index ?? -1);
      });
      tocHeader.insertAdjacentElement('afterend', btn);
    }

    // B. Letters Across Time quick button inside Streak Card (survives innerHTML re-renders)
    const ensureStreakLetterBtn = card => {
      if (!card || card.querySelector('#txk-streak-letter-btn')) return;
      const btn = document.createElement('button');
      btn.id = 'txk-streak-letter-btn';
      btn.type = 'button';
      btn.className = 'txk-constellation-trigger';
      btn.textContent = '✉ Thư thời gian';
      btn.addEventListener('click', () => openTimeLetterModal({ tab: 'vault' }));
      card.appendChild(btn);
    };
    const streakCard = document.getElementById('txk-streak-card');
    if (streakCard) {
      ensureStreakLetterBtn(streakCard);
      if (!streakCard.dataset.txkLetterObserved) {
        streakCard.dataset.txkLetterObserved = '1';
        new MutationObserver(() => ensureStreakLetterBtn(streakCard))
          .observe(streakCard, { childList: true });
      }
    }

    // C. Story Detail Constellation trigger via MutationObserver
    const detailContent = document.getElementById('story-detail-content');
    if (detailContent && !detailContent.dataset.txkV7Observed) {
      detailContent.dataset.txkV7Observed = '1';
      new MutationObserver(() => {
        const actions = detailContent.querySelector('.book-actions');
        if (!actions || actions.querySelector('#txk-detail-constellation-btn')) return;
        const btn = document.createElement('button');
        btn.id = 'txk-detail-constellation-btn';
        btn.type = 'button';
        btn.className = 'txk-constellation-trigger';
        btn.textContent = '✦ Chòm sao ký ức';
        btn.addEventListener('click', () => {
          const stId = detailContent.dataset.storyId;
          const st = stId ? globalThis.txkGetStoryById?.(stId) : null;
          openMemoryConstellation(st, -1);
        });
        actions.appendChild(btn);
      }).observe(detailContent, { childList: true });
    }
  }

  function observeReaderForAfterglow() {
    const modal = document.getElementById('reader-modal');
    const titleEl = document.getElementById('reader-main-title');
    let raf = 0;
    const schedule = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        renderChapterAfterglow();
      });
    };
    if (modal && typeof MutationObserver === 'function') {
      new MutationObserver(schedule).observe(modal, { attributes: true, attributeFilter: ['class'] });
      if (modal.classList.contains('open')) schedule();
    }
    if (titleEl && typeof MutationObserver === 'function') {
      new MutationObserver(schedule).observe(titleEl, { childList: true, characterData: true, subtree: true });
    }
  }

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const ltr = document.getElementById('txk-time-letter-modal');
    if (ltr && !ltr.hidden) { ltr.hidden = true; e.stopImmediatePropagation(); return; }
    const star = document.getElementById('txk-constellation-modal');
    if (star && !star.hidden) {
      if (typeof globalThis.txkV9CloseConstellation === 'function') globalThis.txkV9CloseConstellation();
      else star.hidden = true;
      e.stopImmediatePropagation();
    }
  }, true);

  function bootV7() {
    if (v7Booted) return;
    v7Booted = true;
    initLivingBookCovers();
    observeReaderForAfterglow();
    injectEntryButtons();
    setTimeout(injectEntryButtons, 300);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootV7, { once: true });
  else bootV7();
})();
