/* ============================================================================
   THANH XUÂN KÝ — V5 UNIFIED ENHANCEMENTS ENGINE (AUDITED & ZERO-LAG)
   Fixes every bug caught by parallel audits + adds V5 Mobile Apple Music UX:
   1. Fixed DOM IDs: #reader-body, #reader-main-title, #tx-cue-list
   2. Seamless Loop (excludes txCueAudio & ambience) + 24fps Starlight Aura
   3. Admin Inline Reader Editor w/ Auto-Backup Recovery & Auto-Resize
   4. 1-Click Un-Highlight Popover (dismisses cleanly on scroll/Esc/close)
   5. Smart Scene & Music Cue Anchor Suggester + Inheritance Controls
   6. Offline Reader "Trợ lý đọc" Drawer (auto-closes competing panels)
   7. Zero-Thrash Live Action Dynamic Pill (single skeleton, zero SVG rebuild)
   8. Apple Music / Contacts Slim Finger-Draggable Liquid Glass Mobile Tab Bar
   9. Slim Drag-Scrollable Liquid Glass Hero Story Switcher Strip
  10. One-Thumb Swipe Left/Right Chapters + Tap-Center Zen Reading Mode
   ============================================================================ */
(function () {
  'use strict';

  const VISUAL_FX_KEY = 'txk_v3_music_fx_enabled';
  const PERF_KEY = 'txk_v4_perf_eco';
  const INLINE_DRAFT_KEY = 'txk_v4_inline_edit_backup';
  const ZEN_HINT_KEY = 'txk_v5_zen_hint_seen';

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  let musicFxEnabled = true;
  let ecoPerf = false;
  try {
    if (localStorage.getItem(VISUAL_FX_KEY) === 'false') musicFxEnabled = false;
    if (localStorage.getItem(PERF_KEY) === 'true') ecoPerf = true;
  } catch {}
  if (ecoPerf) document.documentElement.setAttribute('data-txk-perf', 'eco');

  let userLoopOverride = null;
  let lastLivePlaying = null;
  let lastPaintMs = 0;
  let smoothEnergy = 0;
  let ambientPhase = 0;
  let v5Initialized = false;

  // ==========================================================================
  // 1. SEAMLESS DEFAULT LOOP (Excludes one-shot txCueAudio & archive ambience)
  // ==========================================================================
  function isMusicAudio(el) {
    return Boolean(
      el &&
      el.tagName === 'AUDIO' &&
      !el.dataset.txkArchiveAmbience &&
      el !== globalThis.txCueAudio
    );
  }

  function applyPreferredLoop(audioEl) {
    if (!isMusicAudio(audioEl)) return;
    const shouldLoop = userLoopOverride === null ? true : Boolean(userLoopOverride);
    if (audioEl.loop !== shouldLoop) audioEl.loop = shouldLoop;
    const repeatBtn = document.getElementById('txk-mp-repeat');
    if (repeatBtn) repeatBtn.setAttribute('aria-pressed', String(audioEl.loop));
  }

  document.addEventListener('play', e => {
    if (isMusicAudio(e.target)) applyPreferredLoop(e.target);
  }, true);
  document.addEventListener('loadedmetadata', e => {
    if (isMusicAudio(e.target)) applyPreferredLoop(e.target);
  }, true);

  // ==========================================================================
  // 2. ETHEREAL MUSIC AURA CANVAS (24fps, <=18 motes, debounced resize)
  // ==========================================================================
  let auraCanvas = null;
  let auraCtx = null;
  let auraRaf = 0;
  let auraLastFrame = 0;
  let auraMotes = [];
  let auraActive = false;
  let auraResizeTimer = 0;

  function ensureAuraCanvas() {
    if (auraCanvas) return auraCanvas;
    auraCanvas = document.createElement('canvas');
    auraCanvas.id = 'txk-music-aura-canvas';
    auraCanvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(auraCanvas);
    auraCtx = auraCanvas.getContext('2d');
    resizeAuraCanvas();
    window.addEventListener('resize', () => {
      clearTimeout(auraResizeTimer);
      auraResizeTimer = setTimeout(resizeAuraCanvas, 120);
    }, { passive: true });
    return auraCanvas;
  }

  function resizeAuraCanvas() {
    if (!auraCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = window.innerWidth;
    const h = window.innerHeight;
    auraCanvas.width = Math.round(w * dpr);
    auraCanvas.height = Math.round(h * dpr);
    if (auraCtx) auraCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!auraMotes.length) {
      auraMotes = Array.from({ length: 18 }, (_, i) => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1.4 + (i % 4) * 0.75,
        vy: -0.18 - Math.random() * 0.32,
        vx: (Math.random() - 0.5) * 0.22,
        phase: Math.random() * Math.PI * 2,
        gold: i % 3 === 0
      }));
    }
  }

  function stepAuraCanvas(now) {
    auraRaf = 0; return; /* V10.1 zero-lag: disable continuous canvas loop */
    if (!auraActive || !musicFxEnabled || ecoPerf || document.hidden || (reducedMotion && reducedMotion.matches)) {
      auraRaf = 0;
      if (auraCtx && auraCanvas) auraCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      return;
    }
    auraRaf = requestAnimationFrame(stepAuraCanvas);
    if (document.documentElement.classList.contains('txk-is-scrolling')) return;
    if (now - auraLastFrame < 42) return;
    auraLastFrame = now;
    if (!auraCtx) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    auraCtx.clearRect(0, 0, w, h);

    const energyBoost = 0.65 + smoothEnergy * 1.4;
    for (const m of auraMotes) {
      m.phase += 0.045 * energyBoost;
      m.y += m.vy * energyBoost;
      m.x += m.vx + Math.sin(m.phase) * 0.22;
      if (m.y < -12) { m.y = h + 12; m.x = Math.random() * w; }
      if (m.x < -12) m.x = w + 12;
      if (m.x > w + 12) m.x = -12;

      const alpha = (0.14 + ((Math.sin(m.phase) + 1) * 0.5) * 0.24) * Math.min(1.25, 0.75 + smoothEnergy * 0.8);
      const radius = m.r * (0.9 + smoothEnergy * 0.45);
      auraCtx.beginPath();
      auraCtx.arc(m.x, m.y, radius * 2.2, 0, Math.PI * 2);
      auraCtx.fillStyle = m.gold
        ? `rgba(228, 194, 124, ${(alpha * 0.45).toFixed(3)})`
        : `rgba(154, 214, 238, ${(alpha * 0.42).toFixed(3)})`;
      auraCtx.fill();

      auraCtx.beginPath();
      auraCtx.arc(m.x, m.y, radius * 0.8, 0, Math.PI * 2);
      auraCtx.fillStyle = m.gold
        ? `rgba(255, 244, 214, ${Math.min(0.85, alpha * 1.6).toFixed(3)})`
        : `rgba(232, 248, 255, ${Math.min(0.82, alpha * 1.5).toFixed(3)})`;
      auraCtx.fill();
    }
  }

  function setAuraActive(active) {
    const shouldRun = Boolean(active && musicFxEnabled && !ecoPerf && !(reducedMotion && reducedMotion.matches));
    auraActive = shouldRun;
    document.documentElement.classList.toggle('txk-music-luminous', shouldRun);
    if (shouldRun) {
      ensureAuraCanvas();
      if (!auraRaf) auraRaf = requestAnimationFrame(stepAuraCanvas);
    } else if (auraRaf) {
      cancelAnimationFrame(auraRaf);
      auraRaf = 0;
      if (auraCtx && auraCanvas) auraCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  function handleAudioEnergyFrame(playing, energy) {
    const isLive = Boolean(playing);
    const miniPlayer = document.getElementById('txk-mini-player');
    const heroHalo = document.querySelector('.hero-stage-halo');

    if (lastLivePlaying !== isLive) {
      lastLivePlaying = isLive;
      if (miniPlayer) miniPlayer.classList.toggle('txk-audio-breathing', isLive);
      if (heroHalo) heroHalo.classList.toggle('txk-ambient-shimmer', isLive && musicFxEnabled && !ecoPerf);
      setAuraActive(isLive);
      scheduleLivePillUpdate();
      if (!isLive) {
        smoothEnergy = 0;
        if (miniPlayer) {
          miniPlayer.style.removeProperty('--txk-mp-glow');
          miniPlayer.style.removeProperty('--txk-mp-pulse');
        }
        if (heroHalo) {
          heroHalo.style.removeProperty('--txk-halo-opacity');
          heroHalo.style.removeProperty('--txk-halo-scale');
        }
        for (const el of document.querySelectorAll('.txk-audio-glyph-active')) {
          el.classList.remove('txk-audio-glyph-active');
          el.style.removeProperty('--txk-glyph-scale');
        }
      }
    }
    if (!isLive || document.hidden || (reducedMotion && reducedMotion.matches)) return;

    const now = performance.now();
    if (now - lastPaintMs < 50) return;
    lastPaintMs = now;

    const raw = Number.isFinite(energy) ? Math.max(0, Math.min(1, energy)) : 0.22;
    smoothEnergy = smoothEnergy * 0.72 + raw * 0.28;
    ambientPhase += 0.14 + smoothEnergy * 0.22;
    const breathe = (Math.sin(ambientPhase) + 1) * 0.5;

    const glow = (0.18 + smoothEnergy * 0.48 + breathe * 0.14).toFixed(3);
    const pulse = (1 + smoothEnergy * 0.048 + breathe * 0.012).toFixed(4);
    if (miniPlayer && !miniPlayer.hidden) {
      miniPlayer.style.setProperty('--txk-mp-glow', glow);
      miniPlayer.style.setProperty('--txk-mp-pulse', pulse);
    }

    const readerOpen = document.getElementById('reader-modal')?.classList.contains('open');
    if (heroHalo && !readerOpen && musicFxEnabled && !ecoPerf) {
      heroHalo.style.setProperty('--txk-halo-opacity', (0.85 + smoothEnergy * 0.11 + breathe * 0.04).toFixed(3));
      heroHalo.style.setProperty('--txk-halo-scale', (1 + smoothEnergy * 0.022 + breathe * 0.008).toFixed(4));
    }

    const activeIcons = document.querySelectorAll('[data-live-icon="audio"][aria-pressed="true"]');
    if (activeIcons.length) {
      const scale = (0.76 + smoothEnergy * 0.36 + breathe * 0.08).toFixed(3);
      for (const icon of activeIcons) {
        icon.classList.add('txk-audio-glyph-active');
        icon.style.setProperty('--txk-glyph-scale', scale);
      }
    }
  }

  // Only register txkOnAudioEnergyFrame (never clobber live-icons.js's txkSetLiveAudioState!)
  globalThis.txkOnAudioEnergyFrame = handleAudioEnergyFrame;

  globalThis.txkToggleMusicFx = function txkToggleMusicFx(enabled) {
    musicFxEnabled = typeof enabled === 'boolean' ? enabled : !musicFxEnabled;
    try { localStorage.setItem(VISUAL_FX_KEY, String(musicFxEnabled)); } catch {}
    setAuraActive(lastLivePlaying && musicFxEnabled);
  };

  // ==========================================================================
  // 3. ADMIN INLINE TEXT EDITING DIRECTLY IN READER (Fixed #reader-body & #reader-main-title)
  // ==========================================================================
  let inlineEditing = false;

  function ensureInlineEditBar() {
    let bar = document.getElementById('txk-inline-edit-bar');
    if (bar) return bar;
    const modal = document.getElementById('reader-modal');
    if (!modal) return null;
    bar = document.createElement('div');
    bar.id = 'txk-inline-edit-bar';
    bar.className = 'txk-inline-floating-pill';
    bar.hidden = true;
    bar.innerHTML = `
      <div class="txk-inline-edit-status">
        <span class="txk-inline-edit-dot" aria-hidden="true"></span>
        <span>Sửa trực tiếp · Bấm đoạn bất kỳ</span>
      </div>
      <div class="txk-inline-edit-actions">
        <button type="button" class="txk-inline-cancel-btn" id="txk-inline-cancel">Hủy</button>
        <button type="button" class="txk-inline-save-btn" id="txk-inline-save">Lưu · Ctrl+S</button>
      </div>
    `;
    modal.appendChild(bar);
    bar.querySelector('#txk-inline-cancel').addEventListener('click', () => exitInlineReaderEdit(false));
    bar.querySelector('#txk-inline-save').addEventListener('click', saveInlineReaderEdit);
    return bar;
  }

  function clearInlineBackup() {
    try { localStorage.removeItem(INLINE_DRAFT_KEY); } catch {}
  }

  function getEditableBlocks(bodyEl) {
    if (!bodyEl) return [];
    const blocks = [...bodyEl.querySelectorAll('p, blockquote, h2, h3, .reader-para')];
    return blocks.length ? blocks : [bodyEl];
  }

  function collectInlineContent() {
    const bodyEl = document.getElementById('reader-body');
    const blocks = getEditableBlocks(bodyEl);
    if (blocks.length === 1 && blocks[0] === bodyEl) {
      return (bodyEl.innerText || '').replace(/\r/g, '').trim();
    }
    return blocks
      .map(el => (el.innerText || '').replace(/\r/g, '').trim())
      .filter(Boolean)
      .join('\n\n');
  }

  function enterInlineReaderEdit(focusTarget = null) {
    const state = globalThis.txkGetReaderState?.();
    if (!state?.isAdmin || !state?.chapter) {
      if (typeof showToast === 'function') showToast('Chỉ tài khoản Quản trị mới có thể sửa chữ trực tiếp.', 'warning');
      return;
    }
    if (inlineEditing) {
      if (focusTarget?.focus) focusTarget.focus({ preventScroll: true });
      return;
    }
    setZenMode(false);
    hideHighlightPopover();
    inlineEditing = true;
    document.getElementById('reader-modal')?.classList.add('txk-in-place-editing');
    const btn = document.getElementById('reader-inline-edit-btn');
    if (btn) {
      btn.classList.add('is-editing');
      btn.setAttribute('aria-pressed', 'true');
    }
    const bar = ensureInlineEditBar();
    if (bar) bar.hidden = false;

    const titleEl = document.getElementById('reader-main-title');
    if (titleEl) {
      titleEl.setAttribute('contenteditable', 'true');
      titleEl.setAttribute('spellcheck', 'true');
      titleEl.classList.add('txk-inplace-editable');
    }
    const bodyEl = document.getElementById('reader-body');
    const blocks = getEditableBlocks(bodyEl);
    for (const block of blocks) {
      block.setAttribute('contenteditable', 'true');
      block.setAttribute('spellcheck', 'true');
      block.classList.add('txk-inplace-editable');
    }

    const target = focusTarget || blocks[0] || titleEl;
    if (target && !window.matchMedia('(pointer: coarse)').matches) {
      target.focus({ preventScroll: true });
    }
    if (typeof showToast === 'function') {
      showToast('Đã bật sửa trực tiếp tại chỗ — bấm vào đoạn bất kỳ để gõ, Ctrl+S để lưu.');
    }
    scheduleLivePillUpdate();
  }

  function exitInlineReaderEdit(saved) {
    const scrollArea = document.getElementById('reader-scroll-area');
    const prevScroll = scrollArea ? scrollArea.scrollTop : 0;
    inlineEditing = false;
    clearInlineBackup();
    document.getElementById('reader-modal')?.classList.remove('txk-in-place-editing');
    const btn = document.getElementById('reader-inline-edit-btn');
    if (btn) {
      btn.classList.remove('is-editing');
      btn.setAttribute('aria-pressed', 'false');
    }
    const bar = document.getElementById('txk-inline-edit-bar');
    if (bar) bar.hidden = true;

    const titleEl = document.getElementById('reader-main-title');
    if (titleEl) {
      titleEl.removeAttribute('contenteditable');
      titleEl.classList.remove('txk-inplace-editable');
    }
    const bodyEl = document.getElementById('reader-body');
    for (const block of getEditableBlocks(bodyEl)) {
      block.removeAttribute('contenteditable');
      block.classList.remove('txk-inplace-editable');
    }

    if (!saved) {
      const state = globalThis.txkGetReaderState?.();
      if (titleEl && state?.chapter) titleEl.textContent = state.chapter.title;
      if (typeof renderReaderBody === 'function') renderReaderBody();
    }
    if (scrollArea) requestAnimationFrame(() => { scrollArea.scrollTop = prevScroll; });
    scheduleLivePillUpdate();
  }

  async function saveInlineReaderEdit() {
    const saveBtn = document.getElementById('txk-inline-save');
    const scrollArea = document.getElementById('reader-scroll-area');
    const prevScroll = scrollArea ? scrollArea.scrollTop : 0;
    const titleVal = (document.getElementById('reader-main-title')?.innerText || '').trim();
    const proseVal = collectInlineContent();
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Đang lưu…'; }
    try {
      const ok = await globalThis.txkSaveInlineReaderEdit?.(proseVal, titleVal);
      if (ok) {
        exitInlineReaderEdit(true);
        if (scrollArea) requestAnimationFrame(() => { scrollArea.scrollTop = prevScroll; });
      }
    } finally {
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Lưu · Ctrl+S'; }
    }
  }

  globalThis.txkToggleInlineReaderEdit = function txkToggleInlineReaderEdit() {
    if (inlineEditing) exitInlineReaderEdit(false);
    else enterInlineReaderEdit();
  };

  // Admin double-click directly on any paragraph in Reader to edit right in place!
  document.addEventListener('dblclick', e => {
    if (inlineEditing) return;
    const state = globalThis.txkGetReaderState?.();
    if (!state?.isAdmin || !state?.chapter) return;
    const target = e.target?.closest?.('#reader-body p, #reader-body blockquote, #reader-main-title');
    if (!target) return;
    enterInlineReaderEdit(target);
  });

  let inlineBackupTimer = 0;
  document.addEventListener('input', e => {
    if (!inlineEditing) return;
    if (e.target?.closest?.('#reader-body, #reader-main-title')) {
      clearTimeout(inlineBackupTimer);
      inlineBackupTimer = setTimeout(() => {
        const state = globalThis.txkGetReaderState?.();
        if (!state?.chapter) return;
        try {
          localStorage.setItem(INLINE_DRAFT_KEY, JSON.stringify({
            chapterId: state.chapter.id,
            title: (document.getElementById('reader-main-title')?.innerText || '').trim(),
            content: collectInlineContent(),
            at: Date.now()
          }));
        } catch {}
      }, 1500);
    }
  });

  // ==========================================================================
  // 4. 1-CLICK UN-HIGHLIGHT POPOVER (Fixed #reader-body + scroll/Esc dismiss)
  // ==========================================================================
  let activeHighlightTarget = null;

  function ensureHighlightPopover() {
    let pop = document.getElementById('txk-highlight-popover');
    if (pop) return pop;
    pop = document.createElement('div');
    pop.id = 'txk-highlight-popover';
    pop.setAttribute('role', 'group');
    pop.setAttribute('aria-label', 'Thao tác đoạn đã tô vàng');
    pop.hidden = true;
    pop.innerHTML = `
      <button type="button" data-hl-action="remove">✕ Bỏ tô vàng</button>
      <button type="button" data-hl-action="quote">Xuất ảnh</button>
      <button type="button" data-hl-action="copy">Chép</button>
    `;
    document.body.appendChild(pop);
    pop.addEventListener('click', async e => {
      const btn = e.target.closest('button[data-hl-action]');
      if (!btn || !activeHighlightTarget) return;
      const action = btn.dataset.hlAction;
      const start = activeHighlightTarget.dataset.hlStart;
      const end = activeHighlightTarget.dataset.hlEnd;
      const text = activeHighlightTarget.textContent || '';
      hideHighlightPopover();
      if (action === 'remove') {
        globalThis.txkRemoveHighlightRange?.(start, end);
      } else if (action === 'quote') {
        globalThis.txkOpenQuoteCardText?.(text);
      } else if (action === 'copy') {
        try {
          await navigator.clipboard.writeText(text);
          if (typeof showToast === 'function') showToast('Đã chép đoạn trích.');
        } catch {}
      }
    });
    return pop;
  }

  function hideHighlightPopover() {
    const pop = document.getElementById('txk-highlight-popover');
    if (pop) pop.hidden = true;
    activeHighlightTarget = null;
  }

  function showHighlightPopover(markEl) {
    const pop = ensureHighlightPopover();
    activeHighlightTarget = markEl;
    pop.hidden = false;
    const rect = markEl.getBoundingClientRect();
    const popW = pop.offsetWidth || 240;
    const popH = pop.offsetHeight || 42;
    const left = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left + rect.width / 2 - popW / 2));
    const top = rect.top > popH + 18 ? rect.top - popH - 10 : rect.bottom + 10;
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  document.addEventListener('click', e => {
    const mark = e.target.closest?.('#reader-body .reader-highlight-mark[data-hl-start]');
    if (mark && !inlineEditing) {
      const sel = window.getSelection?.();
      if (sel && sel.toString().trim().length > 0) return;
      e.stopPropagation();
      showHighlightPopover(mark);
      return;
    }
    if (!e.target.closest?.('#txk-highlight-popover')) hideHighlightPopover();
  });

  // ==========================================================================
  // 5. SMART SCENE & MUSIC CUE ANCHOR SUGGESTER (Fixed #tx-cue-list)
  // ==========================================================================
  const MOOD_RULES = [
    {
      mood: 'combat',
      label: 'Chiến đấu / Phó bản',
      title: 'Cao trào chiến đấu',
      volume: 0.72,
      re: /\b(chiến đấu|phó bản|cơ giáp|xung kích|nổ tung|lưỡi kiếm|khởi động|tấn công|quái vật|báo động|tử chiến|chấn động|dị giới|năng lượng|đột kích|súng|máu|vỡ tan|gầm lên|tứ trụ)\b/giu
    },
    {
      mood: 'emotion',
      label: 'Cảm xúc / Hoài niệm',
      title: 'Giai điệu lắng đọng',
      volume: 0.56,
      re: /\b(nước mắt|thanh xuân|ký ức|hoài niệm|im lặng|tiếng sóng|mưa rơi|lặng lẽ|chạm khẽ|nhớ lại|mỉm cười|chia tay|bầu trời|ánh nắng|mùa hạ|nỗi buồn|thổn thức|tim đập)\b/giu
    },
    {
      mood: 'mystery',
      label: 'Bí ẩn / Chuyển cảnh',
      title: 'Không gian bí ẩn',
      volume: 0.62,
      re: /\b(bí ẩn|bóng tối|tín hiệu|nhiễu sóng|cánh cổng|thứ nguyên|dị tượng|lạnh gáy|vô định|khoảng không|kỳ lạ|thì thầm|ánh sáng xanh|màn sương|vết nứt|đồng hồ dừng)\b/giu
    }
  ];

  function analyzeSceneSuggestions(text) {
    const paragraphs = String(text || '').split(/\n\s*\n/).map(p => p.trim()).filter(p => p.length >= 45);
    if (!paragraphs.length) return [];
    const scored = [];
    paragraphs.forEach((p, idx) => {
      for (const rule of MOOD_RULES) {
        const matches = p.match(rule.re);
        if (matches && matches.length >= 2) {
          scored.push({
            idx,
            mood: rule.mood,
            label: rule.label,
            title: rule.title,
            volume: rule.volume,
            score: matches.length,
            anchor: p.slice(0, 88).trim(),
            preview: p.length > 130 ? p.slice(0, 128).trim() + '…' : p
          });
        }
      }
    });
    scored.sort((a, b) => b.score - a.score);
    const chosen = [];
    for (const item of scored) {
      if (chosen.length >= 5) break;
      if (chosen.some(c => Math.abs(c.idx - item.idx) <= 1)) continue;
      chosen.push(item);
    }
    chosen.sort((a, b) => a.idx - b.idx);
    return chosen;
  }

  function renderSmartCuePanel() {
    const contentField = document.getElementById('chap-content');
    const cuesHost = document.getElementById('tx-cue-list')?.parentElement || document.getElementById('chap-soundtrack-url')?.closest('fieldset, .studio-field, section, div');
    if (!contentField || !cuesHost) return;

    let panel = document.getElementById('txk-smart-cue-panel');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'txk-smart-cue-panel';
      cuesHost.appendChild(panel);
    }

    const suggestions = analyzeSceneSuggestions(contentField.value);
    if (!suggestions.length) {
      panel.innerHTML = `
        <div class="txk-smart-cue-head">
          <h4>Gợi ý neo mốc nhạc thông minh</h4>
          <button type="button" class="txk-smart-cue-btn" id="txk-rescan-cues">Quét lại bản thảo</button>
        </div>
        <p class="reading-meta" style="margin:0">Dán hoặc nhập tệp Word có cảnh cao trào, phó bản hoặc chuyển cảm xúc để Studio tự gợi ý câu neo mốc nhạc.</p>
      `;
    } else {
      panel.innerHTML = `
        <div class="txk-smart-cue-head">
          <h4>Gợi ý neo mốc nhạc thông minh (${suggestions.length} điểm chuyển cảnh)</h4>
          <button type="button" class="txk-smart-cue-btn" id="txk-rescan-cues">Quét lại</button>
        </div>
        <div class="txk-smart-cue-list">
          ${suggestions.map((s, i) => `
            <div class="txk-smart-cue-item">
              <div>
                <span class="txk-smart-cue-badge" data-mood="${s.mood}">${s.label}</span>
                <p class="txk-smart-cue-snippet">“${escapeHtml(s.preview)}”</p>
              </div>
              <button type="button" class="txk-smart-cue-btn" data-suggest-idx="${i}">+ Gắn mốc nhạc</button>
            </div>
          `).join('')}
        </div>
      `;
      panel.querySelectorAll('button[data-suggest-idx]').forEach(btn => {
        btn.addEventListener('click', () => {
          const item = suggestions[Number(btn.dataset.suggestIdx)];
          if (item) globalThis.txkAddSuggestedCue?.(item);
        });
      });
    }
    panel.querySelector('#txk-rescan-cues')?.addEventListener('click', renderSmartCuePanel);
  }

  function injectMusicInheritanceControls() {
    const urlInput = document.getElementById('chap-soundtrack-url');
    if (!urlInput || document.getElementById('txk-soundtrack-inherit-box')) return;
    const box = document.createElement('div');
    box.id = 'txk-soundtrack-inherit-box';
    box.className = 'txk-soundtrack-inherit-box';
    box.innerHTML = `
      <label for="chap-disable-story-soundtrack">
        <input id="chap-disable-story-soundtrack" type="checkbox">
        <span>Không kế thừa nhạc nền chung của tác phẩm cho chương này</span>
      </label>
      <button type="button" class="txk-clear-story-audio-btn" id="txk-clear-story-audio-btn">Gỡ nhạc chung của tác phẩm</button>
    `;
    const anchor = urlInput.closest('label') || urlInput;
    anchor.insertAdjacentElement('afterend', box);
    box.querySelector('#txk-clear-story-audio-btn').addEventListener('click', async () => {
      const ok = typeof showConfirm === 'function'
        ? await showConfirm('Gỡ nhạc chung của tác phẩm?', 'Các chương chưa gắn nhạc riêng sẽ không tự phát lại nhạc cũ của tác phẩm nữa.')
        : window.confirm('Gỡ nhạc chung của tác phẩm?');
      if (ok) await globalThis.txkClearStoryDefaultSoundtrack?.();
    });
  }

  globalThis.txkOnManuscriptLoaded = () => {
    injectMusicInheritanceControls();
    renderSmartCuePanel();
  };
  globalThis.txkOnManuscriptChanged = () => {
    if (document.getElementById('txk-smart-cue-panel')) renderSmartCuePanel();
  };

  // ==========================================================================
  // 6. READER "TRỢ LÝ ĐỌC" COMPANION DRAWER (Auto-closes Settings/TOC)
  // ==========================================================================
  function ensureCompanionDrawer() {
    let drawer = document.getElementById('txk-companion-drawer');
    if (drawer) return drawer;
    const readerModal = document.getElementById('reader-modal') || document.body;
    drawer = document.createElement('aside');
    drawer.id = 'txk-companion-drawer';
    drawer.setAttribute('aria-label', 'Trợ lý đọc chương');
    drawer.hidden = true;
    drawer.innerHTML = `
      <div class="txk-companion-head">
        <h3>Trợ lý đọc chương</h3>
        <button type="button" class="icon-button" id="txk-companion-close" aria-label="Đóng Trợ lý đọc"><svg class="icon" aria-hidden="true"><use href="#i-close"/></svg></button>
      </div>
      <div class="txk-companion-body" id="txk-companion-body"></div>
    `;
    readerModal.appendChild(drawer);
    drawer.querySelector('#txk-companion-close').addEventListener('click', () => { drawer.hidden = true; });
    return drawer;
  }

  function renderCompanionContent() {
    const body = document.getElementById('txk-companion-body');
    const state = globalThis.txkGetReaderState?.();
    if (!body || !state?.chapter) return;

    const text = state.chapter.content || '';
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const mins = Math.max(1, Math.round(words / 230));
    const paragraphs = text.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);

    const moodHits = MOOD_RULES.map(r => ({ label: r.label, count: (text.match(r.re) || []).length })).sort((a, b) => b.count - a.count);
    const topMood = moodHits[0]?.count > 0 ? moodHits[0].label : 'Tự sự văn học';

    const castNames = Array.isArray(state.cast?.characters)
      ? state.cast.characters.map(c => c.name).filter(Boolean)
      : ['Vũ', 'Tiến', 'Trung', 'Ngọc', 'Phương Anh'];
    const presentChars = castNames.filter(name => {
      const shortName = name.trim().split(/\s+/).pop();
      return shortName && new RegExp(`\\b${shortName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'iu').test(text);
    });

    const quotes = paragraphs
      .filter(p => p.length >= 60 && p.length <= 210 && !/^[-–—―]/.test(p) && !/^PS:/i.test(p))
      .slice(0, 3);

    const trackBadge = state.track
      ? `${escapeHtml(state.track.title)} · ${state.track.sourceKind === 'story' ? 'Kế thừa từ tác phẩm' : 'Nhạc riêng của chương'}`
      : 'Chương này không gắn nhạc nền';

    body.innerHTML = `
      <section class="txk-companion-card">
        <h4>Tổng quan chương đang đọc</h4>
        <p style="margin:0 0 6px;font-weight:700">${escapeHtml(state.chapter.title || '')}</p>
        <p style="margin:0;font-size:0.84rem;opacity:0.86">${words.toLocaleString('vi-VN')} từ · ~${mins} phút đọc · Nhịp điệu: <strong>${escapeHtml(topMood)}</strong></p>
        <p style="margin:6px 0 0;font-size:0.8rem;opacity:0.78">Âm nhạc: ${trackBadge}</p>
      </section>

      <section class="txk-companion-card">
        <h4>Nhân vật xuất hiện trong chương</h4>
        <div class="txk-companion-chips">
          ${presentChars.length ? presentChars.map(c => `<span class="txk-companion-chip">${escapeHtml(c)}</span>`).join('') : '<span style="font-size:0.84rem;opacity:0.75">Chưa nhận diện tên nhân vật nổi bật trong chương này.</span>'}
        </div>
      </section>

      ${quotes.length ? `
      <section class="txk-companion-card">
        <h4>Trích đoạn nổi bật</h4>
        ${quotes.map(q => `<blockquote class="txk-companion-quote">“${escapeHtml(q)}”</blockquote>`).join('')}
      </section>` : ''}

      <section class="txk-companion-card">
        <h4>Hỏi nhanh nội dung chương</h4>
        <form class="txk-companion-qa-form" id="txk-companion-qa-form">
          <input type="search" id="txk-companion-qa-input" placeholder="Nhập từ khóa, nhân vật hoặc sự kiện…" aria-label="Hỏi về chương đang đọc">
          <button type="submit">Tìm</button>
        </form>
        <div class="txk-companion-answer" id="txk-companion-answer"></div>
      </section>
    `;

    body.querySelector('#txk-companion-qa-form').addEventListener('submit', e => {
      e.preventDefault();
      const q = (body.querySelector('#txk-companion-qa-input')?.value || '').trim().toLocaleLowerCase('vi');
      const out = body.querySelector('#txk-companion-answer');
      if (!q || !out) return;
      const tokens = q.split(/\s+/).filter(t => t.length >= 2);
      const hits = paragraphs
        .map(p => ({ p, score: tokens.reduce((acc, t) => acc + (p.toLocaleLowerCase('vi').includes(t) ? 1 : 0), 0) }))
        .filter(x => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);
      if (!hits.length) {
        out.innerHTML = `<p style="margin:0;opacity:0.78">Không tìm thấy chi tiết khớp “${escapeHtml(q)}” trong chương này.</p>`;
      } else {
        out.innerHTML = hits.map(h => `<p style="margin:0 0 8px;padding:8px 10px;border-radius:10px;background:rgba(24,96,118,0.08)">${escapeHtml(h.p.length > 220 ? h.p.slice(0, 218) + '…' : h.p)}</p>`).join('');
      }
    });
  }

  globalThis.txkToggleCompanion = function txkToggleCompanion() {
    const drawer = ensureCompanionDrawer();
    const opening = drawer.hidden;
    if (opening) {
      setZenMode(false);
      if (typeof toggleReaderSettings === 'function') toggleReaderSettings(false);
      if (typeof toggleReaderTOC === 'function') toggleReaderTOC(false);
    }
    drawer.hidden = !opening;
    if (opening) renderCompanionContent();
  };

  // ==========================================================================
  // 7. ZERO-THRASH LIVE ACTION DYNAMIC PILL (Single Skeleton, Zero SVG Rebuild)
  // ==========================================================================
  let pillEl = null;
  let pillParts = null;
  let pillTimer = 0;
  let pillDismissed = false;
  let isSyncingLive = false;
  const RING_CIRCUM = 2 * Math.PI * 8.5;

  function ensureLivePill() { return null; /* V12.0 60FPS: removed clutter pill */ 
    if (pillEl) return pillEl;
    pillEl = document.createElement('div');
    pillEl.id = 'txk-live-action-pill';
    pillEl.setAttribute('role', 'status');
    pillEl.setAttribute('aria-live', 'polite');
    pillEl.hidden = true;
    pillEl.innerHTML = `
      <svg class="txk-lap-ring" viewBox="0 0 22 22" aria-hidden="true">
        <circle class="track" cx="11" cy="11" r="8.5"></circle>
        <circle class="fill" cx="11" cy="11" r="8.5" stroke-dasharray="${RING_CIRCUM.toFixed(1)}" stroke-dashoffset="${RING_CIRCUM.toFixed(1)}"></circle>
      </svg>
      <span class="txk-lap-bars" aria-hidden="true" hidden><span></span><span></span><span></span></span>
      <span class="txk-lap-text"></span>
      <span class="txk-lap-actions">
        <button type="button" data-lap="save-inline" hidden>Lưu ngay</button>
        <button type="button" data-lap="companion" title="Mở Trợ lý đọc (G)">✦ Trợ lý</button>
        <button type="button" data-lap="share" title="Sao chép liên kết chương">Chia sẻ</button>
        <button type="button" data-lap="close" aria-label="Ẩn thanh trạng thái">✕</button>
      </span>
    `;
    document.body.appendChild(pillEl);
    pillParts = {
      ring: pillEl.querySelector('.txk-lap-ring'),
      fill: pillEl.querySelector('.txk-lap-ring .fill'),
      bars: pillEl.querySelector('.txk-lap-bars'),
      text: pillEl.querySelector('.txk-lap-text'),
      btnSave: pillEl.querySelector('button[data-lap="save-inline"]'),
      btnComp: pillEl.querySelector('button[data-lap="companion"]'),
      btnShare: pillEl.querySelector('button[data-lap="share"]'),
      btnClose: pillEl.querySelector('button[data-lap="close"]')
    };
    pillEl.addEventListener('click', e => {
      const btn = e.target.closest('button[data-lap]');
      if (!btn) return;
      const act = btn.dataset.lap;
      if (act === 'close') { pillDismissed = true; pillEl.hidden = true; }
      else if (act === 'companion') globalThis.txkToggleCompanion?.();
      else if (act === 'share') copyCurrentChapterLink();
      else if (act === 'save-inline') document.getElementById('txk-inline-save')?.click();
    });
    return pillEl;
  }

  function scheduleLivePillUpdate() {
    if (pillTimer) return;
    pillTimer = setTimeout(() => {
      pillTimer = 0;
      renderLiveActionPill();
    }, 160);
  }

  function renderLiveActionPill() {
    const pill = ensureLivePill();
    if (!pillParts || pillDismissed) { pill.hidden = true; return; }

    const readerOpen = document.getElementById('reader-modal')?.classList.contains('open');
    const inlineActive = inlineEditing;
    const audioLive = document.documentElement.hasAttribute('data-audio-live');

    if (isSyncingLive) {
      pill.hidden = false;
      pillParts.ring.style.display = 'none';
      pillParts.bars.hidden = true;
      pillParts.text.textContent = '⟳ Đang đồng bộ máy chủ…';
      pillParts.btnSave.hidden = true;
      pillParts.btnComp.hidden = true;
      pillParts.btnShare.hidden = true;
      pillParts.btnClose.hidden = true;
      return;
    }

    if (readerOpen && inlineActive) {
      pill.hidden = false;
      pillParts.ring.style.display = 'none';
      pillParts.bars.hidden = true;
      pillParts.text.textContent = '✎ Đang sửa trực tiếp (Ctrl+S)';
      pillParts.btnSave.hidden = false;
      pillParts.btnComp.hidden = true;
      pillParts.btnShare.hidden = true;
      pillParts.btnClose.hidden = true;
      return;
    }

    if (readerOpen) {
      const area = document.getElementById('reader-scroll-area');
      const maxScroll = area ? Math.max(1, area.scrollHeight - area.clientHeight) : 1;
      const pct = area ? Math.max(0, Math.min(100, Math.round((area.scrollTop / maxScroll) * 100))) : 0;
      if (area && area.scrollTop < 120 && !audioLive) { pill.hidden = true; return; }
      const offset = RING_CIRCUM - (pct / 100) * RING_CIRCUM;
      const state = globalThis.txkGetReaderState?.();
      const words = state?.chapter?.content ? state.chapter.content.trim().split(/\s+/).length : 0;
      const remMins = Math.max(1, Math.round((words * (1 - pct / 100)) / 230));

      pill.hidden = false;
      pillParts.ring.style.display = '';
      pillParts.fill.style.strokeDashoffset = offset.toFixed(1);
      pillParts.bars.hidden = !audioLive;
      pillParts.text.textContent = `${pct}% · ~${remMins}p`;
      pillParts.btnSave.hidden = true;
      pillParts.btnComp.hidden = true;
      pillParts.btnShare.hidden = false;
      pillParts.btnClose.hidden = false;
      return;
    }

    pill.hidden = true;
  }

  globalThis.txkOnSyncLiveState = function txkOnSyncLiveState(syncing) {
    isSyncingLive = Boolean(syncing);
    if (isSyncingLive) pillDismissed = false;
    renderLiveActionPill();
  };

  async function copyCurrentChapterLink() {
    try {
      await navigator.clipboard.writeText(location.href);
      if (typeof showToast === 'function') showToast('Đã sao chép liên kết chương để chia sẻ!', 'success');
    } catch {
      if (typeof showToast === 'function') showToast('Hãy sao chép liên kết từ thanh địa chỉ trình duyệt.', 'warning');
    }
  }

  // ==========================================================================
  // 8. APPLE MUSIC / CONTACTS SLIM DRAGGABLE LIQUID MOBILE TAB BAR + AUTO-SLIM
  // ==========================================================================
  function initMobileLiquidTabBar() {
    const nav = document.querySelector('.mast-nav');
    if (!nav || nav.dataset.txkScrubReady) return;
    nav.dataset.txkScrubReady = '1';

    const tabs = [...nav.querySelectorAll(':scope > a, :scope > button')];
    const lens = nav.querySelector('.mast-nav-lens');
    if (!tabs.length || !lens) return;

    let dragging = false;
    let moved = false;
    let startX = 0;
    let hoveredIdx = -1;
    let scrubRaf = 0;
    let pendingX = 0;
    let cachedRect = null;

    function moveLensToX(clientX) {
      const rect = cachedRect || nav.getBoundingClientRect();
      const itemW = Math.max(44, (rect.width - 8) / tabs.length);
      const clamped = Math.max(4, Math.min(rect.width - itemW - 4, clientX - rect.left - itemW / 2));
      lens.style.width = `${itemW.toFixed(1)}px`;
      lens.style.transform = `translate3d(${clamped.toFixed(1)}px, 0, 0) scale(1.04, 1.02)`;
      const idx = Math.max(0, Math.min(tabs.length - 1, Math.floor((clientX - rect.left) / (rect.width / tabs.length))));
      if (idx !== hoveredIdx) {
        hoveredIdx = idx;
        if (navigator.vibrate) navigator.vibrate(6);
      }
    }

    nav.addEventListener('pointerdown', e => {
      if (window.innerWidth > 800 || e.button !== 0) return;
      dragging = true;
      moved = false;
      startX = e.clientX;
      hoveredIdx = -1;
      cachedRect = nav.getBoundingClientRect();
    });

    nav.addEventListener('pointermove', e => {
      if (!dragging) return;
      if (!moved && Math.abs(e.clientX - startX) > 7) {
        moved = true;
        nav.classList.add('is-scrubbing');
        try { nav.setPointerCapture(e.pointerId); } catch {}
      }
      if (!moved) return;
      pendingX = e.clientX;
      if (!scrubRaf) {
        scrubRaf = requestAnimationFrame(() => {
          scrubRaf = 0;
          moveLensToX(pendingX);
        });
      }
    });

    function finishScrub(e) {
      if (!dragging) return;
      dragging = false;
      nav.classList.remove('is-scrubbing');
      if (scrubRaf) { cancelAnimationFrame(scrubRaf); scrubRaf = 0; }
      if (moved && hoveredIdx >= 0 && tabs[hoveredIdx]) {
        const target = tabs[hoveredIdx];
        const rect = nav.getBoundingClientRect();
        const itemW = (rect.width - 8) / tabs.length;
        lens.style.width = `${itemW.toFixed(1)}px`;
        lens.style.transform = `translate3d(${(4 + hoveredIdx * itemW).toFixed(1)}px, 0, 0)`;
        setTimeout(() => target.click(), 30);
      }
      try { nav.releasePointerCapture(e.pointerId); } catch {}
    }
    nav.addEventListener('pointerup', finishScrub);
    nav.addEventListener('pointercancel', finishScrub);

    // Auto-slim on downward scroll (Apple Music / Contacts feel)
    let lastY = window.scrollY || 0;
    let lastTabH = '54px';
    let scrollTick = 0;
    window.addEventListener('scroll', () => {
      if (scrollTick) return;
      scrollTick = requestAnimationFrame(() => {
        scrollTick = 0;
        if (window.innerWidth > 800) {
          if (lastTabH !== '54px') {
            nav.classList.remove('is-slim');
            document.documentElement.style.setProperty('--txk-tabbar-h', '54px');
            lastTabH = '54px';
          }
          return;
        }
        const y = window.scrollY || 0;
        const dy = y - lastY;
        lastY = y;
        if (dy > 14 && y > 130 && lastTabH !== '42px') {
          nav.classList.add('is-slim');
          document.documentElement.style.setProperty('--txk-tabbar-h', '42px');
          lastTabH = '42px';
        } else if ((dy < -10 || y < 80) && lastTabH !== '54px') {
          nav.classList.remove('is-slim');
          document.documentElement.style.setProperty('--txk-tabbar-h', '54px');
          lastTabH = '54px';
        }
      });
    }, { passive: true });
  }

  // ==========================================================================
  // 9. SLIM DRAGGABLE / SWIPEABLE LIQUID GLASS HERO QUICK-STRIP
  // ==========================================================================
  function initSlimHeroLiquidStrip() {
    const heroLinks = document.querySelector('#hero .hero-links') || document.querySelector('#hero .hero-actions');
    if (!heroLinks || document.getElementById('txk-hero-liquid-strip')) return;

    const strip = document.createElement('div');
    strip.id = 'txk-hero-liquid-strip';
    strip.setAttribute('role', 'region');
    strip.setAttribute('aria-label', 'Thanh chuyển nhanh không gian & đọc');
    strip.innerHTML = `
      <button type="button" class="txk-hero-chip is-active" data-hero-quick="resume">✦ Đọc tiếp</button>
      <button type="button" class="txk-hero-chip" data-hero-quick="library">Tủ truyện</button>
      <button type="button" class="txk-hero-chip" data-hero-quick="ocean">Không gian 4K</button>
      <button type="button" class="txk-hero-chip" data-hero-quick="bookmarks">Sổ đọc</button>
      <button type="button" class="txk-hero-chip" data-hero-quick="search">Tìm nhanh</button>
    `;
    heroLinks.insertAdjacentElement('afterend', strip);

    strip.addEventListener('click', e => {
      const btn = e.target.closest('button[data-hero-quick]');
      if (!btn) return;
      strip.querySelectorAll('.txk-hero-chip').forEach(c => c.classList.toggle('is-active', c === btn));
      const act = btn.dataset.heroQuick;
      if (act === 'resume' && typeof resumeMainChronicle === 'function') resumeMainChronicle();
      else if (act === 'library') document.getElementById('library')?.scrollIntoView({ behavior: 'smooth' });
      else if (act === 'ocean') (document.getElementById('ocean-dock-trigger') || document.getElementById('floating-ocean-dock'))?.click();
      else if (act === 'bookmarks' && typeof openBookmarksModal === 'function') openBookmarksModal('bookmarks');
      else if (act === 'search' && typeof openCommandPalette === 'function') openCommandPalette();
    });

    // Enable smooth mouse drag-to-scroll on desktop too
    let isDown = false, startX = 0, startScroll = 0;
    strip.addEventListener('mousedown', e => {
      isDown = true; startX = e.pageX; startScroll = strip.scrollLeft;
    });
    window.addEventListener('mouseup', () => { isDown = false; });
    strip.addEventListener('mousemove', e => {
      if (!isDown) return;
      e.preventDefault();
      strip.scrollLeft = startScroll - (e.pageX - startX);
    });
  }

  // ==========================================================================
  // 10. ONE-THUMB SWIPE CHAPTERS + TAP-CENTER ZEN MODE
  // ==========================================================================
  function setZenMode(enabled) {
    const modal = document.getElementById('reader-modal');
    if (!modal) return;
    if (enabled) {
      modal.setAttribute('data-zen-mode', 'true');
      try {
        if (!localStorage.getItem(ZEN_HINT_KEY)) {
          localStorage.setItem(ZEN_HINT_KEY, '1');
          if (typeof showToast === 'function') showToast('Đang ở chế độ Đọc Tĩnh Lặng — chạm lại giữa màn hình để hiện thanh công cụ.', 'info');
        }
      } catch {}
    } else {
      modal.removeAttribute('data-zen-mode');
    }
  }

  function initReaderMobileGestures() {
    const area = document.getElementById('reader-scroll-area');
    if (!area || area.dataset.txkGesturesReady) return;
    area.dataset.txkGesturesReady = '1';

    const prevPill = document.createElement('div');
    prevPill.className = 'txk-swipe-edge txk-swipe-edge--prev';
    prevPill.textContent = '← Chương trước';
    const nextPill = document.createElement('div');
    nextPill.className = 'txk-swipe-edge txk-swipe-edge--next';
    nextPill.textContent = 'Chương sau →';
    document.body.append(prevPill, nextPill);

    let sx = 0, sy = 0, st = 0, tracking = false, dx = 0;
    const article = area.querySelector('.reader-article') || document.getElementById('reader-body');

    area.addEventListener('touchstart', e => {
      if (inlineEditing || e.touches.length !== 1) return;
      if (window.getSelection?.().toString().trim()) return;
      const t = e.touches[0];
      sx = t.clientX; sy = t.clientY; st = performance.now(); dx = 0;
      tracking = true;
    }, { passive: true });

    area.addEventListener('touchmove', e => {
      if (!tracking || e.touches.length !== 1) return;
      const t = e.touches[0];
      const curDx = t.clientX - sx;
      const curDy = t.clientY - sy;
      if (Math.abs(curDy) > Math.abs(curDx) * 0.8) {
        tracking = false;
        prevPill.classList.remove('is-visible');
        nextPill.classList.remove('is-visible');
        if (article) article.style.transform = '';
        return;
      }
      if (Math.abs(curDx) > 18) {
        dx = curDx;
        const damped = Math.sign(dx) * Math.min(72, Math.pow(Math.abs(dx), 0.78) * 1.25);
        if (article && !(reducedMotion && reducedMotion.matches)) {
          article.style.transform = `translate3d(${damped.toFixed(1)}px, 0, 0)`;
        }
        prevPill.classList.toggle('is-visible', dx > 54);
        nextPill.classList.toggle('is-visible', dx < -54);
      }
    }, { passive: true });

    function resetSwipe() {
      if (!tracking) return;
      tracking = false;
      prevPill.classList.remove('is-visible');
      nextPill.classList.remove('is-visible');
      if (article) {
        article.style.transition = 'transform 180ms ease-out';
        article.style.transform = '';
        setTimeout(() => { if (article) article.style.transition = ''; }, 190);
      }
    }
    area.addEventListener('touchcancel', resetSwipe, { passive: true });
    area.addEventListener('touchend', () => {
      if (!tracking) return;
      tracking = false;
      prevPill.classList.remove('is-visible');
      nextPill.classList.remove('is-visible');
      if (article) {
        article.style.transition = 'transform 180ms ease-out';
        article.style.transform = '';
        setTimeout(() => { if (article) article.style.transition = ''; }, 190);
      }
      const dt = Math.max(1, performance.now() - st);
      const velocity = Math.abs(dx) / dt;
      if (Math.abs(dx) > 84 || (Math.abs(dx) > 46 && velocity > 0.45)) {
        if (dx > 0) globalThis.txkNavigateReaderChapter?.(-1);
        else globalThis.txkNavigateReaderChapter?.(1);
      }
    }, { passive: true });

    // Tap center of Reader page to toggle Zen Mode
    area.addEventListener('click', e => {
      if (inlineEditing) return;
      if (e.target.closest('a, button, input, textarea, select, .reader-highlight-mark, #reader-notes-card, #txk-inline-edit-bar, #txk-afterglow-card, #reader-soundtrack-embed, #tx-reader-cue-controls, .chapter-navigation, .reader-frontispiece')) return;
      if (window.getSelection?.().toString().trim()) return;
      const yRatio = e.clientY / Math.max(1, window.innerHeight);
      const xRatio = e.clientX / Math.max(1, window.innerWidth);
      if (yRatio >= 0.26 && yRatio <= 0.74 && xRatio >= 0.18 && xRatio <= 0.82) {
        const modal = document.getElementById('reader-modal');
        const isZen = modal?.getAttribute('data-zen-mode') === 'true';
        setZenMode(!isZen);
      }
    });
  }

  // ==========================================================================
  // 11. SCROLL GUARD, STUDIO QUICK-TOOLS, KEYBOARD SHORTCUTS & BOOTSTRAP
  // ==========================================================================
  let scrollGuardTimer = 0;
  function markScrolling() {
    if (!document.documentElement.classList.contains('txk-is-scrolling')) {
      document.documentElement.classList.add('txk-is-scrolling');
    }
    clearTimeout(scrollGuardTimer);
    scrollGuardTimer = setTimeout(() => {
      document.documentElement.classList.remove('txk-is-scrolling');
    }, 120);
  }
  window.addEventListener('scroll', markScrolling, { passive: true });
  document.addEventListener('scroll', e => {
    if (e.target && e.target.id === 'reader-scroll-area') {
      markScrolling();
      hideHighlightPopover();
      scheduleLivePillUpdate();
    }
  }, { passive: true, capture: true });

  function polishVietnameseProse(text) {
    return String(text || '')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map(line => line
        .replace(/[ \t]+$/g, '')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/\s+([,.;:!?])/g, '$1')
        .replace(/^-\s+/u, '— ')
      )
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function injectStudioQuickTools() {
    const contentField = document.getElementById('chap-content');
    if (!contentField || document.getElementById('txk-studio-quick-tools')) return;
    const bar = document.createElement('div');
    bar.id = 'txk-studio-quick-tools';
    bar.innerHTML = `
      <button type="button" class="txk-quick-tool-btn" id="txk-polish-prose-btn">✦ Chuẩn hóa khoảng trắng &amp; lời thoại</button>
      <button type="button" class="txk-quick-tool-btn" id="txk-auto-part-btn">⚡ Khớp Quyển &amp; Chương kế tiếp</button>
    `;
    contentField.insertAdjacentElement('beforebegin', bar);

    bar.querySelector('#txk-polish-prose-btn').addEventListener('click', () => {
      const before = contentField.value;
      const after = polishVietnameseProse(before);
      if (after === before) {
        if (typeof showToast === 'function') showToast('Bản thảo đã sạch đẹp, không cần chỉnh thêm.', 'info');
        return;
      }
      contentField.value = after;
      contentField.dispatchEvent(new Event('input', { bubbles: true }));
      if (typeof showToast === 'function') showToast('Đã chuẩn hóa khoảng trắng, dấu câu và gạch đầu dòng lời thoại!', 'success');
    });

    bar.querySelector('#txk-auto-part-btn').addEventListener('click', () => {
      const storySelect = document.getElementById('chap-story-select');
      const partInput = document.getElementById('chap-part');
      const numInput = document.getElementById('chap-number');
      const story = typeof storyById === 'function' ? storyById(storySelect?.value) : null;
      if (!story) return;
      const chapters = story.chapters || [];
      const lastWithPart = [...chapters].reverse().find(c => String(c.part || '').trim());
      if (lastWithPart && partInput) partInput.value = lastWithPart.part.trim();
      const maxNum = chapters.reduce((m, c) => Math.max(m, Number(c.sourceNumber ?? c.number) || 0), 0);
      if (numInput && !document.getElementById('editing-chapter-id')?.value) numInput.value = maxNum + 1;
      if (typeof showToast === 'function') showToast(`Đã tự điền ${lastWithPart?.part || 'tác phẩm'} · Chương ${maxNum + 1}!`, 'success');
    });
  }

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function escapeAttr(s) {
    return escapeHtml(s).replace(/"/g, '&quot;');
  }

  function installV5Enhancements() {
    if (v5Initialized) return;
    v5Initialized = true;

    const isAdmin = Boolean(globalThis.txkIsAdmin?.());
    const navPub = document.getElementById('nav-publish-btn');
    if (navPub) navPub.classList.toggle('hidden', !isAdmin);

    // Reader Topbar buttons with crisp SVG icons (so <=430px NEVER turns blank!)
    const toolGroup = document.querySelector('#reader-topbar .reader-tool-group');
    if (toolGroup && !document.getElementById('reader-companion-btn')) {
      const compBtn = document.createElement('button');
      compBtn.id = 'reader-companion-btn';
      compBtn.type = 'button';
      compBtn.className = 'reader-tool';
      compBtn.title = 'Trợ lý đọc chương (G)';
      compBtn.setAttribute('aria-label', 'Trợ lý đọc');
      compBtn.innerHTML = '<img class="txk-3d-icon" src="assets/art/v10-ai-spark.webp" alt="" width="18" height="18" loading="lazy" decoding="async"><span>Trợ lý</span>';
      compBtn.addEventListener('click', () => globalThis.txkToggleCompanion());
      toolGroup.insertBefore(compBtn, toolGroup.firstChild);
    }
    if (toolGroup && !document.getElementById('reader-inline-edit-btn')) {
      const editBtn = document.createElement('button');
      editBtn.id = 'reader-inline-edit-btn';
      editBtn.type = 'button';
      editBtn.className = `reader-tool${isAdmin ? '' : ' hidden'}`;
      editBtn.title = 'Sửa chữ trực tiếp trên trình đọc (E)';
      editBtn.setAttribute('aria-label', 'Sửa chữ trực tiếp');
      editBtn.setAttribute('aria-pressed', 'false');
      editBtn.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg><span>Sửa chữ</span>';
      editBtn.addEventListener('click', () => globalThis.txkToggleInlineReaderEdit());
      toolGroup.insertBefore(editBtn, toolGroup.firstChild);
    }

    // Reader Settings toggles: Music FX & Eco Performance Mode
    const waveBtn = document.getElementById('reader-wave-btn');
    if (waveBtn && !document.getElementById('txk-music-fx-toggle')) {
      const fxRow = document.createElement('label');
      fxRow.className = 'settings-row';
      fxRow.setAttribute('for', 'txk-music-fx-toggle');
      fxRow.innerHTML = `Hiệu ứng ánh sáng theo nhạc <input id="txk-music-fx-toggle" type="checkbox" role="switch" ${musicFxEnabled ? 'checked' : ''}>`;
      waveBtn.insertAdjacentElement('afterend', fxRow);
      fxRow.querySelector('input').addEventListener('change', e => globalThis.txkToggleMusicFx(e.target.checked));

      const ecoRow = document.createElement('label');
      ecoRow.className = 'settings-row';
      ecoRow.setAttribute('for', 'txk-eco-perf-toggle');
      ecoRow.innerHTML = `Chế độ siêu mượt (tiết kiệm pin) <input id="txk-eco-perf-toggle" type="checkbox" role="switch" ${ecoPerf ? 'checked' : ''}>`;
      fxRow.insertAdjacentElement('afterend', ecoRow);
      ecoRow.querySelector('input').addEventListener('change', e => {
        ecoPerf = Boolean(e.target.checked);
        try { localStorage.setItem(PERF_KEY, String(ecoPerf)); } catch {}
        if (ecoPerf) document.documentElement.setAttribute('data-txk-perf', 'eco');
        else document.documentElement.removeAttribute('data-txk-perf');
        setAuraActive(lastLivePlaying && musicFxEnabled);
      });
    }

    // Mini Player repeat toggle wrapper
    if (typeof globalThis.txkMiniPlayerRepeat === 'function' && !globalThis.txkMiniPlayerRepeat.__txkV3) {
      const origRepeat = globalThis.txkMiniPlayerRepeat;
      const wrapped = function () {
        const audios = [...document.querySelectorAll('audio')].filter(isMusicAudio);
        const current = audios.find(a => !a.paused) || audios[0] || null;
        const nextLoop = current ? !current.loop : (userLoopOverride === null ? false : !userLoopOverride);
        userLoopOverride = nextLoop;
        origRepeat();
        for (const a of audios) a.loop = nextLoop;
        const repeatBtn = document.getElementById('txk-mp-repeat');
        if (repeatBtn) repeatBtn.setAttribute('aria-pressed', String(nextLoop));
      };
      wrapped.__txkV3 = true;
      globalThis.txkMiniPlayerRepeat = wrapped;
    }

    const repeatBtn = document.getElementById('txk-mp-repeat');
    if (repeatBtn && userLoopOverride === null) repeatBtn.setAttribute('aria-pressed', 'true');
    for (const a of document.querySelectorAll('audio')) applyPreferredLoop(a);

    injectMusicInheritanceControls();
    injectStudioQuickTools();
    renderSmartCuePanel();
    initMobileLiquidTabBar();
    // V8: removed #txk-hero-liquid-strip to eliminate dark glass clutter on Hero
    initReaderMobileGestures();
    renderLiveActionPill();

    // Observe Reader open/close to reset Zen Mode, Highlight Popover & Live Pill
    const readerModal = document.getElementById('reader-modal');
    if (readerModal && typeof MutationObserver === 'function') {
      new MutationObserver(() => {
        if (!readerModal.classList.contains('open')) {
          setZenMode(false);
          hideHighlightPopover();
          if (inlineEditing) exitInlineReaderEdit(false);
        } else {
          pillDismissed = false;
        }
        scheduleLivePillUpdate();
      }).observe(readerModal, { attributes: true, attributeFilter: ['class'] });
    }

    // Global keyboard shortcuts
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        const comp = document.getElementById('txk-companion-drawer');
        if (comp && !comp.hidden) {
          comp.hidden = true;
          e.stopPropagation();
          return;
        }
        hideHighlightPopover();
        setZenMode(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (typeof globalThis.handleStudioAccess === 'function') globalThis.handleStudioAccess();
        return;
      }
      const readerOpen = document.getElementById('reader-modal')?.classList.contains('open');
      if (!readerOpen) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && inlineEditing) {
        e.preventDefault();
        document.getElementById('txk-inline-save')?.click();
        return;
      }
      const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
      if (inField || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.toLowerCase() === 'g') {
        e.preventDefault();
        globalThis.txkToggleCompanion?.();
      } else if (e.key.toLowerCase() === 'e' && globalThis.txkIsAdmin?.()) {
        e.preventDefault();
        globalThis.txkToggleInlineReaderEdit?.();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', installV5Enhancements, { once: true });
  } else {
    installV5Enhancements();
  }
})();
