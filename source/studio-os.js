/* ============================================================================
 * TXK STUDIO OS V2.1 — UNIFIED FULL-PAGE CREATIVE OPERATING ENVIRONMENT (#/studio)
 * - Unifies Connected Admin Studio (PUT /catalog + X-TX-Session) and Local
 *   Device Studio (IndexedDB Atelier) into ONE shared visual shell while
 *   strictly preserving separate persistence and authentication boundaries.
 * - Provides genuine full-pane workspaces for Dashboard, Works, Chapters,
 *   Writing + Live Proof (2-pane with single-row toolbar & contextual audio
 *   drawer), Word Import, Audio Studio (Phòng âm thanh), Media Library
 *   (Kho tệp — inline, no legacy small modal), Publications, Sync & Versions
 *   (Đồng bộ), Backup & Integrity (Sao lưu), and Settings.
 * ========================================================================== */

const STUDIO_OS_SECTIONS = [
    'dashboard', 'works', 'chapters', 'write', 'word',
    'audio', 'media', 'publish', 'sync', 'backup', 'settings'
];

const LEGACY_TAB_TO_SECTION = {
    manage: 'chapters',
    word: 'word',
    chapter: 'write',
    story: 'works',
    sync: 'sync',
    backup: 'backup'
};

const SECTION_TO_CONNECTED_TAB = {
    chapters: 'manage',
    word: 'word',
    write: 'chapter',
    works: 'story',
    sync: 'sync',
    backup: 'backup'
};

const SECTION_TO_ATELIER_PANE = {
    chapters: 'manage',
    write: 'draft',
    word: 'draft',
    works: 'work',
    sync: 'sync',
    backup: 'backup'
};

