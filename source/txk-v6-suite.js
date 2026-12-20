/* ============================================================================
   THANH XUÂN KÝ — V6 PRODUCTION SUITE JS
   1. Reading Streak 7-Day Ledger & Smart Resume Card (90-day localStorage cap)
   2. 4 One-Tap Literary Typography Presets in Reader Settings
   3. Instant Chapter & Progress Scrub Sheet (Zero-Lag rAF)
   4. Studio Pre-Publish Reader Preview & Automatic QA Checklist
   ============================================================================ */
(function initTXKV6Suite() {
  'use strict';

  const STREAK_KEY = 'txk_v6_reading_streak_v1';
  const PRESET_KEY = 'txk_v6_type_preset';
  let v6Mounted = false;

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function localDayKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // ==========================================================================
  // 1. READING STREAK LEDGER (Updates once per chapter crossing >= 25%)
  // ==========================================================================
  function readStreakLedger() {
    try {
      const raw = JSON.parse(localStorage.getItem(STREAK_KEY) || 'null');
      if (raw && Array.isArray(raw.dates)) return raw;
    } catch {}
    return { dates: [], chaptersRead: 0 };
  }

  function writeStreakLedger(ledger) {
    try {
      const unique = [...new Set(ledger.dates)].sort().slice(-90);
      localStorage.setItem(STREAK_KEY, JSON.stringify({
        dates: unique,
        chaptersRead: Number(ledger.chaptersRead) || 0
      }));
    } catch {}
  }

  function computeStreakCount(dates) {
    if (!dates.length) return 0;
    const set = new Set(dates);
    const today = new Date();
    let streak = 0;
    const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (!set.has(localDayKey(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
      if (!set.has(localDayKey(cursor))) return 0;
    }
    while (set.has(localDayKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  const recordedChaptersThisSession = new Set();
  function recordReadingActivity(chapterId) {
    if (!chapterId || recordedChaptersThisSession.has(chapterId)) return;
    recordedChaptersThisSession.add(chapterId);
    const ledger = readStreakLedger();
    const today = localDayKey();
    if (!ledger.dates.includes(today)) ledger.dates.push(today);
    ledger.chaptersRead = (Number(ledger.chaptersRead) || 0) + 1;
    writeStreakLedger(ledger);
    renderStreakCard();
  }

  function renderStreakCard() {
    const resumeBar = document.getElementById('resume-reading-bar');
    if (!resumeBar || !resumeBar.parentElement) return;
    let card = document.getElementById('txk-streak-card');
    const ledger = readStreakLedger();
    const streak = computeStreakCount(ledger.dates);
    const dateSet = new Set(ledger.dates);
    const dayLabels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const today = new Date();
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const key = localDayKey(dt);
      days.push({
        label: dayLabels[dt.getDay()],
        done: dateSet.has(key),
        isToday: i === 0
      });
    }

    if (!card) {
      card = document.createElement('div');
      card.id = 'txk-streak-card';
      card.setAttribute('aria-label', 'Chuỗi ngày đọc Thanh Xuân Ký');
      resumeBar.parentElement.appendChild(card);
    }

    const titleText = streak > 0
      ? `Chuỗi ${streak} ngày đọc liên tiếp`
      : 'Bắt đầu chuỗi đọc hôm nay';
    const subText = ledger.chaptersRead > 0
      ? `Đã ghi nhận ${ledger.chaptersRead.toLocaleString('vi-VN')} lượt đọc chương trên thiết bị này`
      : 'Đọc từ 25% một chương bất kỳ để thắp sáng chấm ngày hôm nay';

    card.innerHTML = `
      <div class="txk-streak-meta">
        <span class="txk-streak-badge" aria-hidden="true"><img class="txk-3d-icon txk-3d-icon--lg" src="assets/art/v10-streak.webp" alt="" width="28" height="28" loading="lazy" decoding="async"><span>${streak > 0 ? streak : '0'}</span></span>
        <div>
          <p class="txk-streak-title">${escapeHtml(titleText)}</p>
          <p class="txk-streak-sub">${escapeHtml(subText)}</p>
        </div>
      </div>
      <div class="txk-streak-days" aria-label="7 ngày gần nhất">
        ${days.map(d => `
          <div class="txk-streak-day${d.done ? ' is-done' : ''}${d.isToday ? ' is-today' : ''}">
            <span class="txk-streak-dot" aria-hidden="true"></span>
            <span>${d.label}</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  let streakScrollThrottle = 0;
  document.addEventListener('scroll', e => {
    if (!e.target || e.target.id !== 'reader-scroll-area') return;
    if (streakScrollThrottle) return;
    streakScrollThrottle = setTimeout(() => {
      streakScrollThrottle = 0;
      const area = e.target;
      const max = Math.max(1, area.scrollHeight - area.clientHeight);
      if (area.scrollTop / max >= 0.25) {
        const state = globalThis.txkGetReaderState?.();
        if (state?.chapter?.id) recordReadingActivity(state.chapter.id);
      }
    }, 600);
  }, { passive: true, capture: true });

  // ==========================================================================
  // 2. 4 ONE-TAP LITERARY TYPOGRAPHY PRESETS
  // ==========================================================================
  const TYPE_PRESETS = [
    { id: 'classic', name: 'Văn học cổ điển', desc: 'Giấy Dó · Serif · 20px', theme: 'ivory', font: 'serif', size: 20, leading: 1.9, width: 'max-w-2xl' },
    { id: 'mobile', name: 'Đọc nhanh di động', desc: 'Sương Mai · Sans · 18px', theme: 'white-sea', font: 'sans', size: 18, leading: 1.7, width: 'max-w-xl' },
    { id: 'night', name: 'Đêm dịu mắt', desc: 'Biển Sâu · Display · 21px', theme: 'midnight', font: 'display', size: 21, leading: 2.0, width: 'max-w-2xl' },
    { id: 'wide', name: 'Khổ rộng máy tính', desc: 'Lam Thủy · Serif · 22px', theme: 'mist', font: 'serif', size: 22, leading: 2.0, width: 'max-w-4xl' }
  ];

  function applyTypographyPreset(presetId) {
    const p = TYPE_PRESETS.find(x => x.id === presetId);
    if (!p) return;
    if (typeof setReaderTheme === 'function') setReaderTheme(p.theme);
    if (typeof setReaderFontFamily === 'function') setReaderFontFamily(p.font);
    if (typeof setReaderFontSize === 'function') setReaderFontSize(p.size);
    if (typeof setReaderLineHeight === 'function') setReaderLineHeight(p.leading);
    if (typeof setReaderWidth === 'function') setReaderWidth(p.width);

    const sizeSlider = document.getElementById('reader-size-slider');
    if (sizeSlider) sizeSlider.value = String(p.size);
    const leadSlider = document.getElementById('reader-leading-slider');
    if (leadSlider) leadSlider.value = String(p.leading);

    try { localStorage.setItem(PRESET_KEY, p.id); } catch {}
    document.querySelectorAll('#txk-type-presets .txk-preset-btn').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.presetId === p.id));
    });
    if (typeof showToast === 'function') showToast(`Đã áp dụng bộ chữ “${p.name}”.`, 'success');
  }

  function injectTypographyPresets() {
    const settingsPanel = document.getElementById('reader-settings-panel');
    const firstFieldset = settingsPanel?.querySelector('fieldset');
    if (!settingsPanel || !firstFieldset || document.getElementById('txk-type-presets')) return;

    let activePreset = '';
    try { activePreset = localStorage.getItem(PRESET_KEY) || ''; } catch {}

    const fs = document.createElement('fieldset');
    fs.innerHTML = `
      <legend>Bộ chữ nhanh 1 chạm</legend>
      <div id="txk-type-presets">
        ${TYPE_PRESETS.map(p => `
          <button type="button" class="txk-preset-btn" data-preset-id="${p.id}" aria-pressed="${String(activePreset === p.id)}">
            <strong>${p.name}</strong>
            <small>${p.desc}</small>
          </button>
        `).join('')}
      </div>
    `;
    firstFieldset.insertAdjacentElement('beforebegin', fs);
    fs.addEventListener('click', e => {
      const btn = e.target.closest('button[data-preset-id]');
      if (btn) applyTypographyPreset(btn.dataset.presetId);
    });
  }

  // ==========================================================================
  // 3. INSTANT CHAPTER & PROGRESS SCRUB SHEET (Tap Live Action Pill progress)
  // ==========================================================================
  let scrubMode = 'scroll'; // 'scroll' | 'chapter'
  let scrubRaf = 0;

  function ensureScrubSheet() {
    let sheet = document.getElementById('txk-scrub-sheet');
    if (sheet) return sheet;
    sheet = document.createElement('div');
    sheet.id = 'txk-scrub-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-label', 'Tua nhanh vị trí và nhảy chương');
    sheet.hidden = true;
    sheet.innerHTML = `
      <div class="txk-scrub-top">
        <div class="txk-scrub-tabs" role="group" aria-label="Chế độ tua">
          <button type="button" data-scrub-mode="scroll" aria-pressed="true">Trong chương</button>
          <button type="button" data-scrub-mode="chapter" aria-pressed="false">Nhảy chương</button>
        </div>
        <button type="button" class="icon-button" id="txk-scrub-close" aria-label="Đóng thanh tua" style="color:#fff">✕</button>
      </div>
      <p class="txk-scrub-preview" id="txk-scrub-preview"></p>
      <input id="txk-scrub-range" type="range" min="0" max="100" value="0" aria-label="Thanh trượt tua nhanh">
      <div class="txk-scrub-foot">
        <span id="txk-scrub-min">0%</span>
        <span id="txk-scrub-max">100%</span>
      </div>
    `;
    document.body.appendChild(sheet);

    sheet.querySelector('#txk-scrub-close').addEventListener('click', () => { sheet.hidden = true; });
    sheet.querySelectorAll('button[data-scrub-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        scrubMode = btn.dataset.scrubMode;
        syncScrubSheet();
      });
    });

    const range = sheet.querySelector('#txk-scrub-range');
    range.addEventListener('input', () => {
      const val = Number(range.value);
      const preview = document.getElementById('txk-scrub-preview');
      if (scrubMode === 'scroll') {
        if (preview) preview.textContent = `Vị trí đang tua: ${val}% chương hiện tại`;
        if (!scrubRaf) {
          scrubRaf = requestAnimationFrame(() => {
            scrubRaf = 0;
            const area = document.getElementById('reader-scroll-area');
            if (area) {
              const max = Math.max(1, area.scrollHeight - area.clientHeight);
              area.scrollTop = Math.round((Number(range.value) / 100) * max);
            }
          });
        }
      } else {
        const state = globalThis.txkGetReaderState?.();
        const ch = state?.story?.chapters?.[val];
        if (preview && ch) {
          preview.textContent = `Chương ${ch.sourceNumber ?? ch.number ?? (val + 1)}: ${ch.title}`;
        }
      }
    });

    range.addEventListener('change', () => {
      if (scrubMode !== 'chapter') return;
      const targetIdx = Number(range.value);
      const state = globalThis.txkGetReaderState?.();
      if (state?.story && Number.isFinite(targetIdx) && targetIdx !== state.index && typeof openReader === 'function') {
        openReader(state.story.id, targetIdx);
        sheet.hidden = true;
      }
    });

    return sheet;
  }

  function syncScrubSheet() {
    const sheet = ensureScrubSheet();
    const state = globalThis.txkGetReaderState?.();
    const chapters = state?.story?.chapters || [];
    const range = sheet.querySelector('#txk-scrub-range');
    const preview = sheet.querySelector('#txk-scrub-preview');
    const minEl = sheet.querySelector('#txk-scrub-min');
    const maxEl = sheet.querySelector('#txk-scrub-max');

    sheet.querySelectorAll('button[data-scrub-mode]').forEach(b => {
      b.setAttribute('aria-pressed', String(b.dataset.scrubMode === scrubMode));
    });

    const chTabBtn = sheet.querySelector('button[data-scrub-mode="chapter"]');
    if (chTabBtn) chTabBtn.disabled = chapters.length <= 1;
    if (scrubMode === 'chapter' && chapters.length > 1) {
      range.min = '0';
      range.max = String(chapters.length - 1);
      const curIdx = Math.max(0, Math.min(chapters.length - 1, state?.index || 0));
      range.value = String(curIdx);
      const curCh = chapters[curIdx];
      preview.textContent = curCh ? `Chương ${curCh.sourceNumber ?? curCh.number ?? (curIdx + 1)}: ${curCh.title}` : 'Chọn chương';
      minEl.textContent = 'Chương 1';
      maxEl.textContent = `Chương ${chapters.length}`;
    } else {
      scrubMode = 'scroll';
      sheet.querySelector('button[data-scrub-mode="scroll"]')?.setAttribute('aria-pressed', 'true');
      sheet.querySelector('button[data-scrub-mode="chapter"]')?.setAttribute('aria-pressed', 'false');
      const area = document.getElementById('reader-scroll-area');
      const max = area ? Math.max(1, area.scrollHeight - area.clientHeight) : 1;
      const pct = area ? Math.max(0, Math.min(100, Math.round((area.scrollTop / max) * 100))) : 0;
      range.min = '0';
      range.max = '100';
      range.value = String(pct);
      preview.textContent = `Vị trí hiện tại: ${pct}% chương`;
      minEl.textContent = 'Đầu chương';
      maxEl.textContent = 'Cuối chương';
    }
  }

  function bindScrubTriggerOnLivePill() {
    document.addEventListener('click', e => {
      const hit = e.target.closest?.('#txk-live-action-pill .txk-lap-text, #txk-live-action-pill .txk-lap-ring');
      if (!hit) return;
      const readerOpen = document.getElementById('reader-modal')?.classList.contains('open');
      if (!readerOpen || document.getElementById('txk-inline-prose-field')) return;
      const sheet = ensureScrubSheet();
      const opening = sheet.hidden;
      sheet.hidden = !opening;
      if (opening) syncScrubSheet();
    });
  }

  // ==========================================================================
  // 4. STUDIO PRE-PUBLISH READER PREVIEW & AUTOMATIC QA CHECKLIST
  // ==========================================================================
  function openStudioReaderPreview() {
    const title = (document.getElementById('chap-title')?.value || '').trim();
    const part = (document.getElementById('chap-part')?.value || '').trim();
    const num = (document.getElementById('chap-number')?.value || '').trim();
    const content = (document.getElementById('chap-content')?.value || '').trim();
    const words = content ? content.split(/\s+/).length : 0;
    const mins = Math.max(1, Math.round(words / 230));
    const psCount = (content.match(/^PS:/gim) || []).length;

    let modal = document.getElementById('txk-preview-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'txk-preview-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', 'Xem trước chương như độc giả');
      modal.innerHTML = `
        <div class="txk-preview-shell">
          <div class="txk-preview-head">
            <h3>Xem trước như độc giả &amp; Kiểm định trước xuất bản</h3>
            <button type="button" class="icon-button" id="txk-preview-close" aria-label="Đóng xem trước">✕</button>
          </div>
          <div class="txk-preview-qa" id="txk-preview-qa"></div>
          <article class="txk-preview-body" id="txk-preview-body"></article>
        </div>
      `;
      document.body.appendChild(modal);
      modal.querySelector('#txk-preview-close').addEventListener('click', () => { modal.hidden = true; });
      modal.addEventListener('click', e => { if (e.target === modal) modal.hidden = true; });
    }

    const checks = [
      { ok: Boolean(title), label: title ? `Tiêu đề: OK` : 'Thiếu tiêu đề chương' },
      { ok: words >= 50, label: words >= 50 ? `${words.toLocaleString('vi-VN')} từ (~${mins} phút)` : `Bản thảo còn ngắn (${words} từ)` },
      { ok: Boolean(part), label: part ? `Thuộc: ${part}` : 'Chưa gán Phần / Quyển' },
      { ok: true, label: psCount ? `${psCount} ghi chú PS:` : 'Không có PS:' }
    ];

    modal.querySelector('#txk-preview-qa').innerHTML = checks
      .map(c => `<span class="txk-qa-pill" data-ok="${String(c.ok)}">${c.ok ? '✓' : '⚠'} ${escapeHtml(c.label)}</span>`)
      .join('');

    const renderedBody = content
      ? (typeof globalThis.renderLiteraryProseHTML === 'function'
          ? globalThis.renderLiteraryProseHTML(content, [], null, [])
          : content.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join(''))
      : '<p style="text-align:center;opacity:0.65">Chưa có nội dung bản thảo để xem trước.</p>';
    modal.querySelector('#txk-preview-body').innerHTML = `
      <h2>${escapeHtml(num ? `Chương ${num}: ${title || '(Chưa có tiêu đề)'}` : (title || '(Chưa có tiêu đề)'))}</h2>
      ${renderedBody}
    `;
    modal.hidden = false;
  }

  function injectStudioPreviewButton() {
    const submitBtn = document.getElementById('chap-submit-btn');
    if (!submitBtn || document.getElementById('txk-studio-preview-btn')) return;
    const btn = document.createElement('button');
    btn.id = 'txk-studio-preview-btn';
    btn.type = 'button';
    btn.className = 'txk-preview-btn';
    btn.textContent = '👁 Xem như độc giả';
    btn.addEventListener('click', openStudioReaderPreview);
    submitBtn.insertAdjacentElement('beforebegin', btn);
  }

  // Close scrub sheet & preview modal on Escape (capture phase so Studio/Reader stays open)
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const prev = document.getElementById('txk-preview-modal');
    if (prev && !prev.hidden) {
      prev.hidden = true;
      e.stopImmediatePropagation();
      return;
    }
    const scrub = document.getElementById('txk-scrub-sheet');
    if (scrub && !scrub.hidden) {
      scrub.hidden = true;
      e.stopImmediatePropagation();
    }
  }, true);

  function bootV6() {
    if (v6Mounted) return;
    v6Mounted = true;
    renderStreakCard();
    injectTypographyPresets();
    bindScrubTriggerOnLivePill();
    injectStudioPreviewButton();
    const rm = document.getElementById('reader-modal');
    if (rm && typeof MutationObserver === 'function') {
      new MutationObserver(() => {
        if (!rm.classList.contains('open')) {
          const s = document.getElementById('txk-scrub-sheet');
          if (s) s.hidden = true;
        }
      }).observe(rm, { attributes: true, attributeFilter: ['class'] });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootV6, { once: true });
  else bootV6();
})();