function parseStudioRoute(hash = location.hash) {
    const raw = String(hash || '').trim();
    if (!/^#\/studio(?:\/|$)/i.test(raw)) return null;
    const parts = raw.replace(/^#\/studio\/?/i, '').split('/').filter(Boolean).map(s => s.toLowerCase());
    let forceLocal = false;
    if (parts[0] === 'local') {
        forceLocal = true;
        parts.shift();
    }
    const candidate = parts[0] || 'dashboard';
    const mapped = LEGACY_TAB_TO_SECTION[candidate] || candidate;
    const section = STUDIO_OS_SECTIONS.includes(mapped) ? mapped : 'dashboard';
    return { active: true, forceLocal, section };
}
globalThis.parseStudioRoute = parseStudioRoute;

(function initStudioOSModule() {
    if (typeof document === 'undefined' || typeof byId !== 'function') return;

    let studioOSActive = false;
    let studioOSMode = 'local'; // 'connected' | 'local'
    let studioOSSection = 'dashboard';
    let savedPageScrollY = 0;
    let suppressHashSync = false;
    let splitPreviewEnabled = Boolean(readLocal('txk_studio_split_preview', true));
    let sidebarCollapsed = false; // Fresh session starts expanded; explicit toggle still works.
    let studioEditorFontPx = Math.max(16, Math.min(26, Number(readLocal('txk_studio_editor_px', 19)) || 19));
    let pendingInspectedBackupFile = null;
    let backupInspectionSequence = 0;

    const origOpenLocalStudio = globalThis.openLocalStudio || openLocalStudio;
    const origSwitchStudioTab = globalThis.switchStudioTab || switchStudioTab;
    const origCloseModal = globalThis.closeModal || closeModal;

    globalThis.isStudioOSActive = () => studioOSActive;
    globalThis.getStudioOSMode = () => studioOSMode;
    globalThis.getStudioOSSection = () => studioOSSection;

    function canUseConnectedAdmin() {
        return Boolean(
            typeof SITE_LIBRARY_API !== 'undefined' && SITE_LIBRARY_API &&
            !privateLibrary &&
            navigator.onLine &&
            typeof isAdminUser === 'function' && isAdminUser()
        );
    }

    function canAttemptAdminLogin() {
        return Boolean(typeof SITE_LIBRARY_API !== 'undefined' && SITE_LIBRARY_API && !privateLibrary);
    }

    function buildStudioHash(mode, section) {
        const cleanSection = STUDIO_OS_SECTIONS.includes(section) ? section : 'dashboard';
        if (mode === 'local' && canUseConnectedAdmin()) {
            return `#/studio/local/${cleanSection}`;
        }
        return cleanSection === 'dashboard' ? '#/studio' : `#/studio/${cleanSection}`;
    }

    function updateUrlHash(targetHash, replace = false) {
        if (location.hash === targetHash) return;
        suppressHashSync = true;
        try {
            if (replace) history.replaceState(null, '', targetHash);
            else history.pushState(null, '', targetHash);
        } catch {
            location.hash = targetHash;
        } finally {
            setTimeout(() => { suppressHashSync = false; }, 0);
        }
    }

    function clearStudioHash() {
        if (!/^#\/studio/i.test(location.hash)) return;
        suppressHashSync = true;
        try {
            history.pushState(null, '', location.pathname + location.search);
        } catch {
            location.hash = '';
        } finally {
            setTimeout(() => { suppressHashSync = false; }, 0);
        }
    }

    async function computeRealStudioMetrics() {
        const works = Array.isArray(stories) ? stories : [];
        let chapterCount = 0;
        let wordCount = 0;
        let audioChapterCount = 0;
        let cueCount = 0;
        let formatRangeCount = 0;
        for (const work of works) {
            for (const ch of (work.chapters || [])) {
                chapterCount++;
                wordCount += chapterDuration(ch).words;
                if (studioChapterHasAudio(ch)) audioChapterCount++;
                cueCount += Array.isArray(ch.musicCues) ? ch.musicCues.length : 0;
                formatRangeCount += Array.isArray(ch.formats) ? ch.formats.length : 0;
            }
        }
        let localDrafts = [];
        try {
            localDrafts = (await idbGet('thanhxuanky_atelier_v1')) || [];
        } catch {}
        const activeDrafts = Array.isArray(localDrafts) ? localDrafts.filter(d => !d.archived) : [];
        const revision = sharedCatalog?.revision ?? null;
        return {
            workCount: works.length,
            chapterCount,
            wordCount,
            audioChapterCount,
            cueCount,
            formatRangeCount,
            localDraftCount: activeDrafts.length,
            totalDraftRecords: Array.isArray(localDrafts) ? localDrafts.length : 0,
            revision
        };
    }

    function navItemsMarkup(mode) {
        const items = [
            ['dashboard', 'i-mark', 'Tổng quan'],
            ['works', 'i-book', 'Tác phẩm'],
            ['chapters', 'i-list', 'Chương & Mục lục'],
            ['write', 'i-studio', 'Soạn thảo'],
            ['word', 'i-file', 'Nhập Word'],
            ['audio', 'i-music', 'Phòng âm thanh'],
            ['media', 'i-image', 'Kho tệp'],
            ['publish', 'i-library', 'Ấn phẩm'],
            ['sync', 'i-sync', 'Đồng bộ'],
            ['backup', 'i-download', 'Sao lưu'],
            ['settings', 'i-type', 'Thiết lập']
        ];
        return items.map(([id, icon, label]) => `
            <button type="button" class="studio-os-nav-btn" data-os-section="${id}" data-os-mode="${mode}" aria-pressed="${studioOSSection === id}" title="${label}">
                <svg class="icon studio-tab-art" aria-hidden="true"><use href="#${icon}"/></svg>
                <span>${label}</span>
            </button>
        `).join('');
    }

    function topbarMarkup(mode) {
        const isConnected = mode === 'connected';
        const badgeClass = isConnected ? 'is-connected' : 'is-local';
        const badgeText = isConnected ? 'Quản trị · Kết nối' : 'Cục bộ';
        return `
            <div class="studio-os-topbar-left">
                <button type="button" class="studio-os-exit" onclick="exitStudioOS()" aria-label="Không gian đọc" title="Trở về Không gian đọc (Esc)">
                    <svg class="icon" aria-hidden="true"><use href="#i-back"/></svg>
                    <span>Không gian đọc</span>
                </button>
                <button type="button" class="studio-os-collapse-btn" onclick="toggleStudioSidebar()" aria-label="Thu gọn / Mở rộng thanh bên (Ctrl+\\)" title="Thu gọn thanh bên (Ctrl+\\)">
                    <svg class="icon" aria-hidden="true"><use href="#i-list"/></svg>
                </button>
                <div class="studio-os-identity">
                    <span class="studio-os-title">Studio <em>OS</em></span>
                    <span class="studio-os-mode-pill ${badgeClass}" data-os-badge>${badgeText}</span>
                </div>
            </div>
            <div class="studio-os-topbar-right">
                <button type="button" class="studio-os-split-btn" data-os-split-toggle aria-pressed="${splitPreviewEnabled}" onclick="toggleStudioSplitPreview()">
                    <svg class="icon" aria-hidden="true"><use href="#i-book"/></svg>
                    <span>Bản in sống</span>
                </button>
                <button type="button" class="studio-os-mode-switch" data-os-mode-switch onclick="switchStudioOSMode()"></button>
                <button type="button" class="studio-os-cmd-btn" onclick="openCommandPalette()" aria-label="Điều hướng nhanh" title="Điều hướng nhanh (Ctrl+K)">
                    <svg class="icon" aria-hidden="true"><use href="#i-search"/></svg>
                    <span>Lệnh · Ctrl K</span>
                </button>
            </div>
        `;
    }

    function createStudioPanel(id, label) {
        const sec = document.createElement('section');
        sec.id = id;
        sec.className = 'studio-os-panel hidden';
        sec.setAttribute('aria-label', label);
        return sec;
    }

    function dockConnectedAudioFields(target) {
        const form = byId('form-add-chapter');
        const fields = byId('studio-chapter-audio-fields');
        if (!fields || !form) return;
        if (target === 'audio') {
            const slot = byId('studio-os-audio-mount');
            if (slot && fields.parentElement !== slot) {
                fields.classList.add('is-fullpane-audio');
                slot.append(fields);
            }
        } else {
            fields.classList.remove('is-fullpane-audio');
            const drawer = byId('studio-write-audio-drawer');
            if (drawer && fields.parentElement !== drawer) {
                drawer.append(fields);
            }
        }
    }

    function dockLocalAudioFields(target) {
        const details = byId('atelier-audio-fields');
        if (!details) return;
        if (target === 'audio') {
            const slot = byId('atelier-os-audio-mount');
            if (slot && details.parentElement !== slot) {
                details.open = true;
                details.classList.add('is-fullpane-audio');
                slot.append(details);
            }
        } else {
            details.classList.remove('is-fullpane-audio');
            const fieldsWrap = byId('atelier-chapter-fields');
            if (fieldsWrap && details.parentElement !== fieldsWrap) {
                fieldsWrap.append(details);
            }
        }
    }

    function ensureConnectedStudioChrome() {
        const modal = byId('studio-modal');
        if (!modal || modal.dataset.studioOsUpgraded === 'true') return;
        modal.dataset.studioOsUpgraded = 'true';
        modal.classList.add('studio-os-host');

        const bar = modal.querySelector('.studio-bar');
        if (bar) {
            bar.classList.add('studio-os-topbar');
            bar.dataset.optic = 'clear';
            bar.innerHTML = topbarMarkup('connected');
        }

        const rail = modal.querySelector('.tx-studio-rail');
        if (rail) {
            const osNav = document.createElement('nav');
            osNav.className = 'studio-os-nav';
            osNav.setAttribute('aria-label', 'Phân hệ Studio OS');
            osNav.innerHTML = navItemsMarkup('connected');
            const legacyTabs = rail.querySelector('.studio-tabs');
            if (legacyTabs) legacyTabs.classList.add('studio-legacy-tabs-hidden');
            rail.prepend(osNav);
        }

        const body = modal.querySelector('.studio-body');
        if (body) {
            body.prepend(createStudioPanel('studio-os-dashboard', 'Tổng quan Studio'));
            body.append(
                createStudioPanel('studio-os-audio', 'Phòng Âm thanh & Mốc nhạc'),
                createStudioPanel('studio-os-media', 'Kho tệp phương tiện'),
                createStudioPanel('studio-os-publish', 'Phòng Ấn phẩm'),
                createStudioPanel('studio-os-settings', 'Thiết lập Studio')
            );

            // Spacious 50/50 Live Split Manuscript Preview beside #chap-content
            const chapPaper = modal.querySelector('.tx-writing-paper') || byId('chap-content')?.parentElement;
            if (chapPaper && !byId('studio-os-live-pane')) {
                const splitWrap = document.createElement('div');
                splitWrap.id = 'studio-os-editor-split';
                splitWrap.className = 'studio-os-editor-split';
                const textarea = byId('chap-content');
                textarea.before(splitWrap);
                const leftCol = document.createElement('div');
                leftCol.className = 'studio-os-editor-col';
                leftCol.append(textarea);
                const livePane = document.createElement('aside');
                livePane.id = 'studio-os-live-pane';
                livePane.className = 'studio-os-live-pane';
                livePane.setAttribute('aria-label', 'Xem trước bản in văn học');
                livePane.innerHTML = '<header class="studio-os-live-head"><span>Bản in sống · Sương Mai</span><small id="studio-os-live-meta"></small></header><div id="studio-os-live-body" class="reader-body studio-os-live-body"></div>';
                splitWrap.append(leftCol, livePane);
                textarea.addEventListener('input', scheduleStudioLivePreview);
                byId('chap-title')?.addEventListener('input', scheduleStudioLivePreview);
            }
        }

        const win = modal.querySelector('.studio-window');
        if (win && !win.querySelector('.studio-os-statusbar')) {
            const status = document.createElement('footer');
            status.className = 'studio-os-statusbar';
            status.innerHTML = '<span id="studio-os-status-mode">Chế độ Kết nối · Quản trị viên (PUT /catalog)</span><span id="studio-os-status-metrics"></span><span id="studio-os-status-route">#/studio</span>';
            win.append(status);
        }

        modal.addEventListener('click', onStudioNavClick);
        if (typeof globalThis.txkEnhanceLiveIcons === 'function') globalThis.txkEnhanceLiveIcons(modal);
    }

    // Unify Local Studio into the EXACT same .tx-studio-workspace shell while keeping IndexedDB isolation!
    function ensureLocalStudioChrome() {
        const modal = byId('local-studio-modal');
        if (!modal || modal.dataset.studioOsUpgraded === 'true') return;
        modal.dataset.studioOsUpgraded = 'true';
        modal.classList.add('studio-os-host');

        const atelier = modal.querySelector('.atelier');
        const head = modal.querySelector('.atelier-head');
        if (head) {
            head.classList.add('studio-os-topbar');
            head.dataset.optic = 'clear';
            head.innerHTML = topbarMarkup('local');
        }

        const hotbar = modal.querySelector('.atelier-hotbar');
        if (hotbar) hotbar.classList.add('studio-legacy-tabs-hidden');

        const grid = modal.querySelector('.atelier-grid');
        if (atelier && grid && !modal.querySelector('.tx-studio-workspace')) {
            const workspace = document.createElement('div');
            workspace.className = 'tx-studio-workspace';

            const rail = document.createElement('aside');
            rail.className = 'tx-studio-rail';
            const osNav = document.createElement('nav');
            osNav.className = 'studio-os-nav';
            osNav.setAttribute('aria-label', 'Phân hệ Studio Cục bộ');
            osNav.innerHTML = navItemsMarkup('local');
            rail.append(osNav);

            const body = document.createElement('div');
            body.id = 'atelier-os-body';
            body.className = 'studio-body font-ui';

            body.append(
                createStudioPanel('atelier-os-dashboard', 'Tổng quan Studio Cục bộ'),
                grid,
                createStudioPanel('atelier-os-audio', 'Phòng Âm thanh Bản nháp'),
                createStudioPanel('atelier-os-media', 'Kho tệp phương tiện'),
                createStudioPanel('atelier-os-publish', 'Phòng Ấn phẩm (Xem trước)'),
                createStudioPanel('atelier-os-sync', 'Đồng bộ & Lịch sử phiên bản Cục bộ'),
                createStudioPanel('atelier-os-backup', 'Sao lưu & Xuất bản thảo Cục bộ'),
                createStudioPanel('atelier-os-settings', 'Thiết lập Studio')
            );

            workspace.append(rail, body);
            grid.replaceWith && atelier.append(workspace);
            // Ensure workspace sits right after topbar
            head?.after(workspace);
            workspace.querySelector('#atelier-os-body').insertBefore(grid, byId('atelier-os-audio'));
        }

        const manuscript = modal.querySelector('.atelier-manuscript');
        const bodyField = byId('atelier-body');
        if (manuscript && bodyField && !byId('atelier-os-live-pane')) {
            const toolbar = manuscript.querySelector('.atelier-toolbar');
            if (toolbar) toolbar.classList.add('tx-single-toolbar');
            const splitWrap = document.createElement('div');
            splitWrap.id = 'atelier-os-editor-split';
            splitWrap.className = 'studio-os-editor-split';
            bodyField.before(splitWrap);
            const leftCol = document.createElement('div');
            leftCol.className = 'studio-os-editor-col';
            leftCol.append(bodyField, byId('atelier-proof'));
            const livePane = document.createElement('aside');
            livePane.id = 'atelier-os-live-pane';
            livePane.className = 'studio-os-live-pane';
            livePane.setAttribute('aria-label', 'Xem trước bản nháp');
            livePane.innerHTML = '<header class="studio-os-live-head"><span>Bản in sống · Bản nháp thiết bị</span><small id="atelier-os-live-meta"></small></header><div id="atelier-os-live-body" class="reader-body studio-os-live-body"></div>';
            splitWrap.append(leftCol, livePane);
            bodyField.addEventListener('input', scheduleStudioLivePreview);
            byId('atelier-name')?.addEventListener('input', scheduleStudioLivePreview);
        }

        if (atelier && !atelier.querySelector('.studio-os-statusbar')) {
            const status = document.createElement('footer');
            status.className = 'studio-os-statusbar';
            status.innerHTML = '<span id="atelier-os-status-mode">Studio Cục bộ · Ranh giới dữ liệu độc lập (IndexedDB · không ghi đè máy chủ)</span><span id="atelier-os-status-metrics"></span><span id="atelier-os-status-route">#/studio</span>';
            atelier.append(status);
        }

        modal.addEventListener('click', onStudioNavClick);
        if (typeof globalThis.txkEnhanceLiveIcons === 'function') globalThis.txkEnhanceLiveIcons(modal);
    }

    function onStudioNavClick(event) {
        const btn = event.target.closest('[data-os-section]');
        if (!btn) return;
        const section = btn.dataset.osSection;
        navigateStudioOS(section, { forceLocal: studioOSMode === 'local' });
    }

    async function renderStudioDashboard(targetId, mode) {
        const box = byId(targetId);
        if (!box) return;
        const m = await computeRealStudioMetrics();
        const isConnected = mode === 'connected';
        const syncText = isConnected
            ? (catalogConnected ? `Đã đồng bộ máy chủ${m.revision !== null ? ' · Revision ' + m.revision : ''}` : (sharedSyncError || 'Đang dùng bản đệm thư viện'))
            : (privateLibrary ? 'Thư viện cá nhân ngoại tuyến (Chỉ đọc nguồn · Bản nháp lưu riêng trên thiết bị)' : 'Chế độ Bản nháp Thiết bị (IndexedDB cục bộ · Không tự động hợp nhất lên máy chủ)');

        box.innerHTML = `
            <div class="studio-os-dash-hero">
                <div>
                    <p class="studio-os-eyebrow">${isConnected ? 'Hệ điều hành Xuất bản · Quản trị viên' : 'Không gian Sáng tác Cục bộ · Thiết bị này'}</p>
                    <h2>Bảng điều phối <em>Thanh Xuân Ký</em></h2>
                    <p class="studio-os-dash-sync">${escapeHTML(syncText)}</p>
                </div>
                <div class="studio-os-dash-cta">
                    ${isConnected
                        ? `<button type="button" class="primary-button" onclick="navigateStudioOS('write')"><img class="sculpture" src="${txAsset('assets/art/write.webp')}" width="24" height="24" alt=""><span>Soạn chương mới</span></button>
                           <button type="button" class="secondary-button" onclick="navigateStudioOS('word')"><span>Nhập bản thảo Word</span></button>`
                        : `<button type="button" class="primary-button" onclick="navigateStudioOS('write',{forceLocal:true})"><img class="sculpture" src="${txAsset('assets/art/write.webp')}" width="24" height="24" alt=""><span>Viết bản nháp</span></button>
                           ${canAttemptAdminLogin() && !isAdminUser() ? `<button type="button" class="secondary-button" onclick="openAccountModal(true)"><span>Đăng nhập Quản trị</span></button>` : ''}`
                    }
                </div>
            </div>
            <div class="studio-os-metrics-grid" aria-label="Số liệu thư viện thực tế">
                <article class="studio-os-metric-card">
                    <span>Tác phẩm hiện hữu</span>
                    <strong>${wholeNumber.format(m.workCount)}</strong>
                    <small>Trong danh mục đang mở</small>
                </article>
                <article class="studio-os-metric-card">
                    <span>Chương &amp; bài viết</span>
                    <strong>${wholeNumber.format(m.chapterCount)}</strong>
                    <small>${wholeNumber.format(m.wordCount)} từ văn học</small>
                </article>
                <article class="studio-os-metric-card">
                    <span>Âm thanh &amp; Mốc nhạc</span>
                    <strong>${wholeNumber.format(m.audioChapterCount)}</strong>
                    <small>chương có nhạc · ${wholeNumber.format(m.cueCount)} mốc đoạn văn</small>
                </article>
                <article class="studio-os-metric-card">
                    <span>Định dạng &amp; Bản nháp máy</span>
                    <strong>${wholeNumber.format(m.formatRangeCount)}</strong>
                    <small>vùng định dạng · ${wholeNumber.format(m.localDraftCount)} bản nháp cục bộ</small>
                </article>
            </div>
            <div class="studio-os-quick-grid">
                <button type="button" class="studio-os-quick-card" onclick="navigateStudioOS('write',{forceLocal:${!isConnected}})"><img class="sculpture" src="${txAsset('assets/art/write.webp')}" width="38" height="38" alt=""><div><strong>Soạn thảo &amp; Bản in sống</strong><span>Bàn viết hai cột song song với thanh định dạng một hàng gọn sạch</span></div></button>
                <button type="button" class="studio-os-quick-card" onclick="navigateStudioOS('audio',{forceLocal:${!isConnected}})"><img class="sculpture" src="${txAsset('assets/art/music.webp')}" width="38" height="38" alt=""><div><strong>Phòng Âm thanh &amp; Cue Timeline</strong><span>Gắn MP3/URL, chọn đoạn neo trực tiếp và điều phối âm lượng · fade</span></div></button>
                <button type="button" class="studio-os-quick-card" onclick="navigateStudioOS('media',{forceLocal:${!isConnected}})"><img class="sculpture" src="${txAsset('assets/art/photo.webp')}" width="38" height="38" alt=""><div><strong>Kho tệp Phương tiện</strong><span>Quản lý ảnh bìa, bản thu âm thanh và dung lượng IndexedDB toàn màn hình</span></div></button>
                <button type="button" class="studio-os-quick-card" onclick="navigateStudioOS('backup',{forceLocal:${!isConnected}})"><img class="sculpture" src="${txAsset('assets/art/saved.webp')}" width="38" height="38" alt=""><div><strong>Sao lưu &amp; Toàn vẹn JSON</strong><span>Kiểm định cấu trúc bản sao lưu trước khi khôi phục an toàn</span></div></button>
            </div>
        `;
    }

    // =========================================================================
    // FULL-PANE AUDIO STUDIO (#/studio/audio & #/studio/local/audio)
    // =========================================================================
    function loadChapterIntoConnectedAudioStudio(storyId, chapIdx) {
        if (!isAdminUser()) return;
        const story = storyById(storyId) || stories[0];
        if (!story) return;
        const idx = Number.isInteger(chapIdx) && story.chapters[chapIdx] ? chapIdx : 0;
        const chapter = story.chapters[idx];
        if (!chapter) return;

        if (tx8Dirty) { tx8SaveRecovery(); tx8Dirty = false; }
        closeStudioMusicPreviews();
        editingChapterSnapshot = JSON.stringify(chapter);
        byId('chap-story-select').value = story.id;
        byId('chap-story-select').disabled = true;
        byId('editing-chapter-id').value = chapter.id;
        byId('edit-chapter-banner').classList.remove('hidden');
        byId('chap-submit-btn').textContent = 'Lưu chương';
        byId('chap-number').value = Number.isSafeInteger(chapter.sourceNumber) ? chapter.sourceNumber : chapter.number;
        byId('chap-date').value = chapter.date || getTodayISO();
        byId('chap-title').value = chapter.title;
        byId('chap-part').value = chapter.part || '';
        byId('chap-note').value = chapter.note || '';
        byId('chap-soundtrack-title').value = chapter.soundtrackTitle || chapter.soundtrack?.title || '';
        byId('chap-soundtrack-url').value = chapter.soundtrackUrl || chapter.soundtrack?.url || '';
        byId('chap-content').value = chapter.content;
        txLoadChapterEditor(chapter);
        identifyStudioTrack('chap', false);
        updateWordCount();
    }

    function renderAudioParagraphPicker(paragraphs, onPickAttr) {
        if (!paragraphs.length) {
            return '<p class="studio-os-note">Chương chưa có đoạn văn để chọn câu neo.</p>';
        }
        return paragraphs.slice(0, 40).map((p, idx) => {
            const clean = p.trim();
            const anchor = clean.slice(0, 110);
            return `<button type="button" class="studio-audio-para-btn" data-anchor-snippet="${escapeHTML(anchor)}" ${onPickAttr}>
                <span class="studio-audio-para-no">Đoạn ${idx + 1}</span>
                <span>${escapeHTML(displayExcerpt(clean, 150))}</span>
            </button>`;
        }).join('');
    }

    function renderConnectedAudioStudio(preselectStoryId = null) {
        const box = byId('studio-os-audio');
        if (!box) return;
        dockConnectedAudioFields('write');
        const currentEditId = byId('editing-chapter-id')?.value || '';
        let activeStory = storyById(preselectStoryId) || storyById(byId('chap-story-select')?.value) || stories[0];
        let activeChapIdx = activeStory ? chapterIndexById(activeStory, currentEditId) : -1;
        if (activeStory && activeChapIdx < 0 && activeStory.chapters.length) {
            activeChapIdx = 0;
            loadChapterIntoConnectedAudioStudio(activeStory.id, 0);
        }
        const activeChapter = activeStory?.chapters[activeChapIdx] || null;
        if (!activeChapter) {
            box.innerHTML = `<header class="studio-os-section-head"><h2>Phòng âm thanh</h2></header>
                <div class="studio-empty-state"><strong>Chưa có chương để phối âm</strong>
                <p>Soạn và lưu một chương để gắn bản nhạc hoặc đặt mốc theo đoạn văn.</p>
                <button class="ocean-btn" type="button" onclick="navigateStudioOS('write')">Mở bàn viết</button></div>`;
            return;
        }
        const paragraphs = (byId('chap-content')?.value || activeChapter?.content || '')
            .split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);

        box.innerHTML = `
            <header class="studio-os-section-head studio-audio-head">
                <div>
                    <p class="studio-os-eyebrow">TXK Spatial Audio Authoring</p>
                    <h2>Phòng Âm thanh &amp; Trục Mốc Nhạc</h2>
                </div>
                <div class="manage-actions">
                    <button type="button" class="studio-quiet" onclick="navigateStudioOS('media')">Kho tệp âm thanh</button>
                    <button type="button" class="ocean-btn" onclick="saveConnectedAudioStudio(this)" ${activeChapter ? '' : 'disabled'}>Lưu âm thanh chương</button>
                </div>
            </header>
            <div class="studio-audio-selector-bar">
                <label class="studio-field">
                    <span>Tác phẩm</span>
                    <select id="studio-audio-story-select" onchange="selectConnectedAudioTarget(this.value, 0)">
                        ${stories.map(s => `<option value="${escapeHTML(s.id)}" ${s.id === activeStory?.id ? 'selected' : ''}>${escapeHTML(s.title)}</option>`).join('')}
                    </select>
                </label>
                <label class="studio-field">
                    <span>Chương đang phối âm</span>
                    <select id="studio-audio-chap-select" onchange="selectConnectedAudioTarget(byId('studio-audio-story-select').value, Number(this.value))">
                        ${(activeStory?.chapters || []).map((c, idx) => `<option value="${idx}" ${idx === activeChapIdx ? 'selected' : ''}>${escapeHTML(chapterLabel(c) + ' · ' + c.title)}${studioChapterHasAudio(c) ? ' ♫' : ''}</option>`).join('')}
                    </select>
                </label>
                <div class="studio-field">
                    <span>Không gian sóng nền</span>
                    <button type="button" class="secondary-button" onclick="toggleOceanAudio()">
                        <img class="sculpture" src="${txAsset('assets/art/wave.webp')}" width="20" height="20" alt="">
                        <span>Nghe thử cùng Tiếng sóng</span>
                    </button>
                </div>
            </div>
            <div class="studio-audio-workbench">
                <div class="studio-audio-main-col">
                    ${!studioChapterHasAudio(activeChapter) ? `<div class="studio-empty-state">
                        <strong>Chương này chưa có nhạc</strong>
                        <p>Thêm tệp trực tiếp hoặc chọn tệp đã lưu trên thiết bị.</p>
                        <div class="manage-actions"><button type="button" class="ocean-btn" onclick="byId('tx-chap-audio').click()">Chọn tệp âm thanh</button>
                        <button type="button" class="studio-quiet" onclick="openStudioMedia('audio','tx-chap-audio')">Chọn từ kho</button></div>
                        </div>` : ''}
                    <div id="studio-os-audio-mount"></div>
                </div>
                <aside class="studio-audio-anchor-col" aria-label="Chọn đoạn văn neo mốc nhạc">
                    <h3>Chọn nhanh câu neo từ bản thảo</h3>
                    <p class="reading-meta">Chạm vào một đoạn văn bên dưới để tạo mốc nhạc tự động khớp nguyên văn câu mở đầu đoạn.</p>
                    <div class="studio-audio-para-list" id="studio-audio-para-list">
                        ${renderAudioParagraphPicker(paragraphs, 'onclick="addConnectedCueFromSnippet(this.dataset.anchorSnippet)"')}
                    </div>
                </aside>
            </div>
        `;
        dockConnectedAudioFields('audio');
        if (typeof txRenderCueEditor === 'function') txRenderCueEditor();
        if (typeof updateChapterAudioPayload === 'function') updateChapterAudioPayload();
    }

    globalThis.selectConnectedAudioTarget = function selectConnectedAudioTarget(storyId, chapIdx) {
        loadChapterIntoConnectedAudioStudio(storyId, Number(chapIdx) || 0);
        renderConnectedAudioStudio(storyId);
    };

    globalThis.addConnectedCueFromSnippet = function addConnectedCueFromSnippet(snippet) {
        if (!snippet) return;
        txCueDraft = txReadCues();
        txCueDraft.push({ id: newId('cue'), anchor: snippet, title: `Mốc đoạn ${txCueDraft.length + 1}`, url: '', mode: 'auto', volume: 0.65, start: 0, duration: 0, fadeIn: 0.4, fadeOut: 0.6 });
        txRenderCueEditor();
        tx8MarkDirty();
        showToast('Đã gắn câu neo vào trục mốc nhạc.', 'success');
    };

    globalThis.saveConnectedAudioStudio = async function saveConnectedAudioStudio(button) {
        if (button.disabled || !byId('editing-chapter-id').value) return;
        button.disabled = true;
        button.setAttribute('aria-busy', 'true');
        try {
            await handleSaveChapter({ preventDefault() {} }, { keepEditor: true });
        } finally {
            button.disabled = false;
            button.removeAttribute('aria-busy');
        }
    };

    function renderLocalAudioStudio() {
        const box = byId('atelier-os-audio');
        if (!box) return;
        box.classList.remove('hidden');
        box.hidden = false;
        dockLocalAudioFields('write');
        const draft = typeof atelierDraft !== 'undefined' ? atelierDraft : null;
        if (!draft) {
            box.innerHTML = `<header class="studio-os-section-head"><h2>Phòng âm thanh bản nháp</h2></header>
                <div class="studio-empty-state"><strong>Chưa mở bản nháp</strong>
                <p>Tạo hoặc chọn bản nháp trước khi gắn nhạc trên thiết bị.</p>
                <button type="button" class="ocean-btn" onclick="navigateStudioOS('write',{forceLocal:true})">Mở bàn viết</button></div>`;
            return;
        }
        const bodyText = byId('atelier-body')?.value || draft.body || '';
        const paragraphs = bodyText.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
        const cues = draft?.meta?.cues || [];
        const len = Math.max(1, bodyText.length);

        const timelinePins = cues.length
            ? cues.map((c, i) => {
                const idx = c.anchor ? bodyText.indexOf(c.anchor) : -1;
                const pct = idx >= 0 ? Math.max(3, Math.min(97, Math.round((idx / len) * 100))) : Math.min(95, 10 + i * 18);
                return `<span class="tx-cue-pin${idx >= 0 ? '' : ' is-unanchored'}"><span class="tx-cue-pin-dot">${i + 1}</span><span>${escapeHTML(c.title || 'Mốc ' + (i + 1))} <small>(${pct}%)</small></span></span>`;
            }).join('')
            : '<p class="tx-cue-timeline-empty">Chưa có mốc nhạc trong bản nháp này. Chọn một đoạn văn bên phải hoặc bấm “Thêm mốc đoạn văn”.</p>';

        box.innerHTML = `
            <header class="studio-os-section-head studio-audio-head">
                <div>
                    <p class="studio-os-eyebrow">Local Atelier Audio · Thiết bị này</p>
                    <h2>Phòng Âm thanh Bản nháp · <em>${escapeHTML(draft?.title || 'Bản nháp chưa đặt tên')}</em></h2>
                </div>
                <div class="manage-actions">
                    <button type="button" class="studio-quiet" onclick="navigateStudioOS('media',{forceLocal:true})">Kho tệp</button>
                    <button type="button" class="primary-button" onclick="saveLocalAudioStudio()" ${draft ? '' : 'disabled'}>Lưu âm thanh bản nháp</button>
                </div>
            </header>
            <div class="tx-cue-timeline">
                <div class="tx-cue-timeline-head"><span>Trục âm thanh bản nháp (0% → 100%)</span><span>${cues.length} mốc</span></div>
                <div class="tx-cue-track">${cues.length ? '<span class="tx-cue-rail"></span>' : ''}${timelinePins}</div>
            </div>
            <div class="studio-audio-workbench">
                <div id="atelier-os-audio-mount" class="studio-audio-main-col"></div>
                <aside class="studio-audio-anchor-col" aria-label="Chọn đoạn văn neo mốc nhạc bản nháp">
                    <h3>Chọn nhanh câu neo từ bản nháp</h3>
                    <p class="reading-meta">Chạm vào đoạn văn để gắn mốc nhạc cho bản nháp cục bộ.</p>
                    <div class="studio-audio-para-list">
                        ${renderAudioParagraphPicker(paragraphs, 'onclick="addLocalCueFromSnippet(this.dataset.anchorSnippet)"')}
                    </div>
                </aside>
            </div>
        `;
        dockLocalAudioFields('audio');
    }

    globalThis.addLocalCueFromSnippet = function addLocalCueFromSnippet(snippet) {
        if (!snippet || typeof atelierDraft === 'undefined' || !atelierDraft) return;
        atelierDraft.meta.cues.push({
            id: newId('cue'),
            title: `Mốc ${atelierDraft.meta.cues.length + 1}`,
            anchor: snippet,
            url: '',
            mode: 'auto',
            volume: 0.65,
            start: 0,
            duration: 0
        });
        drawAtelierCues();
        markAtelier();
        renderLocalAudioStudio();
        showToast('Đã thêm mốc nhạc vào bản nháp thiết bị.', 'success');
    };

    globalThis.saveLocalAudioStudio = async function saveLocalAudioStudio() {
        if (!atelierDraft) return;
        markAtelier();
        if (await flushAtelier()) showToast('Đã lưu âm thanh bản nháp trên thiết bị.', 'success');
        else showToast('Chưa lưu được âm thanh bản nháp. Hãy thử lại hoặc tải bản sao lưu.', 'warning');
    };

    // =========================================================================
    // FULL-PANE MEDIA LIBRARY (#/studio/media & #/studio/local/media)
    // =========================================================================
    function renderMediaWorkspace(targetId) {
        const box = byId(targetId);
        if (!box) return;
        if (!box.querySelector('.studio-os-media-shell')) {
            box.innerHTML = `<div class="studio-os-media-shell"></div>`;
        }
        const shell = box.querySelector('.studio-os-media-shell');
        if (typeof globalThis.mountStudioMediaInline === 'function') {
            globalThis.mountStudioMediaInline(shell);
        }
    }

    globalThis.restoreInlineMediaIfNeeded = function restoreInlineMediaIfNeeded() {
        if (!studioOSActive || studioOSSection !== 'media') return;
        renderMediaWorkspace(studioOSMode === 'connected' ? 'studio-os-media' : 'atelier-os-media');
    };

    // =========================================================================
    // FULL-PANE SYNC & VERSIONS (#/studio/sync & #/studio/local/sync)
    // =========================================================================
    async function renderConnectedSyncWorkspace() {
        renderSharedSyncState();
        const box = byId('studio-os-sync-body');
        if (!box) return;
        const rev = sharedCatalog?.revision ?? null;
        let payloadBytes = 0;
        try { payloadBytes = JSON.stringify(stories).length; } catch {}
        const recLatest = await idbGet('txk_chapter_recovery_v8').catch(() => null);
        const recHist = (await idbGet('txk_chapter_recovery_v8_history').catch(() => [])) || [];
        const manualDraft = await idbGet('txk_chapter_draft_v5').catch(() => null);
        const snapshots = [recLatest, ...recHist].filter(Boolean);

        const snapRows = snapshots.length ? snapshots.map((item, idx) => {
            const title = item.fields?.['chap-title'] || 'Chương chưa đặt tên';
            const work = storyById(item.fields?.['chap-story-select'])?.title || 'Tác phẩm';
            const words = countWords(item.fields?.['chap-content'] || '');
            const when = item.at ? new Date(item.at).toLocaleString('vi-VN') : 'Gần đây';
            return `<div class="studio-sync-version-row">
                <div>
                    <strong>${escapeHTML(title)}</strong>
                    <small>${escapeHTML(work)} · ${wholeNumber.format(words)} từ · Lưu lúc ${escapeHTML(when)}</small>
                </div>
                <button type="button" class="secondary-button" onclick="recoverStudioSnapshotIndex(${idx})">Mở trong Soạn thảo</button>
            </div>`;
        }).join('') : '<p class="reading-meta">Chưa có phiên phục hồi tự động nào trên thiết bị này.</p>';

        box.innerHTML = `
            <div class="studio-os-metrics-grid">
                <article class="studio-os-metric-card">
                    <span>Trạng thái Máy chủ</span>
                    <strong>${catalogConnected ? 'Trực tuyến' : 'Đệm cục bộ'}</strong>
                    <small>${escapeHTML(SITE_LIBRARY_API || 'Chưa cấu hình API')}</small>
                </article>
                <article class="studio-os-metric-card">
                    <span>Phiên bản (Revision)</span>
                    <strong>${rev !== null ? wholeNumber.format(rev) : '—'}</strong>
                    <small>Cơ chế chống ghi đè HTTP 409 kích hoạt</small>
                </article>
                <article class="studio-os-metric-card">
                    <span>Kích thước Gói PUT /catalog</span>
                    <strong>${formatAudioMB(payloadBytes)}</strong>
                    <small>${sharedETag ? 'ETag: ' + escapeHTML(sharedETag) : 'Đồng bộ nguyên khối JSON'}</small>
                </article>
            </div>
            <div class="studio-sync-panels">
                <article class="studio-os-card">
                    <h3>Cơ chế Bảo vệ Xung đột &amp; Phiên bản</h3>
                    <p>Mỗi thao tác lưu gửi kèm <code>baseRevision</code> tới <code>PUT /catalog</code>. Nếu máy chủ có phiên bản mới hơn (<code>HTTP 409</code>) hoặc gói âm thanh base64 vượt ngưỡng proxy (<code>HTTP 413</code>), Studio OS giữ nguyên toàn bộ bản thảo đang gõ và không bao giờ báo lưu thành công giả.</p>
                </article>
                <article class="studio-os-card">
                    <div class="studio-card-head">
                        <h3>Phiên làm việc &amp; Bản nháp Phục hồi trên Thiết bị</h3>
                        ${manualDraft ? `<button type="button" class="studio-quiet" onclick="navigateStudioOS('write'); txRestoreDraft();">Mở bản nháp thủ công</button>` : ''}
                    </div>
                    <div class="studio-sync-version-list">${snapRows}</div>
                </article>
            </div>
        `;
    }
    globalThis.renderStudioSyncWorkspace = renderConnectedSyncWorkspace;

    globalThis.recoverStudioSnapshotIndex = async function recoverStudioSnapshotIndex(idx) {
        const items = [await idbGet('txk_chapter_recovery_v8'), ...((await idbGet('txk_chapter_recovery_v8_history')) || [])].filter(Boolean);
        if (!items[idx]) return;
        navigateStudioOS('write');
        await tx8Recover(items[idx]);
    };

    function renderLocalSyncWorkspace() {
        const box = byId('atelier-os-sync');
        if (!box) return;
        const draft = typeof atelierDraft !== 'undefined' ? atelierDraft : null;
        const versions = draft?.versions || [];
        const rows = versions.length ? versions.map((v, idx) => `
            <div class="studio-sync-version-row">
                <div>
                    <strong>${escapeHTML(v.title || 'Mốc phiên bản ' + (idx + 1))}</strong>
                    <small>${wholeNumber.format(countWords(v.body || ''))} từ · ${escapeHTML(new Date(v.at).toLocaleString('vi-VN'))}</small>
                </div>
                <button type="button" class="secondary-button" onclick="restoreLocalVersionFromSync(${idx})">Khôi phục mốc này</button>
            </div>
        `).join('') : '<p class="reading-meta">Bản nháp hiện tại chưa ghi mốc phiên bản. Bấm “Ghi mốc phiên bản” để lưu tối đa 8 mốc lịch sử.</p>';

        box.innerHTML = `
            <header class="studio-os-section-head">
                <div>
                    <p class="studio-os-eyebrow">Data Isolation &amp; Draft Versions</p>
                    <h2>Đồng bộ &amp; Lịch sử Phiên bản Cục bộ</h2>
                </div>
                <div class="manage-actions">
                    <button type="button" class="secondary-button" onclick="byId('atelier-version')?.click(); setTimeout(renderLocalSyncWorkspace, 80);">+ Ghi mốc phiên bản</button>
                    ${canUseConnectedAdmin()
                        ? `<button type="button" class="primary-button" onclick="switchStudioOSMode()">Chuyển sang Studio Xuất bản</button>`
                        : (canAttemptAdminLogin() ? `<button type="button" class="primary-button" onclick="openAccountModal(true)">Đăng nhập Quản trị để Xuất bản</button>` : '')}
                </div>
            </header>
            <div class="studio-os-metrics-grid">
                <article class="studio-os-metric-card">
                    <span>Kho lưu trữ Cục bộ</span>
                    <strong>IndexedDB</strong>
                    <small>Khóa riêng: <code>thanhxuanky_atelier_v1</code></small>
                </article>
                <article class="studio-os-metric-card">
                    <span>Revision Bản nháp đang mở</span>
                    <strong>${wholeNumber.format(draft?.revision || 0)}</strong>
                    <small>${escapeHTML(draft?.title || 'Bản nháp chưa đặt tên')}</small>
                </article>
                <article class="studio-os-metric-card">
                    <span>Mốc lịch sử đã ghi</span>
                    <strong>${wholeNumber.format(versions.length)} / 8</strong>
                    <small>Không bao giờ tự động ghi đè máy chủ</small>
                </article>
            </div>
            <article class="studio-os-card">
                <h3>Lịch sử Mốc Phiên bản của Bản nháp</h3>
                <div class="studio-sync-version-list">${rows}</div>
            </article>
        `;
    }

    globalThis.restoreLocalVersionFromSync = function restoreLocalVersionFromSync(idx) {
        const btn = byId('atelier-history')?.querySelector(`[data-restore-version="${idx}"]`);
        if (btn) {
            btn.click();
            navigateStudioOS('write', { forceLocal: true });
        }
    };

    // =========================================================================
    // FULL-PANE BACKUP & RESTORE (#/studio/backup & #/studio/local/backup)
    // =========================================================================
    async function renderConnectedBackupWorkspace() {
        const box = byId('studio-os-backup-body');
        if (!box) return;
        const m = await computeRealStudioMetrics();
        box.innerHTML = `
            <div class="studio-os-metrics-grid">
                <article class="studio-os-metric-card">
                    <span>Nội dung trong Bản sao lưu</span>
                    <strong>${wholeNumber.format(m.workCount)} tác phẩm</strong>
                    <small>${wholeNumber.format(m.chapterCount)} chương · ${wholeNumber.format(m.wordCount)} từ</small>
                </article>
                <article class="studio-os-metric-card">
                    <span>Định dạng &amp; Âm thanh</span>
                    <strong>${wholeNumber.format(m.formatRangeCount)}</strong>
                    <small>vùng định dạng · ${wholeNumber.format(m.audioChapterCount)} chương có nhạc</small>
                </article>
                <article class="studio-os-metric-card">
                    <span>Source Revision hiện tại</span>
                    <strong>${m.revision !== null ? wholeNumber.format(m.revision) : 'Cục bộ'}</strong>
                    <small>Ghi kèm vào JSON để chống khôi phục lùi</small>
                </article>
            </div>
            <div class="studio-sync-panels">
                <article class="studio-os-card">
                    <h3>Kiểm định Tệp Sao lưu trước khi Khôi phục</h3>
                    <p>Chọn tệp <code>.json</code> để kiểm tra cấu trúc dữ liệu, số tác phẩm/chương và đối chiếu <code>sourceRevision</code> với máy chủ trước khi ghi thực tế.</p>
                    <div class="manage-actions">
                        <label class="secondary-button">
                            <span>Chọn tệp .JSON để kiểm định</span>
                            <input type="file" accept=".json,application/json" class="sr-only" onchange="inspectConnectedBackupFile(this)">
                        </label>
                        <button type="button" id="studio-confirm-inspected-restore" class="ocean-btn" hidden onclick="applyInspectedConnectedBackup()">Xác nhận Khôi phục Bản sao này</button>
                    </div>
                    <div id="studio-backup-inspect-report" class="studio-backup-report" hidden></div>
                </article>
                <article class="studio-os-card">
                    <h3>Tiến độ đọc &amp; Sổ đọc Cá nhân</h3>
                    <p>Xuất riêng tiến độ đọc theo từng tác phẩm hoặc mở Sổ đọc để sao lưu dấu trang, trích dẫn và cảm nhận cá nhân.</p>
                    <div class="manage-actions">
                        <button type="button" class="studio-quiet" onclick="txProgressExport()">↓ Xuất tiến độ đọc (.json)</button>
                        <button type="button" class="studio-quiet" onclick="openBookmarksModal('bookmarks')">Mở Sổ đọc &amp; Trích dẫn</button>
                    </div>
                </article>
            </div>
        `;
    }

    globalThis.inspectConnectedBackupFile = async function inspectConnectedBackupFile(input) {
        const sequence = ++backupInspectionSequence;
        const file = input.files?.[0];
        input.value = '';
        const report = byId('studio-backup-inspect-report');
        const confirmBtn = byId('studio-confirm-inspected-restore');
        pendingInspectedBackupFile = null;
        if (!file || !report) return;
        report.hidden = false;
        report.dataset.status = 'checking';
        report.textContent = 'Đang kiểm định bản sao lưu…';
        if (confirmBtn) confirmBtn.hidden = true;
        try {
            if (file.size > 100 * 1024 * 1024) throw new Error('Tệp sao lưu vượt quá 100 MB.');
            const raw = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
            if (sequence !== backupInspectionSequence || !report.isConnected) return;
            const validated = validateLibraryBackup(raw);
            const chCount = validated.reduce((sum, s) => sum + s.chapters.length, 0);
            const wordTotal = validated.reduce((sum, s) => sum + s.chapters.reduce((w, c) => w + chapterDuration(c).words, 0), 0);
            const srcRev = Number.isSafeInteger(raw?.sourceRevision) ? raw.sourceRevision : null;
            const curRev = sharedCatalog?.revision ?? null;
            const olderWarn = (srcRev !== null && curRev !== null && srcRev < curRev)
                ? ` · Cảnh báo: Bản sao (revision ${srcRev}) cũ hơn máy chủ hiện tại (revision ${curRev}).`
                : '';
            pendingInspectedBackupFile = file;
            report.dataset.status = 'valid';
            report.textContent = `Hợp lệ (${file.name}) · ${wholeNumber.format(validated.length)} tác phẩm · ${wholeNumber.format(chCount)} chương · ${wholeNumber.format(wordTotal)} từ · Revision bản sao: ${srcRev ?? 'không ghi'}${olderWarn}`;
            if (confirmBtn) confirmBtn.hidden = false;
        } catch (err) {
            if (sequence !== backupInspectionSequence || !report.isConnected) return;
            report.dataset.status = 'invalid';
            report.textContent = `Tệp không hợp lệ: ${err?.message || 'Lỗi định dạng JSON.'}`;
        }
    };

    globalThis.applyInspectedConnectedBackup = async function applyInspectedConnectedBackup() {
        if (!pendingInspectedBackupFile) return;
        const file = pendingInspectedBackupFile;
        pendingInspectedBackupFile = null;
        const btn = byId('studio-confirm-inspected-restore');
        if (btn) btn.hidden = true;
        await importAllStoriesJSON({ target: { files: [file], value: '' } });
        renderConnectedBackupWorkspace();
    };

    async function renderLocalBackupWorkspace() {
        const box = byId('atelier-os-backup');
        if (!box) return;
        const m = await computeRealStudioMetrics();
        const draft = typeof atelierDraft !== 'undefined' ? atelierDraft : null;
        box.innerHTML = `
            <header class="studio-os-section-head">
                <div>
                    <p class="studio-os-eyebrow">Local Atelier Backup · Thiết bị này</p>
                    <h2>Sao lưu &amp; Xuất Bản thảo Cục bộ</h2>
                </div>
                <div class="manage-actions">
                    <button type="button" class="ocean-btn" onclick="byId('atelier-backup')?.click()">↓ Tải Sao lưu Bản nháp (.json)</button>
                    <button type="button" class="secondary-button" onclick="byId('atelier-text')?.click()">↓ Xuất Bản nháp hiện tại (.txt)</button>
                </div>
            </header>
            <div class="studio-os-metrics-grid">
                <article class="studio-os-metric-card">
                    <span>Tổng Bản nháp Thiết bị</span>
                    <strong>${wholeNumber.format(m.totalDraftRecords)}</strong>
                    <small>${wholeNumber.format(m.localDraftCount)} bản đang mở · Định dạng <code>thanh-xuan-ky-atelier</code></small>
                </article>
                <article class="studio-os-metric-card">
                    <span>Bản nháp đang chọn</span>
                    <strong>${wholeNumber.format(countWords(draft?.body || ''))} từ</strong>
                    <small>${escapeHTML(draft?.title || 'Bản nháp chưa đặt tên')}</small>
                </article>
            </div>
            <article class="studio-os-card">
                <h3>Khôi phục hoặc Nhập Bản sao lưu Studio Cục bộ (.json / .docx / .txt)</h3>
                <p>Khi nhập tệp <code>.json</code> của Studio Cục bộ, các bản nháp khác nội dung sẽ được tạo thành bản nhập riêng biệt — không bao giờ xóa hoặc ghi đè mất bản nháp đang có trên máy.</p>
                <div class="manage-actions">
                    <label class="primary-button">
                        <span>↑ Chọn tệp Sao lưu (.json) hoặc Bản thảo (.docx, .txt)</span>
                        <input type="file" accept=".json,.docx,.txt" class="sr-only" onchange="if(this.files[0]){importAtelier(this.files[0]).then(()=>renderLocalBackupWorkspace());this.value='';}">
                    </label>
                </div>
            </article>
        `;
    }

    function renderPublicationStudio(targetId = 'studio-os-publish', mode = 'connected') {
        const box = byId(targetId);
        if (!box) return;
        const isConnected = mode === 'connected';
        const works = Array.isArray(stories) ? stories : [];
        const cards = works.map(story => {
            const world = typeof publicationWorldFor === 'function' ? publicationWorldFor(story) : { world: 'sanctuary', stage: 'assets/art/v2-stage-sanctuary.jpg', tag: 'Ấn bản tuyển chọn' };
            return `
                <article class="studio-os-pub-card" data-pub-world="${escapeHTML(world.world)}">
                    <div class="studio-os-pub-backdrop"><img src="${txAsset(world.stage)}" width="1344" height="756" alt="" loading="lazy" decoding="async"></div>
                    <div class="studio-os-pub-content">
                        <div class="studio-os-pub-book">${typeof physicalBookMarkup === 'function' ? physicalBookMarkup(story, { compact: true }) : bookCover(story)}</div>
                        <div class="studio-os-pub-info">
                            <span class="studio-os-eyebrow">${escapeHTML(world.tag)}</span>
                            <h3>${escapeHTML(story.title)}</h3>
                            <p>${escapeHTML([story.author, story.genre, `${story.chapters.length} chương`].filter(Boolean).join(' · '))}</p>
                            <div class="studio-os-pub-actions">
                                ${isConnected
                                    ? `<button type="button" class="secondary-button" data-gallery-edit="${escapeHTML(story.id)}">Sửa hồ sơ &amp; bìa</button>
                                       ${story !== primaryStory() && isAdminUser() ? `<button type="button" class="studio-quiet" data-gallery-pin="${escapeHTML(story.id)}">${story.isFeaturedRelease ? '★ Đang ghim tâm điểm' : 'Ghim làm tâm điểm'}</button>` : ''}`
                                    : `<button type="button" class="secondary-button" data-gallery-draft="${escapeHTML(story.id)}">Tạo bản nháp từ tác phẩm</button>`}
                            </div>
                        </div>
                    </div>
                </article>
            `;
        }).join('');
        box.innerHTML = `
            <header class="studio-os-section-head">
                <div>
                    <h2>Phòng Trưng bày &amp; Bản sắc Ấn phẩm</h2>
                </div>
            </header>
            <p class="studio-os-note">Kiểm tra bìa, thông tin ấn bản và chọn tác phẩm để giới thiệu ở trang chủ.</p>
            <div class="studio-os-pub-grid">${cards}</div>
        `;
        box.onclick = event => {
            const button = event.target.closest('button');
            if (!button) return;
            const { galleryEdit, galleryPin, galleryDraft } = button.dataset;
            if (galleryEdit && canUseConnectedAdmin()) {
                navigateStudioOS('works');
                selectStudioStory(galleryEdit);
            }
            if (galleryPin && canUseConnectedAdmin()) globalThis.tx6PinWork?.(galleryPin);
            if (galleryDraft) navigateStudioOS('chapters', { forceLocal: true, storyId: galleryDraft });
        };
        if (typeof setupCoverFallbacks === 'function') setupCoverFallbacks(box);
    }

    function renderStudioSettings(targetId = 'studio-os-settings') {
        const box = byId(targetId);
        if (!box) return;
        box.innerHTML = `
            <header class="studio-os-section-head">
                <div>
                    <p class="studio-os-eyebrow">Workspace Preferences</p>
                    <h2>Thiết lập Không gian Sáng tác</h2>
                </div>
            </header>
            <div class="studio-os-settings-grid">
                <label class="studio-os-setting-row">
                    <span><strong>Bản in sống song song (Split Live Preview)</strong><small>Hiển thị trang bản thảo đã sắp chữ văn học (Drop Cap, định dạng, dấu đoạn) ngay cạnh khung gõ</small></span>
                    <input type="checkbox" ${splitPreviewEnabled ? 'checked' : ''} onchange="toggleStudioSplitPreview(this.checked)">
                </label>
                <label class="studio-os-setting-row">
                    <span><strong>Thu gọn thanh điều hướng bên trái</strong><small>Tối đa hóa diện tích bàn viết hai cột (Phím tắt: Ctrl + \\)</small></span>
                    <input type="checkbox" ${sidebarCollapsed ? 'checked' : ''} onchange="toggleStudioSidebar(this.checked)">
                </label>
                <label class="studio-os-setting-row">
                    <span><strong>Cỡ chữ khung soạn thảo chương (${studioEditorFontPx}px)</strong><small>Áp dụng đồng bộ cho khung soạn thảo văn học</small></span>
                    <input type="range" min="16" max="26" step="1" value="${studioEditorFontPx}" oninput="setStudioEditorFontSize(this.value)">
                </label>
            </div>
            <div class="studio-os-shortcuts">
                <h3>Phím tắt Studio OS</h3>
                <ul>
                    <li><kbd>Ctrl</kbd> + <kbd>B / I / U</kbd> — Định dạng Đậm / Nghiêng / Gạch chân trên vùng văn bản đang chọn</li>
                    <li><kbd>Ctrl</kbd> + <kbd>K</kbd> — Mở bảng điều hướng lệnh nhanh (Command Palette)</li>
                    <li><kbd>Ctrl</kbd> + <kbd>\\</kbd> — Thu gọn hoặc mở rộng thanh bên Studio OS</li>
                    <li><kbd>Esc</kbd> — Đóng hộp thoại phụ hoặc trở về Không gian đọc</li>
                </ul>
            </div>
        `;
        globalThis.txkRenderAISettings?.(box);
    }

    let livePreviewTimer = 0;
    let lastLivePreview = null;
    function scheduleStudioLivePreview() {
        clearTimeout(livePreviewTimer);
        livePreviewTimer = setTimeout(syncStudioLivePreview, 120);
    }

    function syncStudioLivePreview() {
        if (!studioOSActive || studioOSSection !== 'write') return;
        const connected = studioOSMode === 'connected';
        const prefix = connected ? 'studio-os' : 'atelier-os';
        const split = byId(prefix + '-editor-split');
        const body = byId(prefix + '-live-body');
        if (!split || !body) return;
        split.classList.toggle('is-split', splitPreviewEnabled);
        if (!splitPreviewEnabled) return;
        if (connected) txSyncEditor();
        const raw = byId(connected ? 'chap-content' : 'atelier-body')?.value || '';
        const title = byId(connected ? 'chap-title' : 'atelier-name')?.value?.trim() || 'Bản thảo chương';
        const formats = (connected ? txEditorFormats : atelierDraft?.formats) || [];
        if (lastLivePreview?.body === body && lastLivePreview.raw === raw
            && lastLivePreview.title === title && lastLivePreview.formats === formats) return;
        lastLivePreview = { body, raw, title, formats };
        const limit = 12000;
        const cut = raw.length > limit ? raw.lastIndexOf('\n\n', limit) : -1;
        const sample = raw.length <= limit ? raw : raw.slice(0, cut > 0 ? cut : limit);
        byId(prefix + '-live-meta').textContent = `${wholeNumber.format(countWords(raw))} từ · ${formats.length} vùng định dạng`;
        const prose = renderLiteraryProseHTML(sample, {
            formats: formats.filter(format => format.end <= sample.length), dropCap: true
        });
        body.innerHTML = `<h3 class="studio-os-live-title">${escapeHTML(title)}</h3>`
            + (prose || '<p class="studio-os-live-placeholder">Viết hoặc dán văn bản để xem bản in.</p>')
            + (sample.length < raw.length ? '<p class="studio-os-live-placeholder">Bản in sống hiển thị phần đầu. Chọn Xem như độc giả để xem toàn chương.</p>' : '');
        finalizeLiteraryProseDOM(body);
    }

    globalThis.syncStudioLivePreview = syncStudioLivePreview;

    function syncStudioChromeState() {
        document.documentElement.classList.toggle('has-studio-os', studioOSActive);
        document.documentElement.classList.toggle('studio-os-collapsed', sidebarCollapsed);
        document.documentElement.style.setProperty('--studio-editor-size', `${studioEditorFontPx}px`);
        document.documentElement.style.setProperty('--atelier-type', `${studioEditorFontPx}px`);

        for (const host of document.querySelectorAll('.studio-os-host')) {
            for (const splitBtn of host.querySelectorAll('[data-os-split-toggle]')) {
                splitBtn.setAttribute('aria-pressed', String(splitPreviewEnabled));
            }
            for (const modeBtn of host.querySelectorAll('[data-os-mode-switch]')) {
                if (studioOSMode === 'connected') {
                    modeBtn.hidden = false;
                    modeBtn.textContent = 'Bản nháp cục bộ';
                } else if (canUseConnectedAdmin()) {
                    modeBtn.hidden = false;
                    modeBtn.textContent = 'Chuyển sang Studio Xuất bản';
                } else if (canAttemptAdminLogin()) {
                    modeBtn.hidden = false;
                    modeBtn.textContent = 'Đăng nhập Quản trị';
                } else {
                    modeBtn.hidden = true;
                }
            }
            for (const navBtn of host.querySelectorAll('[data-os-section]')) {
                navBtn.setAttribute('aria-pressed', String(navBtn.dataset.osSection === studioOSSection));
            }
        }

        const routeHash = buildStudioHash(studioOSMode, studioOSSection);
        if (byId('studio-os-status-route')) byId('studio-os-status-route').textContent = routeHash;
        if (byId('atelier-os-status-route')) byId('atelier-os-status-route').textContent = routeHash;
        const workCount = stories.length;
        const chapterCount = stories.reduce((count, story) => count + story.chapters.length, 0);
        idbGet('thanhxuanky_atelier_v1').then(records => {
            const draftCount = Array.isArray(records) ? records.filter(record => !record.archived).length : 0;
            const summary = `${wholeNumber.format(workCount)} tác phẩm · ${wholeNumber.format(chapterCount)} chương · ${wholeNumber.format(draftCount)} bản nháp máy`;
            if (byId('studio-os-status-metrics')) byId('studio-os-status-metrics').textContent = summary;
            if (byId('atelier-os-status-metrics')) byId('atelier-os-status-metrics').textContent = summary;
        }).catch(() => {});
        syncStudioLivePreview();
        if (typeof globalThis.txkSyncMiniPlayer === 'function') globalThis.txkSyncMiniPlayer();
    }

    function activateConnectedSection(section, preselectStoryId = null) {
        ensureConnectedStudioChrome();
        dockLocalAudioFields('write');
        byId('word-publish-date').value ||= getTodayISO();
        syncStudioStorySelects(preselectStoryId);
        byId('chap-date').value ||= getTodayISO();
        byId('story-first-chap-date').value ||= getTodayISO();

        if (byId('local-studio-modal')?.classList.contains('open')) {
            origCloseModal('local-studio-modal');
        }
        if (byId('story-detail-modal')?.classList.contains('open')) {
            origCloseModal('story-detail-modal');
        }
        if (!byId('studio-modal').classList.contains('open')) {
            openModal('studio-modal');
        }

        if (section !== 'audio') dockConnectedAudioFields('write');
        if (section !== 'media' && typeof globalThis.unmountStudioMediaInline === 'function') {
            globalThis.unmountStudioMediaInline();
        }

        const customPanels = ['studio-os-dashboard', 'studio-os-audio', 'studio-os-media', 'studio-os-publish', 'studio-os-settings'];
        const legacyPanels = ['panel-studio-manage', 'panel-import-word', 'form-add-chapter', 'form-add-story', 'panel-github-sync', 'panel-backup-export'];

        if (['dashboard', 'audio', 'media', 'publish', 'settings'].includes(section)) {
            for (const id of legacyPanels) byId(id)?.classList.add('hidden');
            for (const id of customPanels) byId(id)?.classList.toggle('hidden', id !== `studio-os-${section}`);
            if (section === 'dashboard') renderStudioDashboard('studio-os-dashboard', 'connected');
            if (section === 'audio') renderConnectedAudioStudio(preselectStoryId);
            if (section === 'media') renderMediaWorkspace('studio-os-media');
            if (section === 'publish') renderPublicationStudio('studio-os-publish', 'connected');
            if (section === 'settings') renderStudioSettings('studio-os-settings');
        } else {
            for (const id of customPanels) byId(id)?.classList.add('hidden');
            const tab = SECTION_TO_CONNECTED_TAB[section] || 'manage';
            if (tab === 'word' && (storyById(preselectStoryId) || !parsedWordChapters.length)) {
                const mode = storyById(preselectStoryId) ? 'existing' : 'new';
                const radio = document.querySelector(`input[name="word-target-mode"][value="${mode}"]`);
                if (radio) radio.checked = true;
                toggleWordTargetMode();
            }
            origSwitchStudioTab(tab);
            if (section === 'sync') renderConnectedSyncWorkspace();
            if (section === 'backup') renderConnectedBackupWorkspace();
        }
    }

    async function activateLocalSection(section, preselectStoryId = null) {
        ensureLocalStudioChrome();
        dockConnectedAudioFields('write');
        if (byId('studio-modal')?.classList.contains('open')) {
            origCloseModal('studio-modal');
        }
        if (byId('story-detail-modal')?.classList.contains('open')) {
            origCloseModal('story-detail-modal');
        }
        await origOpenLocalStudio(preselectStoryId);

        if (section !== 'audio') dockLocalAudioFields('write');
        if (section !== 'media' && typeof globalThis.unmountStudioMediaInline === 'function') {
            globalThis.unmountStudioMediaInline();
        }

        const customMap = {
            dashboard: 'atelier-os-dashboard',
            audio: 'atelier-os-audio',
            media: 'atelier-os-media',
            publish: 'atelier-os-publish',
            sync: 'atelier-os-sync',
            backup: 'atelier-os-backup',
            settings: 'atelier-os-settings'
        };
        const grid = byId('local-studio-modal')?.querySelector('.atelier-grid');

        for (const [key, panelId] of Object.entries(customMap)) {
            const el = byId(panelId);
            if (el) el.classList.toggle('hidden', key !== section);
        }

        if (Object.hasOwn(customMap, section)) {
            if (grid) grid.hidden = true;
            if (section === 'dashboard') renderStudioDashboard('atelier-os-dashboard', 'local');
            if (section === 'audio') renderLocalAudioStudio();
            if (section === 'media') renderMediaWorkspace('atelier-os-media');
            if (section === 'publish') renderPublicationStudio('atelier-os-publish', 'local');
            if (section === 'sync') renderLocalSyncWorkspace();
            if (section === 'backup') renderLocalBackupWorkspace();
            if (section === 'settings') renderStudioSettings('atelier-os-settings');
        } else {
            if (grid) {
                grid.hidden = false;
                grid.dataset.localView = section;
            }
            const pane = SECTION_TO_ATELIER_PANE[section] || 'draft';
            setAtelierPane(pane);
        }
    }

    async function navigateStudioOS(section = 'dashboard', options = {}) {
        const previousSection = studioOSSection;
        const cleanSection = LEGACY_TAB_TO_SECTION[section] || (STUDIO_OS_SECTIONS.includes(section) ? section : 'dashboard');
        if (!studioOSActive) savedPageScrollY = window.scrollY || 0;
        studioOSActive = true;
        studioOSSection = cleanSection;

        const useConnected = !options.forceLocal && canUseConnectedAdmin();
        studioOSMode = useConnected ? 'connected' : 'local';

        if (!options.fromHash) {
            updateUrlHash(buildStudioHash(studioOSMode, studioOSSection), options.replaceHash);
        }

        if (useConnected) {
            activateConnectedSection(studioOSSection, options.storyId);
        } else {
            await activateLocalSection(studioOSSection, options.storyId);
        }

        const host = byId(useConnected ? 'studio-modal' : 'local-studio-modal');
        if (previousSection !== studioOSSection) {
            host?.querySelector('.studio-body')?.scrollTo({ top: 0, behavior: 'instant' });
        }
        syncStudioChromeState();
    }

    function exitStudioOS() {
        studioOSActive = false;
        clearTimeout(livePreviewTimer);
        dockConnectedAudioFields('write');
        dockLocalAudioFields('write');
        if (typeof globalThis.unmountStudioMediaInline === 'function') globalThis.unmountStudioMediaInline();
        document.documentElement.classList.remove('has-studio-os');
        if (byId('studio-media-modal')?.classList.contains('open')) origCloseModal('studio-media-modal');
        if (byId('studio-modal')?.classList.contains('open')) origCloseModal('studio-modal');
        if (byId('local-studio-modal')?.classList.contains('open')) origCloseModal('local-studio-modal');
        clearStudioHash();
        if (Math.abs((window.scrollY || 0) - savedPageScrollY) > 4) {
            window.scrollTo({ top: savedPageScrollY, behavior: 'instant' });
        }
        if (typeof globalThis.txkSyncMiniPlayer === 'function') globalThis.txkSyncMiniPlayer();
    }

    function switchStudioOSMode() {
        if (studioOSMode === 'connected') {
            navigateStudioOS(studioOSSection, { forceLocal: true });
            return;
        }
        if (canUseConnectedAdmin()) {
            navigateStudioOS(studioOSSection, { forceLocal: false });
            return;
        }
        if (canAttemptAdminLogin()) {
            openAccountModal(true);
        }
    }

    function toggleStudioSplitPreview(force) {
        splitPreviewEnabled = typeof force === 'boolean' ? force : !splitPreviewEnabled;
        writeLocal('txk_studio_split_preview', splitPreviewEnabled);
        syncStudioChromeState();
    }

    function toggleStudioSidebar(force) {
        sidebarCollapsed = typeof force === 'boolean' ? force : !sidebarCollapsed;
        writeLocal('txk_studio_sidebar_collapsed', sidebarCollapsed);
        syncStudioChromeState();
    }

    function setStudioEditorFontSize(px) {
        studioEditorFontPx = Math.max(16, Math.min(26, Number(px) || 19));
        writeLocal('txk_studio_editor_px', studioEditorFontPx);
        syncStudioChromeState();
        if (studioOSSection === 'settings') {
            renderStudioSettings(studioOSMode === 'connected' ? 'studio-os-settings' : 'atelier-os-settings');
        }
    }

    globalThis.handleStudioAccess = function migratedHandleStudioAccess(tab, preselectStoryId = null) {
        const requestedSection = tab ? (LEGACY_TAB_TO_SECTION[tab] || tab) : 'dashboard';
        if (canUseConnectedAdmin()) {
            navigateStudioOS(requestedSection, { forceLocal: false, storyId: preselectStoryId });
            return;
        }
        if (typeof showToast === 'function') {
            showToast('Studio Xuất bản chỉ dành cho tài khoản Quản trị. Hãy đăng nhập để tiếp tục.', 'info');
        }
        if (typeof openAccountModal === 'function') openAccountModal(true);
    };

    globalThis.openLocalStudio = async function migratedOpenLocalStudio(storyId) {
        await navigateStudioOS(studioOSActive ? studioOSSection : 'write', { forceLocal: true, storyId });
    };

    globalThis.switchStudioTab = function migratedSwitchStudioTab(tab) {
        const mapped = LEGACY_TAB_TO_SECTION[tab] || 'chapters';
        if (studioOSActive && studioOSMode === 'connected') {
            studioOSSection = mapped;
            dockConnectedAudioFields('write');
            if (typeof globalThis.unmountStudioMediaInline === 'function') globalThis.unmountStudioMediaInline();
            for (const id of ['studio-os-dashboard', 'studio-os-audio', 'studio-os-media', 'studio-os-publish', 'studio-os-settings']) {
                byId(id)?.classList.add('hidden');
            }
            origSwitchStudioTab(tab);
            if (mapped === 'sync') renderConnectedSyncWorkspace();
            if (mapped === 'backup') renderConnectedBackupWorkspace();
            updateUrlHash(buildStudioHash('connected', studioOSSection), true);
            syncStudioChromeState();
            return;
        }
        origSwitchStudioTab(tab);
    };

    globalThis.closeModal = function migratedCloseModal(id) {
        origCloseModal(id);
        if ((id === 'studio-modal' || id === 'local-studio-modal') &&
            !byId('studio-modal')?.classList.contains('open') &&
            !byId('local-studio-modal')?.classList.contains('open')) {
            studioOSActive = false;
            dockConnectedAudioFields('write');
            dockLocalAudioFields('write');
            if (typeof globalThis.unmountStudioMediaInline === 'function') globalThis.unmountStudioMediaInline();
            document.documentElement.classList.remove('has-studio-os');
            clearStudioHash();
            if (typeof globalThis.txkSyncMiniPlayer === 'function') globalThis.txkSyncMiniPlayer();
        }
    };

    globalThis.navigateStudioOS = navigateStudioOS;
    globalThis.exitStudioOS = exitStudioOS;
    globalThis.switchStudioOSMode = switchStudioOSMode;
    globalThis.toggleStudioSplitPreview = toggleStudioSplitPreview;
    globalThis.toggleStudioSidebar = toggleStudioSidebar;
    globalThis.setStudioEditorFontSize = setStudioEditorFontSize;

    document.addEventListener('keydown', event => {
        if (!studioOSActive) return;
        if ((event.ctrlKey || event.metaKey) && event.key === '\\') {
            event.preventDefault();
            toggleStudioSidebar();
        }
    });

    function applyCurrentHashRoute() {
        if (suppressHashSync) return;
        const route = parseStudioRoute(location.hash);
        if (route) {
            navigateStudioOS(route.section, { forceLocal: route.forceLocal, fromHash: true });
        } else if (studioOSActive) {
            exitStudioOS();
        }
    }

    window.addEventListener('hashchange', applyCurrentHashRoute);
    window.addEventListener('txk:app-ready', () => {
        if (parseStudioRoute(location.hash)) applyCurrentHashRoute();
    });
    window.addEventListener('txk:session-restored', () => {
        if (parseStudioRoute(location.hash)) applyCurrentHashRoute();
    });

    ensureConnectedStudioChrome();
    ensureLocalStudioChrome();
    if (parseStudioRoute(location.hash)) {
        setTimeout(applyCurrentHashRoute, 60);
    }
})();
