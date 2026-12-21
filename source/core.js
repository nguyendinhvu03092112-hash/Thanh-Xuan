
        const IDB_NAME = 'ThanhXuanKyUnlimitedDB';
        const IDB_STORE = 'keyval';
        const STORIES_KEY = 'stories_v3';
        const LEGACY_PROFILE_KEY = 'thanhxuanky_auth_v1';
        const READER_PROFILE_KEY = 'thanhxuanky_reader_profile_v2';


        function tx6Hash(t){let h=2166136261;for(let i=0;i<t.length;i++)h=Math.imul(h^t.charCodeAt(i),16777619)>>>0;return t.length+':'+h.toString(16).padStart(8,'0');}
        function tx6RestoreFormats(c){const p=TX6_FORMATS[c.id];if(!Array.isArray(c.formats)&&p&&tx6Hash(c.content)===p[0])c.formats=structuredClone(p[1]);}

        const SCENE_KEY = 'thanhxuanky_scene_v3';
        const BACKDROP_MODE_KEY = 'thanhxuanky_backdrop_mode_v1';
        const CUSTOM_OCEAN_BG_KEY = 'custom_ocean_bg_v1';
        const GLASS_ALPHA_KEY = 'thanhxuanky_glass_alpha_v1';
        const BOOKMARK_KEY = 'thanhxuanky_bookmarks_v1';
        const RESUME_KEY = 'thanhxuanky_resume_v1';
        const NOTES_KEY = 'thanhxuanky_notes_v1';
        const HIGHLIGHTS_KEY = 'thanhxuanky_highlights_v1';
        const READING_STATS_KEY = 'thanhxuanky_reading_stats_v1';

        const SCENE_THEMES = [];
        const offlineSceneFallback = txAsset('assets/legacy/643f055074e0.webp');
        const coverPhotos = [
            txAsset("assets/legacy/e6b316a30fb2.webp"),
            txAsset("assets/legacy/699df42235b8.webp"),
            txAsset("assets/legacy/e60091c9824e.webp"),
            txAsset("assets/legacy/5786058392d4.webp"),
        ];


        const READER_PREFS_KEY = 'thanhxuanky_reader_preferences_v1';
        const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
        const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
        const byId = id => document.getElementById(id);
        const wholeNumber = new Intl.NumberFormat('vi-VN');
        const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
        const postCommitChannel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('thanhxuanky_library_v1') : null;
        const chaptersBySource = new WeakMap();
        const modalStack = [];
        const chapterTimers = { lastTick: 0, seconds: 0 };
        let currentUser = null;
        let stories = [];
        let activeGenre = null;
        let searchQuery = '';
        let searchLimit = 20;
        let activeShelfTab = 'bookmarks';
        let detailStoryId = null;
        let detailView = 'toc';
        let bookmarks = [];
        let highlights = [];
        let chapterNotes = {};
        let readingStats = { chaptersRead: [], totalMinutes: 0, streakDays: 0, lastReadDate: '' };
        let resume = null;
        let pendingConfirmResolver = null;
        let libraryWritePending = false;
        let pendingNewStoryCoverDataUrl = '';
        let pendingWordNewCoverDataUrl = '';
        let quickCoverTargetStoryId = null;
        let loadedWordFileName = '';
        let loadedWordRawText = '';
        let parsedWordChapters = [];
        let wordReadGeneration = 0;
        let studioTab = null;

        function readLocal(key, fallback) {
            try {
                const raw = localStorage.getItem(key);
                return raw === null ? fallback : JSON.parse(raw);
            } catch {
                return fallback;
            }
        }

        function writeLocal(key, value) {
            try {
                localStorage.setItem(key, JSON.stringify(value));
                return true;
            } catch {
                return false;
            }
        }

        function readSetting(key) {
            try { return localStorage.getItem(key); } catch { return null; }
        }

        function writeSetting(key, value) {
            try { localStorage.setItem(key, value); } catch {}
        }

        function escapeHTML(value) {
            return String(value ?? '').replace(/[&<>"']/g, char => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
            })[char]);
        }

        function countWords(text) {
            const trimmed = String(text ?? '').trim();
            return trimmed ? trimmed.split(/\s+/u).length : 0;
        }

        function getTodayISO() {
            const date = new Date();
            return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
                .map(value => String(value).padStart(2, '0')).join('-');
        }

        function formatDateVN(iso) {
            return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : iso || '';
        }

        function newId(prefix) {
            const suffix = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
            return `${prefix}-${suffix}`;
        }

        function isAdminUser() {
            return Boolean(SITE_LIBRARY_API && !privateLibrary && studioSession?.expires > Date.now());
        }

        function loadReaderProfile() {
            const profile = readLocal(READER_PROFILE_KEY, null);
            const legacy = readSetting(LEGACY_PROFILE_KEY);
            // The old shared form did not establish the provenance of the display name.
            if (legacy !== null) {
                try { localStorage.removeItem(LEGACY_PROFILE_KEY); } catch {}
            }
            return typeof profile?.name === 'string' && profile.name.length <= 60 && profile.name.trim() ? profile : null;
        }

        function openStorageDB() {
            return new Promise((resolve, reject) => {
                const request = indexedDB.open(IDB_NAME, 1);
                request.onupgradeneeded = () => {
                    if (!request.result.objectStoreNames.contains(IDB_STORE)) {
                        request.result.createObjectStore(IDB_STORE);
                    }
                };
                request.onsuccess = () => {
                    const db = request.result;
                    db.onversionchange = () => db.close();
                    resolve(db);
                };
                request.onerror = () => reject(request.error);
            });
        }

        async function idbGet(key) {
            let db;
            try {
                db = await openStorageDB();
                const value = await new Promise((resolve, reject) => {
                    const request = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(key);
                    request.onsuccess = () => resolve(request.result);
                    request.onerror = () => reject(request.error);
                });
                return value === undefined ? readLocal(key, null) : value;
            } catch {
                return readLocal(key, null);
            } finally {
                db?.close();
            }
        }

        async function idbSet(key, value) {
            let db;
            try { db = await openStorageDB(); }
            catch { return writeLocal(key, value); }
            try {
                await new Promise((resolve, reject) => {
                    const tx = db.transaction(IDB_STORE, 'readwrite');
                    tx.oncomplete = resolve;
                    tx.onabort = () => reject(tx.error);
                    tx.objectStore(IDB_STORE).put(value, key);
                });
                return true;
            } catch {
                return false;
            } finally {
                db.close();
            }
        }

        async function changeLibrary(update, expectedRevision = null) {
            if (!isAdminUser()) {
                openAccountModal(true);
                return false;
            }
            if (libraryWritePending) return false;
            libraryWritePending = true;
            renderSharedSyncState();
            try {
                stories = await writeSharedLibrary(update, expectedRevision);
            } catch (error) {
                showToast(error?.message || 'Chưa lưu được thay đổi vào thư viện.', 'warning');
                return false;
            } finally {
                libraryWritePending = false;
                renderSharedSyncState();
            }
            renderAll();
            refreshDetailModal();
            refreshReaderStory();
            syncStudioStorySelects();
            postCommitChannel?.postMessage('shared-library-changed');
            return true;
        }

        async function loadInitialState() {
            const [savedStories, savedPhoto] = await Promise.all([idbGet(STORIES_KEY), idbGet(CUSTOM_OCEAN_BG_KEY)]);
            const usesSharedLibrary = Boolean(SITE_LIBRARY_API || configuredRuntime === 'connected');
            stories = usesSharedLibrary ? [] : validateLibraryBackup(DEFAULT_STORIES);
            if (Array.isArray(savedStories)) {
                try {
                    const local = validateLibraryBackup(savedStories);
                    if (JSON.stringify(local) !== JSON.stringify(validateLibraryBackup(DEFAULT_STORIES))) {
                        legacyLibrary = local;
                        if (!usesSharedLibrary) stories = local;
                    }
                } catch {}
            }
            customOceanPhotoUrl = /^data:image\//.test(savedPhoto || '') ? savedPhoto : '';
            currentUser = loadReaderProfile();
            const savedBookmarks = readLocal(BOOKMARK_KEY, []);
            if (Array.isArray(savedBookmarks)) bookmarks = savedBookmarks;
            const savedHighlights = readLocal(HIGHLIGHTS_KEY, []);
            if (Array.isArray(savedHighlights)) highlights = savedHighlights;
            chapterNotes = readLocal(NOTES_KEY, {}) || {};
            readingStats = { ...readingStats, ...readLocal(READING_STATS_KEY, {}) };
            if (!Array.isArray(readingStats.chaptersRead)) readingStats.chaptersRead = [];
            resume = readLocal(RESUME_KEY, null);
            const savedSettings = readLocal(READER_PREFS_KEY, {});
            applyReaderPreferences(savedSettings || {});
            initOceanControls();
        }

        function updateBookmarkBadges() {
            const badge = byId('nav-bookmark-count');
            const count = bookmarks.length + highlights.length;
            badge.textContent = count;
            badge.classList.toggle('hidden', count === 0);
        }

        function saveReaderList(key, next) {
            if (writeLocal(key, next)) return true;
            showToast('Trình duyệt không thể lưu vào sổ đọc.', 'warning');
            return false;
        }

        function recordChapterRead(chapterId) {
            if (!readingStats.chaptersRead.includes(chapterId)) readingStats.chaptersRead.push(chapterId);
            const today = getTodayISO();
            if (readingStats.lastReadDate !== today) {
                const yesterday = new Date();
                yesterday.setDate(yesterday.getDate() - 1);
                const previousDay = [yesterday.getFullYear(), yesterday.getMonth() + 1, yesterday.getDate()]
                    .map(value => String(value).padStart(2, '0')).join('-');
                readingStats.streakDays = readingStats.lastReadDate === previousDay ? (readingStats.streakDays || 0) + 1 : 1;
                readingStats.lastReadDate = today;
            }
            writeLocal(READING_STATS_KEY, readingStats);
        }

        const toastTimers = new WeakMap();

        function renderToastContent(element, message, count) {
            element.replaceChildren();
            const text = document.createElement('span');
            text.className = 'toast-message';
            text.textContent = message;
            element.append(text);
            if (count > 1) {
                const badge = document.createElement('span');
                badge.className = 'toast-repeat';
                badge.setAttribute('aria-label', `Lặp lại ${count} lần`);
                badge.textContent = `×${count}`;
                element.append(badge);
            }
        }

        function toastElement(message, type) {
            const element = document.createElement('div');
            element.className = 'toast';
            element.dataset.type = type;
            element.dataset.count = '1';
            renderToastContent(element, message, 1);
            return element;
        }

        function scheduleToastDismiss(toast, duration = 3200) {
            const prev = toastTimers.get(toast);
            if (prev) {
                clearTimeout(prev.hide);
                clearTimeout(prev.remove);
            }
            toast.classList.remove('is-leaving');
            const hide = setTimeout(() => {
                toast.classList.add('is-leaving');
                const remove = setTimeout(() => {
                    toastTimers.delete(toast);
                    toast.remove();
                }, 180);
                toastTimers.set(toast, { hide, remove });
            }, duration);
            toastTimers.set(toast, { hide, remove: 0 });
        }

        function showToast(message, type = 'info') {
            const container = byId('toast-container');
            const clean = String(message ?? '').trim();
            if (!container || !clean) return;
            const key = `${type}|${clean}`;
            const existing = [...container.children].find(node => node.dataset.toastKey === key);
            if (existing) {
                const nextCount = (Number(existing.dataset.count) || 1) + 1;
                existing.dataset.count = String(nextCount);
                renderToastContent(existing, clean, nextCount);
                scheduleToastDismiss(existing, 3200);
                return;
            }
            while (container.childElementCount >= 2) {
                const oldest = container.firstElementChild;
                const timers = toastTimers.get(oldest);
                if (timers) { clearTimeout(timers.hide); clearTimeout(timers.remove); }
                oldest.remove();
            }
            const toast = toastElement(clean, type);
            toast.dataset.toastKey = key;
            container.append(toast);
            scheduleToastDismiss(toast, 3200);
        }

        function topModalId() {
            return modalStack.at(-1)?.id;
        }

        function updateModalStack() {
            const top = topModalId();
            byId('page-surface').inert = Boolean(top);
            document.documentElement.classList.toggle('has-modal', Boolean(top));
            document.documentElement.classList.toggle('v9-reader-open', modalStack.some(record => record.id === 'reader-modal'));
            document.querySelectorAll('.spatial-modal').forEach(element => {
                const index = modalStack.findIndex(item => item.id === element.id);
                element.inert = top !== element.id;
                if (top === element.id) element.setAttribute('aria-modal', 'true');
                else element.removeAttribute('aria-modal');
                if (index !== -1) element.style.zIndex = 70 + index * 5;
            });
            syncOceanRendering();
            window.dispatchEvent(new CustomEvent('txk:modal-change', { detail: top }));
        }

        function openModal(id) {
            if (modalStack.some(item => item.id === id)) return;
            if (id !== 'reader-modal') toggleOceanDock(false);
            const element = byId(id);
            modalStack.push({ id, opener: document.activeElement });
            element.classList.add('open');
            updateModalStack();
            if (id !== 'reader-modal' && typeof playEditorialAccent === 'function') {
                playEditorialAccent(element.querySelector('.studio-bar,.atelier-head,.credits-heading,.account-mark,.detail-lead h2'), 'drawer');
            }
            if (id !== 'reader-modal') {
                const target = element.querySelector('[data-initial-focus]') || element;
                target.focus({ preventScroll: true });
            }
        }

        function closeModal(id) {
            if (id === 'local-studio-modal') { flushAtelier(); stopAtelierAudio(); }
            if (id === 'studio-media-modal') closeStudioMedia();
            if(id==='studio-modal'&&tx8Dirty){tx8SaveRecovery();tx8Dirty=false;}
            const index = modalStack.findIndex(item => item.id === id);
            if (index < 0) return;
            const isTop = topModalId() === id;
            const [record] = modalStack.splice(index, 1);
            byId(id).classList.remove('open');
            if (id !== 'reader-modal' && typeof cancelEditorialAccent === 'function') {
                cancelEditorialAccent(byId(id).querySelector('.studio-bar,.atelier-head,.credits-heading,.account-mark,.detail-lead h2'));
            }
            if (id === 'story-detail-modal') stopSoundtrackPlayer(byId('story-soundtrack-player'));
            if (id === 'studio-modal') closeStudioMusicPreviews();
            updateModalStack();
            if (!isTop) return;
            const target = record.opener;
            if (target?.isConnected && !target.closest('[inert]') && target.getClientRects().length) {
                target.focus({ preventScroll: true });
            } else {
                (byId(topModalId()) || byId('hero-read')).focus({ preventScroll: true });
            }
        }

        function showConfirm(title, message) {
            if (pendingConfirmResolver) return Promise.resolve(false);
            byId('confirm-title').textContent = title;
            byId('confirm-message').textContent = message;
            openModal('confirm-modal');
            return new Promise(resolve => { pendingConfirmResolver = resolve; });
        }

        function resolveConfirmModal(result) {
            closeModal('confirm-modal');
            const resolve = pendingConfirmResolver;
            pendingConfirmResolver = null;
            resolve?.(result);
        }

        function downloadBlob(blob, filename) {
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = filename;
            document.body.append(anchor);
            anchor.click();
            anchor.remove();
            setTimeout(() => URL.revokeObjectURL(url), 10000);
        }

        function filenameFrom(text) {
            return String(text).replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').trim().slice(0, 90) || 'thanh-xuan-ky';
        }

        function trustedImage(value) {
            return typeof value === 'string' && (/^data:image\/(?:png|jpeg|jpg|gif|webp|avif);base64,[A-Za-z0-9+/=\s]+$/i.test(value) || /^https:\/\/[^\s]+$/i.test(value));
        }

        function primaryStory() {
            return stories.find(story => foldText(story.title).replace(/[^a-z0-9 ]/g,'').replace(/\s+/g,' ').trim() === 'ngay do chung ta cua thanh xuan') || stories.find(story => story.isPrimary) || stories[0];
        }

        function storyById(id, library = stories) {
            return library.find(story => story.id === id);
        }

        function chapterIndexById(story, id) {
            return story?.chapters.findIndex(chapter => chapter.id === id) ?? -1;
        }

        function chapterLabel(chapter) {
            const number = Number.isSafeInteger(chapter.sourceNumber) ? chapter.sourceNumber : chapter.number;
            if (chapter.chapterKind === 'special') return `Chương đặc biệt ${number}`;
            if (chapter.chapterKind === 'extra') return chapter.sourceLabel || 'Ngoại truyện';
            return Number(number) === 0 ? 'Lời mở đầu' : `Chương ${number}`;
        }

        function chapterShortLabel(chapter) {
            if (chapter.chapterKind === 'extra') return '✦';
            if (chapter.chapterKind === 'special') return 'Đ'+String(Number.isSafeInteger(chapter.sourceNumber) ? chapter.sourceNumber : chapter.number).slice(0,4);
            return String(Number.isSafeInteger(chapter.sourceNumber) ? chapter.sourceNumber : chapter.number);
        }

        // Contiguous groups preserve manuscript order, including repeated part names.
        function renderChapterTree(chapters, renderEntry, matches = () => true, active = -1, expanded = new Map(), searching = false) {
            const root = { children: [] };
            let stack = [root], previous = [];
            chapters.forEach((chapter, index) => {
                const path = String(chapter.part || '').split(/\s+›\s+/u).map(x => x.trim()).filter(Boolean);
                let shared = 0;
                const normPart = s => String(s || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
                while (shared < path.length && previous[shared] !== undefined && normPart(path[shared]) === normPart(previous[shared])) shared++;
                stack = stack.slice(0, shared + 1);
                for (let level = shared; level < path.length; level++) {
                    const node = { title: path[level], key: `${index}:${level}`, children: [] };
                    stack.at(-1).children.push(node);
                    stack.push(node);
                }
                stack.at(-1).children.push({ chapter, index });
                previous = path;
            });
            const containsActive = node => node.chapter ? node.index === active : node.children.some(containsActive);
            const render = node => {
                if (node.chapter) return matches(node.chapter, node.index) ? renderEntry(node.chapter, node.index) : '';
                const content = node.children.map(render).join('');
                if (!content || !node.title) return content;
                const open = searching || containsActive(node) || (expanded.get(node.key) ?? true);
                return `<details class="chapter-tree-group" data-group-key="${node.key}" ${open ? 'open' : ''}><summary class="reading-meta">${escapeHTML(node.title)}</summary><div class="chapter-tree-children">${content}</div></details>`;
            };
            return render(root);
        }

        function chapterDuration(chapter) {
            let metrics = chaptersBySource.get(chapter);
            if (!metrics) {
                const words = countWords(chapter.content);
                metrics = { words, minutes: Math.max(1, Math.round(words / 230)) };
                chaptersBySource.set(chapter, metrics);
            }
            return metrics;
        }

        function actionAttrs(action, storyId, index) {
            return `data-action="${action}"${storyId === undefined ? '' : ` data-story="${escapeHTML(storyId)}"`}${index === undefined ? '' : ` data-index="${escapeHTML(index)}"`}`;
        }

        function chooseTab(element, active) {
            element.setAttribute('aria-pressed', String(active));
            element.classList.toggle('bg-[#162c3d]', active);
            element.classList.toggle('text-white', active);
        }


        function bookCover(story) {
            const coverIndex = ['cover-sea-1', 'cover-sea-2', 'cover-sea-3', 'cover-sea-4'].indexOf(story.coverClass);
            const cover = coverIndex < 0 ? 0 : coverIndex;
            const image = trustedImage(story.coverImage) ? story.coverImage : '';
            if (privateLibrary && !image) {
                return `<span class="book-cover text-cover" aria-hidden="true">
                    <span class="archival-kicker"><span>TXK</span><span>Ấn bản lưu trữ</span></span>
                    <span><span class="book-author">${escapeHTML(story.author || 'Thanh Xuân Ký')}</span><span class="book-name">${escapeHTML(story.title)}</span></span>
                    <span class="archival-colophon">${escapeHTML(story.genre || 'Tuyển tập văn học')}</span>
                </span>`;
            }
            const name = story.id === 'ngay-do-chung-ta-cua-thanh-xuan' && story.title === DEFAULT_STORIES[0].title
                ? 'Ngày Đó,<em>Chúng Ta Của<br>Thanh Xuân</em>'
                : escapeHTML(story.title);
            return `<span class="book-cover ${image ? 'with-image' : ''}" data-cover="cover-sea-${cover + 1}" aria-hidden="true">
                <span class="book-face">
                    <img class="book-sea" src="${escapeHTML(image || coverPhotos[cover])}" ${image ? `data-cover-fallback="${cover}"` : ''} alt="" width="510" height="700" decoding="async">
                    ${image ? '' : `<span class="book-lettering"><span class="book-author">${escapeHTML(story.author)}</span><span class="book-name">${name}</span></span>
                    <span class="book-series">Thanh Xuân Ký</span>`}
                </span>
            </span>`;
        }

        function physicalBookMarkup(story, { compact = false } = {}) {
            const spineTitle = escapeHTML(displayExcerpt((story?.title || 'Thanh Xuân Ký').normalize('NFC'), 34));
            return `<span class="book-3d${compact ? ' book-3d--compact' : ''}" aria-hidden="true">
                <span class="book-3d-back"></span>
                <span class="book-3d-pages"></span>
                <span class="book-3d-top"></span>
                <span class="book-3d-spine-face"><span class="book-3d-spine-title">${spineTitle}</span></span>
                <span class="book-3d-front">${bookCover(story)}<span class="book-3d-sheen"></span></span>
            </span>`;
        }

        function setupCoverFallbacks(container) {
            container.querySelectorAll('img[data-cover-fallback]').forEach(image => {
                const fallback = () => {
                    if (!privateLibrary) { image.src = coverPhotos[Number(image.dataset.coverFallback)]; return; }
                    const cover = image.closest('.book-cover');
                    cover.classList.add('unavailable-cover');
                    image.hidden = true;
                    cover.insertAdjacentText('beforeend', 'Ảnh bìa chưa mở được');
                };
                image.addEventListener('error', fallback, { once: true });
                if (image.complete && !image.naturalWidth) fallback();
            });
        }

        function openMainContents(view = 'toc') {
            const primary = primaryStory();
            if (primary) openStoryDetail(primary.id, view);
        }

        function readMainChronicle() {
            const primary = primaryStory();
            if (primary?.chapters.length) openReader(primary.id, 0);
        }

        function resumeMainChronicle() {
            const story = primaryStory();
            if (!story?.chapters.length) return;
            const saved = readLocal('txk_progress_by_work_v1', {})[story.id] || resume;
            const index = resumeChapterIndex(story, saved);
            openReader(story.id, index >= 0 ? index : 0, { resume: index >= 0 });
        }

        const displayGraphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('vi', { granularity: 'grapheme' }) : null;
        function displayExcerpt(value, limit) {
            const text = String(value || '').replace(/\s+/gu, ' ').trim();
            const graphemes = displayGraphemes ? [...displayGraphemes.segment(text)].map(token => token.segment)
                : text.match(/\P{M}\p{M}*|\p{M}+/gu) || [];
            if (graphemes.length <= limit) return text;
            const piece = graphemes.slice(0, limit).join('');
            const lastSpace = piece.lastIndexOf(' ');
            return (lastSpace > limit * .64 ? piece.slice(0, lastSpace) : piece).trimEnd() + '…';
        }

        function plainExcerpt(value, limit) {
            const raw = String(value || '')
                .replace(/^\s{0,3}#{1,6}\s+/gmu, '')
                .replace(/^\s*[-*+]\s+/gmu, '')
                .replace(/\*\*\*([^*\r\n]+?)\*\*\*/gu, '$1')
                .replace(/\*\*([^*\r\n]+?)\*\*/gu, '$1')
                .replace(/__([^_\r\n]+?)__/gu, '$1')
                .replace(/~~([^~\r\n]+?)~~/gu, '$1')
                .replace(/(?<!\*)\*([^*\r\n]+?)\*(?!\*)/gu, '$1')
                .replace(/^\s*\*\s*/gmu, '')
                .replace(/[*_~]{2,}/gu, '');
            return displayExcerpt(raw, limit);
        }

        function castForStory(story) {
            return STORY_CAST_LORE[story?.id] || (story && foldText(story.title) === foldText(DEFAULT_STORIES[0].title)
                ? STORY_CAST_LORE[DEFAULT_STORIES[0].id] : undefined);
        }

        function openChronicleCast() {
            const chronicle = primaryStory();
            if (castForStory(chronicle)) openStoryDetail(chronicle.id, 'cast');
        }

        const originalHeroDescription = byId('hero-description').textContent;

        function formatDisplayTitleVN(rawTitle) {
            const clean = String(rawTitle || '').normalize('NFC').trim();
            if (!clean) return '';
            // Pure presentation helper: normalizes inconsistent mixed-case titles (e.g. "Ngày đó, Chúng Ta của thanh xuân")
            // into balanced Vietnamese Title Case without ever mutating stored story/chapter strings.
            return clean.replace(/(^|[\s—–\-/“"'(])(\p{L})(\p{L}*)/gu, (match, prefix, first, rest) => {
                const word = first + rest;
                if (/^[IVXLCDM]{2,6}$/u.test(word) || (word === word.toLocaleUpperCase('vi-VN') && word.length <= 4 && word.length >= 2)) {
                    return prefix + word;
                }
                return prefix + first.toLocaleUpperCase('vi-VN') + rest.toLocaleLowerCase('vi-VN');
            });
        }
        globalThis.formatDisplayTitleVN = formatDisplayTitleVN;

        function renderFeaturedHeroCard() {
            const button = byId('featured-hero-card');
            const story = primaryStory();
            const defaultStory = DEFAULT_STORIES[0];
            const original = story?.id === defaultStory.id;
            const title = story?.title || 'Thanh Xuân Ký';
            byId('hero-title').textContent = formatDisplayTitleVN(title);
            byId('hero-author').textContent = story?.author || 'Thanh Xuân Ký';
            const synopsis = original && story.synopsis === defaultStory.synopsis
                ? originalHeroDescription : story?.synopsis || (story ? '' : SITE_LIBRARY_API
                    ? 'Các tác phẩm sẽ xuất hiện khi thư viện trực tuyến sẵn sàng.' : 'Tủ truyện chưa có tác phẩm.');
            const excerpt = displayExcerpt(synopsis, 174);
            byId('hero-description').textContent = excerpt;
            const more = byId('hero-about');
            more.hidden = !story || !excerpt.endsWith('…');
            more.onclick = story ? () => openStoryDetail(story.id, 'about') : null;
            button.innerHTML = story ? physicalBookMarkup(story) : '';
            button.hidden = !story;
            button.disabled = !story;
            byId('hero-visual').classList.toggle('hero-visual-empty', !story);
            byId('hero-read').disabled = !story?.chapters.length;
            byId('hero-toc').disabled = !story;
            byId('overview-cast').hidden = !castForStory(story);
            if (!story) return;
            button.onclick = () => openStoryDetail(story.id, 'toc', button);
            button.setAttribute('aria-label', `Mục lục: ${story.title}`);
            setupCoverFallbacks(button);

        }

        function renderStats() {
            let chapterCount = 0;
            let wordCount = 0;
            for (const story of stories) {
                chapterCount += story.chapters.length;
                story.chapters.forEach(chapter => { wordCount += chapterDuration(chapter).words; });
            }
            byId('stat-stories').textContent = String(stories.length).padStart(2, '0');
            byId('stat-chapters').textContent = String(chapterCount).padStart(2, '0');
            byId('stat-words').textContent = wholeNumber.format(wordCount);
        }

        function resumeChapterIndex(story, data) {
            const byChapterId = chapterIndexById(story, data?.chapterId);
            if (byChapterId >= 0) return byChapterId;
            if (data?.chapterId) return -1;
            return Number.isInteger(data?.chapterIndex) && story?.chapters[data.chapterIndex]
                ? data.chapterIndex : -1;
        }

        function renderResumeBar() {
            const bar = byId('resume-reading-bar');
            const story = storyById(resume?.storyId);
            const index = resumeChapterIndex(story, resume);
            renderReadingBridge(story,index);
            syncPublicationReading();
            bar.classList.toggle('hidden', index < 0);
            if (index < 0) return;
            bar.innerHTML = `<button class="resume-link" ${actionAttrs('resume', story.id, index)}>
                <span><span class="reading-meta">Đọc tiếp · ${escapeHTML(chapterLabel(story.chapters[index]))}</span>
                <strong>${escapeHTML(story.chapters[index].title)}</strong></span>${icon('arrow')}</button>`;
            { const bar=byId('resume-reading-bar'),button=bar.querySelector('.resume-link');if(!button||!resume)return;const story=storyById(resume.storyId);if(!story)return;const copy=button.firstElementChild;if(copy)copy.classList.add('v9-resume-copy');if(story.coverImage&&/^data:image\//.test(story.coverImage)){const cover=document.createElement('img');cover.src=story.coverImage;cover.alt='';cover.className='v9-resume-cover';cover.width=38;cover.height=56;button.prepend(cover);}const current=readLocal('txk_progress_by_work_v1',{})[story.id]||resume;if(Number.isFinite(current.fraction)&&copy){const fraction=Math.max(0,Math.min(1,current.fraction));const track=document.createElement('span');track.className='v9-resume-progress';track.setAttribute('role','progressbar');track.setAttribute('aria-label','Tiến độ chương');track.setAttribute('aria-valuenow',String(Math.round(fraction*100)));track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');const fill=document.createElement('i');fill.style.width=(fraction*100)+'%';track.append(fill);copy.append(track);} }
        }

        function renderReadingBridge(resumedStory,index) {
            const story = index >= 0 ? resumedStory : primaryStory();
            const chapter = story?.chapters[index >= 0 ? index : 0];
            const targets = [byId('atmosphere-read'),byId('colophon-read')];
            byId('atmosphere-reading-context').hidden = !chapter;
            for (const button of targets) {
                button.hidden = !chapter;
                if (chapter) {
                    button.dataset.storyId = story.id;
                    button.dataset.chapterId = chapter.id;
                }
            }
            if (!chapter) return;
            const action = index >= 0 ? 'Đọc tiếp' : 'Bắt đầu đọc';
            byId('atmosphere-reading-work').textContent = story.title;
            byId('atmosphere-reading-chapter').textContent = chapter.title;
            targets[0].querySelector('span').textContent = action;
            const position = readLocal('txk_progress_by_work_v1',{})[story.id];
            const percent = position?.chapterId === chapter.id && Number.isFinite(position.fraction)
                ? Math.round(Math.min(1,Math.max(0,position.fraction)) * 100) : 0;
            const progress = targets[1].querySelector('.colophon-reading-progress');
            progress.hidden = percent === 0;
            progress.style.setProperty('--reading-completion',`${percent}%`);
            byId('colophon-read-label').textContent = percent > 0 ? `${action} · ${percent}%` : action;
            byId('colophon-read-title').textContent = chapter.title;
            byId('colophon-read-work').textContent = story.title;
        }

        function openAtmosphereReading(button) {
            const story = storyById(button.dataset.storyId);
            const index = chapterIndexById(story,button.dataset.chapterId);
            if (index >= 0) openReader(story.id,index,{ resume:resume?.chapterId === button.dataset.chapterId });
        }

        function foldText(text) {
            return String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd');
        }

        function foldedMatch(source, needle, index) {
            // Map folded character offsets back to the original Vietnamese text, including combining marks.
            let plainIndex = 0;
            let offset = 0;
            let start = 0;
            let end = source.length;
            for (const char of source) {
                const length = foldText(char).length;
                if (plainIndex <= index && length) start = offset;
                if (plainIndex >= index + needle.length && length) { end = offset; break; }
                offset += char.length;
                plainIndex += length;
            }
            return { start, end };
        }

        function chapterMatches(query) {
            if (!query) return { entries: [], ids: new Set() };
            const entries = [];
            const ids = new Set();
            for (const story of stories) {
                if ([story.title, story.genre, story.author, story.synopsis].some(value => foldText(value).includes(query))) ids.add(story.id);
                story.chapters.forEach((chapter, index) => {
                    const metrics = chapterDuration(chapter);
                    if (metrics.foldedText === undefined) {
                        metrics.foldedText = foldText(chapter.content);
                        metrics.foldedTitle = foldText(chapter.title);
                    }
                    const titleAt = metrics.foldedTitle.indexOf(query);
                    const position = titleAt < 0 ? metrics.foldedText.indexOf(query) : -1;
                    if (titleAt < 0 && position < 0) return;
                    ids.add(story.id);
                    entries.push({ story, chapter, index, titleAt, position });
                });
            }
            return { entries, ids };
        }

        function matchedSnippet(text, range) {
            const from = Math.max(0, range.start - 56);
            const to = Math.min(text.length, Math.max(range.end + 90, from + 142));
            return `${from ? '…' : ''}${escapeHTML(text.slice(from, range.start))}<mark>${escapeHTML(text.slice(range.start, range.end))}</mark>${escapeHTML(text.slice(range.end, to))}${to < text.length ? '…' : ''}`;
        }

        function renderFullTextSearchResults(query, entries) {
            const panel = byId('fulltext-search-results');
            panel.classList.toggle('hidden', !query);
            if (!query) { panel.replaceChildren(); return; }
            panel.innerHTML = `<h3>${entries.length ? `${wholeNumber.format(entries.length)} chương khớp từ khóa` : 'Không tìm thấy chương khớp từ khóa'}</h3>
                ${entries.slice(0, searchLimit).map(({ story, chapter, index, titleAt, position }) => {
                    const matchTitle = titleAt >= 0;
                    const source = matchTitle ? chapter.title : chapter.content;
                    const range = foldedMatch(source, query, matchTitle ? titleAt : position);
                    return `<button class="search-result" ${actionAttrs('search-read', story.id, index)}>
                        <span class="reading-meta">${escapeHTML(story.title)} · ${escapeHTML(chapterLabel(chapter))}</span>
                        <strong>${matchTitle ? matchedSnippet(chapter.title, range) : escapeHTML(chapter.title)}</strong>
                        <p>${matchTitle ? escapeHTML(chapter.content.trim().slice(0, 143)) : matchedSnippet(chapter.content, range)}</p>
                    </button>`;
                }).join('')}
                ${entries.length > searchLimit ? '<button type="button" class="text-action" data-action="more-search">Xem thêm kết quả →</button>' : ''}`;
        }

        function renderGenreFilters() {
            const filters = byId('genre-filters');
            const values = [...new Set(stories.map(story => story.genre).filter(Boolean))];
            if (!values.includes(activeGenre)) activeGenre = null;
            const labels = new Map([['Dòng Chính • Thanh Xuân', 'Dòng chính'], ['Ngoại Truyện', 'Ngoại truyện'], ['Tản Văn & Âm Nhạc', 'Tản văn & âm nhạc']]);
            filters.innerHTML = [null, ...values].map(value => `<button type="button" ${actionAttrs('genre', value ?? '')} aria-pressed="${activeGenre === value}">${escapeHTML(labels.get(value) || value || 'Tất cả')}</button>`).join('');
        }

        function renderStoriesGrid() {
            const grid = byId('stories-grid');
            const previous = new Map([...grid.querySelectorAll('[data-tx8-story]')].map(el=>[el.dataset.tx8Story,el.getBoundingClientRect()]));
            const query = foldText(searchQuery.trim());
            const { entries, ids } = chapterMatches(query);
            renderFullTextSearchResults(query, entries);
            const primary = primaryStory();
            const filtered = stories.filter(story => (!activeGenre || story.genre === activeGenre) && (!query || ids.has(story.id)));
            const order = byId('library-sort').value;
            const wasPrimary = filtered.indexOf(primary);
            if (order === 'title') filtered.sort((a, b) => a.title.localeCompare(b.title, 'vi'));
            else if (order === 'latest') {
                const dateOf = story => story.chapters.reduce((latest, chapter) => chapter.date > latest ? chapter.date : latest, '');
                const dates = new Map(filtered.map(story => [story, dateOf(story)]));
                filtered.sort((a, b) => dates.get(b).localeCompare(dates.get(a)) || a.title.localeCompare(b.title, 'vi'));
            } else if (wasPrimary > 0) filtered.unshift(...filtered.splice(wasPrimary, 1));
            grid.removeAttribute('data-bento');
            const admin = isAdminUser();
            const finishedMap = readLocal('tx8_completed', {});
            const openedSet = new Set(readingStats?.chaptersRead || []);
            const progressMap = readLocal('txk_progress_by_work_v1', {});
            grid.innerHTML = filtered.map((story, galleryIndex) => {
                const isPrimary = primary === story && order === 'featured';
                const latest = story.chapters.at(-1);
                const chapterTotal = story.chapters.length;
                const words = story.chapters.reduce((total, chapter) => total + chapterDuration(chapter).words, 0);
                const doneCount = story.chapters.filter(c => finishedMap[c.id]).length;
                const seenCount = story.chapters.filter(c => openedSet.has(c.id)).length;
                const workProg = progressMap[story.id];
                const progPct = chapterTotal ? Math.min(100, Math.round(((doneCount + (workProg?.fraction && !finishedMap[workProg.chapterId] ? workProg.fraction : 0)) / chapterTotal) * 100)) : 0;
                const hasProgress = doneCount > 0 || seenCount > 0 || progPct > 0;
                const tone = /^cover-sea-[1-4]$/u.test(story.coverClass) ? story.coverClass.at(-1) : '1';
                const workHint = foldText(`${story.title} ${story.genre}`);
                const kind = workHint.includes('tu tru khai hoan') ? 'cycle'
                    : /dac biet|di chuc|bao cao/u.test(workHint) ? 'special'
                    : /ngoai truyen|ky uc|phu chuong/u.test(workHint) ? 'supplement' : 'chronicle';
                const kindLabels = {
                    cycle: 'Ấn bản thiên cầu',
                    special: 'Ấn bản đặc biệt',
                    supplement: 'Ngoại truyện & Tản văn',
                    chronicle: isPrimary ? 'Trường thiên trung tâm' : 'Tuyển tập chính'
                };
                return `<article class="story-surface ${isPrimary ? 'primary-story' : ''}" data-tx8-story="${escapeHTML(story.id)}" data-cover-tone="${tone}" data-story-kind="${kind}">
                    <div class="story-index-bar">
                        <span class="shelf-number" aria-hidden="true">${String(galleryIndex + 1).padStart(2, '0')}</span>
                        <span class="story-kind-pill">${escapeHTML(story.genre || kindLabels[kind])}</span>
                    </div>
                    <div class="story-cover-well">
                        <button type="button" class="cover-action" ${actionAttrs('detail', story.id)} aria-label="Mục lục: ${escapeHTML(story.title)}">
                            <span class="book-motion">${physicalBookMarkup(story, { compact: !isPrimary })}</span>
                        </button>
                    </div>
                    <div class="story-info">
                        <h3>${escapeHTML(story.title)}</h3>
                        <div class="story-author">${escapeHTML(story.author)}${story.status ? ` · ${escapeHTML(story.status)}` : ''}</div>
                        <p class="r3-synopsis">${escapeHTML(plainExcerpt(story.synopsis, isPrimary ? 235 : 158))}</p>
                        <div class="reading-meta">${wholeNumber.format(chapterTotal)} chương &amp; bài · ${wholeNumber.format(words)} từ</div>
                        ${hasProgress ? `<div class="story-progress" role="progressbar" aria-label="Tiến độ đọc ${escapeHTML(story.title)}" aria-valuenow="${Math.max(progPct, 4)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${Math.max(progPct, 4)}%"></span><small>${doneCount ? `${doneCount}/${chapterTotal} chương xong` : `Đã mở ${seenCount} chương`}</small></div>` : ''}
                        <div class="book-actions">
                            ${latest ? `<button type="button" class="${isPrimary ? 'primary-button' : 'secondary-button'}" ${actionAttrs('read', story.id, 0)}>${isPrimary ? 'Đọc từ đầu' : 'Đọc truyện'}</button>` : ''}
                            ${txWorkResumeButton(story)}
                            <button type="button" class="text-action" ${actionAttrs('detail', story.id)}>Mục lục</button>
                            ${admin ? `<button class="text-action" ${actionAttrs('cover', story.id)}>Đổi bìa</button><button class="text-action" ${actionAttrs('word', story.id)}>Nhập bản thảo</button>` : ''}
                        </div>
                        ${isPrimary && latest ? `<button class="story-latest" ${actionAttrs('read', story.id, chapterTotal - 1)}><span>Chương mới nhất</span><strong class="story-latest-title">${escapeHTML(latest.title)}</strong></button>` : ''}
                    </div>
                </article>`;
            }).join('') || `<p class="empty-message">${stories.length ? 'Không có tác phẩm phù hợp.' : 'Tủ truyện chưa có tác phẩm.'}</p>`;
            txRenderNewWorks(primary);
            setupCoverFallbacks(grid);
            applyPublicationColors(grid);
            if(!motionPreference.matches) for(const el of grid.querySelectorAll('[data-tx8-story]')) {
                const old=previous.get(el.dataset.tx8Story), now=el.getBoundingClientRect();
                if(old && Math.abs(old.top-now.top)+Math.abs(old.left-now.left)>2 && now.bottom>0 && now.top<innerHeight) el.animate([{transform:`translate(${old.left-now.left}px,${old.top-now.top}px)`},{transform:'none'}],{duration:250,easing:'cubic-bezier(.2,.8,.2,1)'});
            }
        }

        function renderTimelineStoryOptions() {
            const select = byId('timeline-story-filter');
            const previous = select.value;
            select.replaceChildren(new Option('Tất cả tác phẩm', 'all'), ...stories.map(story => new Option(story.title, story.id)));
            select.value = storyById(previous) ? previous : 'all';
        }


        function renderAll() {
            renderFeaturedHeroCard();
            renderStats();
            renderResumeBar();
            if (typeof globalThis.txkSyncMiniPlayer === 'function') globalThis.txkSyncMiniPlayer();
            renderGenreFilters();
            renderStoriesGrid();
            renderTimelineStoryOptions();
            renderTimeline();
            updateBookmarkBadges();
        }

        function syncPermissionUI() {
            const admin = isAdminUser();
            ['nav-publish-btn', 'timeline-admin-btn', 'reader-admin-next-write', 'reader-admin-edit-btn', 'reader-inline-edit-btn'].forEach(id => {
                const el = byId(id);
                if (el) el.classList.toggle('hidden', !admin);
            });
            document.documentElement.toggleAttribute('data-txk-admin', admin);
            const label = byId('account-nav-label');
            label.textContent = admin ? 'Quản trị' : currentUser?.name?.slice(0, 13) || 'Tài khoản';
        }

        function openStoryDetail(storyId, view = 'toc', opener) {
            const story = storyById(storyId);
            if (!story) return;
            const cover = opener?.querySelector('.book-cover');
            revealEdition(cover, () => {
                detailStoryId = storyId;
                detailView = view === 'cast' && castForStory(story) ? 'cast' : 'toc';
                refreshDetailModal(true);
                openModal('story-detail-modal');
                return document.querySelector('#story-detail-content .detail-lead > .book-cover');
            });
        }

        function refreshDetailModal(force = false) {
            if (!force && !byId('story-detail-modal').classList.contains('open')) return;
            const story = storyById(detailStoryId);
            if (!story) { closeModal('story-detail-modal'); return; }
            const container = byId('story-detail-content');
            container.dataset.storyId = story.id;
            stopSoundtrackPlayer(byId('story-soundtrack-player'));
            const track = getSoundtrack(story);
            const hasCast = Boolean(castForStory(story));
            const admin = isAdminUser();
            const sections = detailView === 'cast' && hasCast ? renderCast(story) : renderDetailToc(story, admin);
            container.innerHTML = `<div class="detail-lead">
                ${bookCover(story)}
                <div><p class="reading-meta">${escapeHTML(story.genre)}</p><h2>${escapeHTML(story.title)}</h2>
                <p class="font-ui text-xs font-semibold mt-2">${escapeHTML(story.author)} · ${escapeHTML(story.status)}</p>
                <p class="synopsis">${escapeHTML(story.synopsis)}</p>
                <div class="book-actions">
                    ${story.chapters.length ? `<button class="ocean-btn" ${actionAttrs('read', story.id, 0)}>Đọc từ đầu</button>` : ''}
                    ${admin ? `<button class="text-action" ${actionAttrs('cover', story.id)}>Đổi ảnh bìa</button>
                        ${story.coverImage ? `<button class="text-action" ${actionAttrs('remove-cover', story.id)}>Dùng bìa mặc định</button>` : ''}` : ''}
                </div></div>
            </div>
            ${track ? `<div class="detail-soundtrack">
                <button class="detail-soundtrack-button" ${actionAttrs('story-soundtrack', story.id)} aria-expanded="false" aria-controls="story-soundtrack-player">
                    <span class="detail-soundtrack-icon">${icon('play')}</span><span><span class="detail-soundtrack-label">Nhạc nền tác phẩm</span><strong>${escapeHTML(track.title)}</strong></span>
                </button>
                <div id="story-soundtrack-player" class="detail-soundtrack-player hidden"></div>
            </div>` : ''}
            ${hasCast ? `<div class="segmented w-fit font-ui" aria-label="Thông tin tác phẩm">
                <button ${actionAttrs('detail', story.id)} aria-pressed="${detailView === 'toc'}">Mục lục</button>
                <button ${actionAttrs('cast', story.id)} aria-pressed="${detailView === 'cast'}">Nhân vật &amp; Ký ức</button>
            </div>` : ''}
            ${admin ? `<div class="book-actions font-ui"><button class="secondary-button" ${actionAttrs('word', story.id)}>Nhập bản thảo</button><button class="secondary-button" ${actionAttrs('add-chapter', story.id)}>Đăng chương</button><button class="secondary-button" ${actionAttrs('edit-story', story.id)}>Sửa văn án</button></div>` : ''}
            ${sections}`;
            setupCoverFallbacks(container);
        }

        function renderDetailToc(story, admin) {
            return `<div class="detail-list" aria-label="Danh sách chương">
                ${renderChapterTree(story.chapters, (chapter, index) => `<div class="detail-chapter">
                    <button ${actionAttrs('read', story.id, index)}>
                        <span class="reading-meta">${escapeHTML(chapterLabel(chapter))} · ${escapeHTML(formatDateVN(chapter.date))}</span>
                        <strong>${escapeHTML(chapter.title)}</strong>
                    </button>
                    ${admin ? `<button class="text-action" ${actionAttrs('edit', story.id, index)}>Sửa</button>
                    <button class="text-action" ${actionAttrs('delete-chapter', story.id, index)}>Xóa</button>` : ''}
                </div>`) || '<p class="empty-message">Tác phẩm chưa có chương.</p>'}
            </div>`;
        }

        function renderCast(story) {
            return castForStory(story).map(person => `<article class="cast-entry">
                <h3>${escapeHTML(person.name)}</h3><p class="reading-meta">${escapeHTML(person.era)} · ${escapeHTML(person.role)}</p>
                <p class="font-ui text-xs mt-1">${escapeHTML(person.alias)}</p>
                <p class="font-times text-lg mt-1">${escapeHTML(person.desc)}</p>
                <div class="book-actions">${person.chapters.map(number => {
                    const index = story.chapters.findIndex(chapter => !['special', 'extra'].includes(chapter.chapterKind) && Number(chapter.sourceNumber ?? chapter.number) === number);
                    return index < 0 ? '' : `<button class="text-action" ${actionAttrs('read', story.id, index)}>Chương ${number}</button>`;
                }).join('')}</div>
            </article>`).join('');
        }


        let oceanPalette;
        let backdropMode = 'photo';
        let customOceanPhotoUrl = '';
        let customPhotoRequest = 0;
        function setGlassOpacity(value, persist = true) {
            const alpha = Math.max(.48, Math.min(.90, Number(value) || .72));
            document.documentElement.style.setProperty('--glass-face-alpha', (.12 + (alpha - .48) * .52).toFixed(3));
            document.documentElement.style.setProperty('--glass-alpha', alpha);
            byId('glass-alpha-slider').value = alpha;
            if (persist) writeSetting(GLASS_ALPHA_KEY, alpha);
        }

        async function handleCustomOceanPhotoUpload(event) {
            const input = event.target;
            const file = input.files?.[0];
            input.value = '';
            if (!file) return;
            const request = ++customPhotoRequest;
            try {
                const image = await compressImageFile(file, 3840, .86);
                if (request !== customPhotoRequest) return;
                if (!await idbSet(CUSTOM_OCEAN_BG_KEY, image)) throw new Error('Không lưu được ảnh biển.');
                if (request !== customPhotoRequest) return;
                customOceanPhotoUrl = image;
                setBackdropMode('photo', false);
                showToast('Đã lưu ảnh biển riêng.');
            } catch (error) {
                showToast(error.message || 'Không đọc được ảnh biển.', 'warning');
            }
        }

        function toggleZenOceanView(force) {
            const zen = typeof force === 'boolean' ? force : !document.body.classList.contains('zen-ocean-mode');
            document.body.classList.toggle('zen-ocean-mode', zen);
            byId('zen-ocean-btn').setAttribute('aria-pressed', String(zen));
            byId('zen-ocean-btn').textContent = zen ? 'Hiện nội dung' : 'Ngắm cảnh';
            const page = byId('page-surface');
            page.querySelector('main').inert = zen;
            page.querySelector('footer').inert = zen;
            if (zen) toggleOceanDock(false);
        }

        const readerThemes = ['white-sea', 'ivory', 'mist', 'midnight'];
        const readerMeasures = { 'max-w-xl': '60ch', 'max-w-2xl': '68ch', 'max-w-4xl': '74ch' };
        const readerFonts = { serif: 'var(--ui-serif)', display: 'var(--display)', sans: 'var(--interface)' };
        const scrollSpeeds = [20, 44, 94];
        const readerPrefs = { theme: 'white-sea', widthClass: 'max-w-2xl', fontSize: 21, lineHeight: 1.85, fontFamily: 'serif', authorsCut: true, speed: 1 };
        let readerStory = null;
        let readerChapter = null;
        let readerIndex = 0;
        let readerSearch = null;
        let lastReaderScroll = 0;
        let pendingScrollFrame = 0;
        let resumeTimer = 0;
        let selectionFrame = 0;
        let currentSelection = null;
        let autoScrollFrame = 0;
        let autoScrollLastTime = 0;
        let autoScrollPosition = 0;
        let autoScrollActive = false;
        let touchStart = null;
        let readingTimerInterval = 0;
        let soundtrack = null;
        const SOUNDTRACK_VOLUME_KEY = 'thanhxuanky_soundtrack_volume_v1';
        let quoteCardState = null;
        let quoteRender = Promise.resolve(false);

        function applyReaderPreferences(prefs) {
            setReaderTheme(prefs.theme, false);
            setReaderWidth(prefs.widthClass, false);
            setReaderFontSize(prefs.fontSize, false);
            setReaderLineHeight(prefs.lineHeight, false);
            setReaderFontFamily(prefs.fontFamily || 'serif', false);
            setAutoScrollSpeed(prefs.speed, false);
            toggleAuthorsCut(prefs.authorsCut !== false, false);
        }

        function saveReaderPrefs() {
            writeLocal(READER_PREFS_KEY, readerPrefs);
        }

        function setReaderTheme(theme, persist = true) {
            const next = readerThemes.includes(theme) ? theme : 'white-sea';
            const changed = next !== readerPrefs.theme;
            const crossNight = (next === 'midnight') !== (readerPrefs.theme === 'midnight');
            readerPrefs.theme = next;
            const reader = byId('reader-modal');
            reader.toggleAttribute('data-theme-bridge',changed && crossNight);
            reader.classList.remove(...readerThemes.map(value => `reader-theme-${value}`));
            reader.classList.add(`reader-theme-${readerPrefs.theme}`);
            document.documentElement.classList.toggle('v9-reader-night', next === 'midnight');
            document.querySelectorAll('[data-reader-theme]').forEach(button => {
                button.setAttribute('aria-pressed', String(button.dataset.readerTheme === readerPrefs.theme));
            });
            if (persist) {
                saveReaderPrefs();
                if (changed && !motionPreference.matches) pulseReaderTheme(reader);
            }
        }

        function setReaderWidth(value, persist = true) {
            readerPrefs.widthClass = Object.hasOwn(readerMeasures, value) ? value : 'max-w-2xl';
            byId('reader-modal').style.setProperty('--measure', readerMeasures[readerPrefs.widthClass]);
            document.querySelectorAll('[data-reader-width]').forEach(button => {
                button.setAttribute('aria-pressed', String(button.dataset.readerWidth === readerPrefs.widthClass));
            });
            updateReadingProgress();
            if (persist) saveReaderPrefs();
        }

        function setReaderFontSize(value, persist = true) {
            const size = Math.max(16, Math.min(28, Number(value) || 21));
            readerPrefs.fontSize = size;
            byId('reader-modal').style.setProperty('--reader-font-size', `${size}px`);
            byId('reader-size-slider').value = size;
            byId('reader-size-label').textContent = `${size}px`;
            updateReadingProgress();
            if (persist) saveReaderPrefs();
        }

        function setReaderFontFamily(family, persist = true) {
            const next = Object.hasOwn(readerFonts, family) ? family : 'serif';
            readerPrefs.fontFamily = next;
            byId('reader-modal').style.setProperty('--reader-font-family', readerFonts[next]);
            document.querySelectorAll('[data-reader-font]').forEach(button => {
                button.setAttribute('aria-pressed', String(button.dataset.readerFont === next));
            });
            updateReadingProgress();
            if (persist) saveReaderPrefs();
        }

        function setReaderLineHeight(value, persist = true) {
            const height = Math.max(1.6, Math.min(2.3, Number(value) || 1.9));
            readerPrefs.lineHeight = height;
            byId('reader-modal').style.setProperty('--reader-leading', height);
            byId('reader-leading-slider').value = height;
            byId('reader-leading-label').textContent = String(height).replace('.', ',');
            updateReadingProgress();
            if (persist) saveReaderPrefs();
        }

        function toggleAuthorsCut(visible, persist = true) {
            readerPrefs.authorsCut = Boolean(visible);
            byId('authors-cut-toggle').checked = readerPrefs.authorsCut;
            byId('reader-body').classList.toggle('hide-author-cuts', !readerPrefs.authorsCut);
            updateReadingProgress();
            if (persist) saveReaderPrefs();
        }

        function toggleReaderSettings(force) {
            const panel = byId('reader-settings-panel');
            const trigger = byId('reader-settings-trigger');
            const open = typeof force === 'boolean' ? force : !panel.classList.contains('is-open');
            if (open) {
                globalThis.txkCloseCompanion?.(false);
                toggleReaderTOC(false, false);
                stopAutoScroll();
                showReaderToolbar();
            }
            if (!open && panel.contains(document.activeElement)) trigger.focus({ preventScroll: true });
            panel.classList.toggle('is-open', open);
            syncReaderPanelState();
            panel.inert = !open;
            trigger.setAttribute('aria-expanded', String(open));
            if (open) panel.querySelector('button').focus({ preventScroll: true });
        }

        function syncReaderPanelState() {
            document.documentElement.classList.toggle('reader-panel-open',
                byId('reader-settings-panel').classList.contains('is-open') ||
                byId('reader-toc-drawer').classList.contains('is-open') ||
                byId('txk-companion-drawer')?.hidden === false);
        }

        function toggleReaderTOC(force, restoreFocus = true) {
            const drawer = byId('reader-toc-drawer');
            const backdrop = byId('reader-toc-backdrop');
            const trigger = byId('reader-toc-trigger');
            const wasOpen = drawer.classList.contains('is-open');
            const open = typeof force === 'boolean' ? force : !wasOpen;
            if (open === wasOpen) return;
            if (open) {
                globalThis.txkCloseCompanion?.(false);
                toggleReaderSettings(false);
                stopAutoScroll();
                showReaderToolbar();
                byId('reader-toc-search').value = '';
                byId('reader-toc-filter').value = 'all';
                renderReaderTOC();
            }
            drawer.classList.toggle('is-open', open);
            syncReaderPanelState();
            backdrop.classList.toggle('is-open', open);
            byId('reader-modal').classList.toggle('has-toc-open', open);
            drawer.inert = !open;
            backdrop.inert = !open;
            byId('reader-scroll-area').inert = open;
            byId('reader-topbar').inert = open;
            trigger.setAttribute('aria-expanded', String(open));
            if (open) {
                // Focus the drawer without opening the mobile keyboard.
                drawer.querySelector('button').focus({ preventScroll: true });
                if (typeof playEditorialAccent === 'function') playEditorialAccent(drawer.querySelector('.toc-header'), 'drawer');
                drawer.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
            } else {
                if (typeof cancelEditorialAccent === 'function') cancelEditorialAccent(drawer.querySelector('.toc-header'));
                if (restoreFocus) trigger.focus({ preventScroll: true });
            }
        }

        function renderReaderTOC(query = '') {
            const needle = foldText(query.trim());
            const list = byId('reader-toc-list');
            const storyId = readerStory?.id || '';
            const filter = byId('reader-toc-filter').value;
            const searching = Boolean(needle) || filter !== 'all';
            const expanded = list.dataset.treeStory === storyId && !list.dataset.treeSearch
                ? new Map([...list.querySelectorAll('details[data-group-key]')].map(node => [node.dataset.groupKey, node.open])) : new Map();
            list.dataset.treeStory = storyId;
            list.dataset.treeSearch = searching ? 'active' : '';
            byId('reader-toc-story').textContent = readerStory?.title || '';
            const chapters = readerStory?.chapters || [];
            const finished = readLocal('tx8_completed',{});
            const opened = new Set(readingStats.chaptersRead);
            const saved = new Set(bookmarks.filter(bookmark => bookmark.storyId === storyId)
                .map(bookmark => chapters[resolveSavedChapter(bookmark,readerStory)]?.id));
            const matches = chapter => (filter !== 'saved' || saved.has(chapter.id)) && (filter !== 'finished' || finished[chapter.id])
                && (!needle || foldText(`${chapterLabel(chapter)} ${chapter.title} ${chapter.part || ''}`).includes(needle));
            list.innerHTML = renderChapterTree(chapters, (chapter, index) => {
                const special = ['special', 'extra'].includes(chapter.chapterKind);
                const states = [finished[chapter.id] ? 'Đã đọc xong' : opened.has(chapter.id) ? 'Đã mở' : '',saved.has(chapter.id) ? 'Đã lưu' : ''].filter(Boolean);
                const label = [chapterLabel(chapter),chapter.title,...states].join(' · ');
                return `<button class="toc-entry${special ? ' toc-special-entry' : ''}" ${actionAttrs('read', storyId, index)} aria-label="${escapeHTML(label)}" ${index === readerIndex ? 'aria-current="page"' : ''}>
                    <span class="reading-meta">${escapeHTML(chapterShortLabel(chapter))}</span><span class="toc-title-block"><span class="toc-title-text">${escapeHTML(chapter.title)}</span>${states.length ? `<small class="tx8-readmark">${states.join(' · ')}</small>` : ''}</span><svg class="icon toc-entry-arrow" aria-hidden="true"><use href="#i-arrow"/></svg>
                </button>`;
            },matches,readerIndex,expanded,searching) || '<p class="empty-message">Không có chương phù hợp.</p>';
            const chapter = chapters[readerIndex];
            byId('reader-toc-position-label').textContent = chapter ? `Đang đọc · ${chapterLabel(chapter)}` : '';
            byId('reader-toc-position-title').textContent = chapter?.title || '';
            byId('reader-toc-current').disabled = !chapter;
            const maximum = readingMaxScroll();
            byId('reader-toc-progress').value = maximum ? Math.round(byId('reader-scroll-area').scrollTop / maximum * 100) : 0;
            byId('v9-toc-summary').textContent = searching ? `${chapters.filter(matches).length} kết quả` : `${chapters.length} chương và mục`;
        }

        function showCurrentTOCEntry() {
            const search = byId('reader-toc-search'), filter = byId('reader-toc-filter');
            if (search.value || filter.value !== 'all') {
                search.value = '';
                filter.value = 'all';
                renderReaderTOC();
            }
            const row = byId('reader-toc-list').querySelector('[aria-current="page"]');
            if (!row) return;
            row.scrollIntoView({ block:'center',behavior:motionPreference.matches ? 'instant' : 'smooth' });
            row.focus({ preventScroll:true });
        }

        function proseBlocks(source) {
            const blocks = [];
            let offset = 0;
            function addPart(start, end) {
                const part = source.slice(start, end);
                let cursor = 0;
                const add = (from, to) => {
                    const raw = part.slice(from, to);
                    if (!raw.trim()) return;
                    const leading = raw.length - raw.trimStart().length;
                    blocks.push({ start: start + from + leading, text: raw.trim(), isPS: /^P\.?\s*S\.?\s*:/i.test(raw.trimStart()) });
                };
                for (const match of part.matchAll(/^[ \t]*P\.?[ \t]*S\.?[ \t]*:/gim)) {
                    if (match.index > cursor) add(cursor, match.index);
                    cursor = match.index;
                }
                add(cursor, part.length);
            }
            for (const separation of source.matchAll(/\r?\n[ \t]*\r?\n(?:[ \t]*\r?\n)*/g)) {
                addPart(offset, separation.index);
                const newlineCount = (separation[0].match(/\n/g) || []).length;
                if (newlineCount >= 3 && blocks.length && !blocks[blocks.length - 1].isSceneGap) {
                    blocks.push({ start: separation.index, text: '', isPS: false, isSceneGap: true });
                }
                offset = separation.index + separation[0].length;
            }
            addPart(offset, source.length);
            return blocks;
        }

        function resolveSavedChapter(entry, story) {
            const index = chapterIndexById(story, entry?.chapterId || entry?.chapId);
            if (index >= 0) return index;
            if (entry?.chapterId || entry?.chapId) return -1;
            const legacyIndex = Number(entry?.chapterIndex);
            return Number.isInteger(legacyIndex) && story?.chapters[legacyIndex] ? legacyIndex : -1;
        }

        function isChapterEntry(entry, story, chapter, index) {
            return entry?.storyId === story.id
                && (entry.chapterId || entry.chapId ? (entry.chapterId || entry.chapId) === chapter.id : Number(entry.chapterIndex) === index);
        }

        function highlightRange(entry, source) {
            const start = Number(entry.start);
            const end = Number(entry.end);
            if (Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end > start && end <= source.length
                && (!entry.anchor || source.slice(start, end) === entry.anchor)) return { start, end };
            const quote = entry.anchor || entry.text || entry.quote;
            const index = quote ? source.indexOf(quote) : -1;
            return index >= 0 ? { start: index, end: index + quote.length } : null;
        }

        function renderLiteraryDividerSVG(kind = 'scene', uid = 0) {
            const p = `txk-div-${kind}-${uid}`;
            if (kind === 'major') {
                return `<svg class="literary-ornament-svg literary-ornament-svg--major" viewBox="0 0 360 22" fill="none" focusable="false" aria-hidden="true">`
                    + `<defs>`
                    + `<linearGradient id="${p}-l" x1="8" y1="11" x2="146" y2="11" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="currentColor" stop-opacity="0"/><stop offset="0.55" stop-color="currentColor" stop-opacity="0.52"/><stop offset="1" stop-color="currentColor" stop-opacity="0.92"/></linearGradient>`
                    + `<linearGradient id="${p}-r" x1="214" y1="11" x2="352" y2="11" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="currentColor" stop-opacity="0.92"/><stop offset="0.45" stop-color="currentColor" stop-opacity="0.52"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient>`
                    + `</defs>`
                    + `<path d="M8 11H146" stroke="url(#${p}-l)" stroke-width="0.9" stroke-linecap="round"/>`
                    + `<path d="M214 11H352" stroke="url(#${p}-r)" stroke-width="0.9" stroke-linecap="round"/>`
                    + `<path class="ornament-accent-stroke" d="M68 14H142M218 14H292" stroke-width="0.5" stroke-opacity="0.45" stroke-linecap="round"/>`
                    + `<circle class="ornament-accent-fill" cx="154" cy="11" r="1.25"/>`
                    + `<circle class="ornament-accent-fill" cx="206" cy="11" r="1.25"/>`
                    + `<path d="M164 11C169 11 172 7.2 175.5 7.2C177.2 7.2 178.4 8.7 179.4 11C178.4 13.3 177.2 14.8 175.5 14.8C172 14.8 169 11 164 11Z" stroke="currentColor" stroke-width="0.78" stroke-opacity="0.72"/>`
                    + `<path d="M196 11C191 11 188 7.2 184.5 7.2C182.8 7.2 181.6 8.7 180.6 11C181.6 13.3 182.8 14.8 184.5 14.8C188 14.8 191 11 196 11Z" stroke="currentColor" stroke-width="0.78" stroke-opacity="0.72"/>`
                    + `<path class="ornament-diamond-outline" d="M180 3.4L186.6 11L180 18.6L173.4 11Z" stroke="currentColor" stroke-width="0.95"/>`
                    + `<path class="ornament-accent-fill" d="M180 7L183.1 11L180 15L176.9 11Z"/>`
                    + `</svg>`;
            }
            return `<svg class="literary-ornament-svg literary-ornament-svg--scene" viewBox="0 0 280 16" fill="none" focusable="false" aria-hidden="true">`
                + `<defs>`
                + `<linearGradient id="${p}-l" x1="10" y1="8" x2="118" y2="8" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="currentColor" stop-opacity="0"/><stop offset="0.55" stop-color="currentColor" stop-opacity="0.46"/><stop offset="1" stop-color="currentColor" stop-opacity="0.88"/></linearGradient>`
                + `<linearGradient id="${p}-r" x1="162" y1="8" x2="270" y2="8" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="currentColor" stop-opacity="0.88"/><stop offset="0.45" stop-color="currentColor" stop-opacity="0.46"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient>`
                + `</defs>`
                + `<path d="M10 8H118" stroke="url(#${p}-l)" stroke-width="0.82" stroke-linecap="round"/>`
                + `<path d="M162 8H270" stroke="url(#${p}-r)" stroke-width="0.82" stroke-linecap="round"/>`
                + `<circle class="ornament-accent-fill" cx="127" cy="8" r="1.15"/>`
                + `<circle class="ornament-accent-fill" cx="153" cy="8" r="1.15"/>`
                + `<path class="ornament-diamond-outline" d="M140 2.6L145.4 8L140 13.4L134.6 8Z" stroke="currentColor" stroke-width="0.9"/>`
                + `<path class="ornament-accent-fill" d="M140 5.5L142.5 8L140 10.5L137.5 8Z"/>`
                + `</svg>`;
        }

        function classifyLiterarySeparator(text) {
            const trimmed = (text || '').trim();
            if (!trimmed || trimmed.length > 36) return null;
            if (/^(?:={3,}|—{3,}|—(?:\s+—){2,}|\*{3}\s+\*{3}|[❖❦❧§](?:\s*[❖❦❧§])*)$/.test(trimmed)) return 'major';
            if (/^(?:-{3,}|\*{3,}|_{3,}|~{3,}|–{3,}|(?:[\*\-–—•·✦✧◦]\s+){2,}[\*\-–—•·✦✧◦]|[✦✧•·]{2,}|[✦✧])$/.test(trimmed)) return 'scene';
            return null;
        }

        function renderLiteraryProseHTML(source, { formats = [], marks = [], search = null, dropCap = true, adaptiveInk = false } = {}) {
            if (typeof source !== 'string' || !source) return '';
            const allFormats = [...txValidFormats(formats, source), ...txMarkdownFormats(source)];
            let dropCapPlaced = !dropCap;
            let lastWasDivider = false;
            let dividerUid = 0;
            const blocks = proseBlocks(source);
            return blocks.map((block, blockIndex) => {
                const { start, text, isPS, isSceneGap } = block;
                if (isSceneGap) {
                    const nextBlock = blocks[blockIndex + 1];
                    const nextIsSep = nextBlock && (nextBlock.isSceneGap || classifyLiterarySeparator(nextBlock.text));
                    if (lastWasDivider || !nextBlock || nextIsSep) return '';
                    lastWasDivider = true;
                    return `<div class="literary-fleuron literary-divider literary-divider--scene" role="separator" aria-hidden="true">${renderLiteraryDividerSVG('scene', ++dividerUid)}</div>`;
                }
                const end = start + text.length;
                const relevant = marks.filter(range => range.end > start && range.start < end);
                const activeSearch = search?.end > start && search.start < end ? search : null;
                const blockFormats = allFormats.filter(range => range.end > start && range.start < end);
                const allRanges = [...relevant, ...(activeSearch ? [activeSearch] : []), ...blockFormats];
                const bounds = [...new Set([start, end, ...allRanges.flatMap(range => [Math.max(start, range.start), Math.min(end, range.end)])])].sort((a, b) => a - b);
                const content = bounds.slice(0, -1).map((edge, index) => {
                    const value = txStyledText(source.slice(edge, bounds[index + 1]), blockFormats.filter(f => edge >= f.start && edge < f.end), adaptiveInk);
                    if (activeSearch && edge >= activeSearch.start && edge < activeSearch.end) return `<mark class="reader-search-mark">${value}</mark>`;
                    const hlRange = relevant.find(range => edge >= range.start && edge < range.end);
                    return hlRange ? `<mark class="reader-highlight-mark" data-hl-start="${hlRange.start}" data-hl-end="${hlRange.end}" tabindex="0" title="Chạm để bỏ tô vàng hoặc xuất ảnh">${value}</mark>` : value;
                }).join('');
                if (isPS) {
                    lastWasDivider = false;
                    return `<blockquote class="author-aside literary-postscript" data-start="${start}">${content}</blockquote>`;
                }
                const sepKind = classifyLiterarySeparator(text);
                if (sepKind) {
                    lastWasDivider = true;
                    return `<p class="literary-fleuron literary-divider literary-divider--${sepKind}" role="separator" data-start="${start}"><span class="tx-markup-token" aria-hidden="true">${content}</span>${renderLiteraryDividerSVG(sepKind, ++dividerUid)}</p>`;
                }
                lastWasDivider = false;
                const heading = /^(#{2,4})[ \t]+([^\n]+)$/.exec(text);
                if (heading) {
                    return `<p class="v9-md-heading literary-subheading" role="heading" aria-level="${heading[1].length}" data-md-prefix="${heading[1].length + 1}" data-start="${start}">${content}</p>`;
                }
                const lines = text.split(/\r?\n/);
                const isDialogue = /^[-–—―]\s*\S/.test(text);
                const isQuoteBlock = /^>\s+\S/.test(text) || (!dropCapPlaced && blockIndex === 0 && text.length < 220 && /^[“"«].+[”"»]$/.test(text));
                const isDateline = !isDialogue && text.length < 96 && /^(?:Đà Nẵng|Hà Nội|Sài Gòn|TP\.?\s*HCM|Huế|Hội An|Ngày\s+\d{1,2}|Tháng\s+\d{1,2}|Mùa\s+\p{L}+|\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4})\b.*[,—–:-]/iu.test(text);
                const isVerse = !isDialogue && lines.length >= 3 && lines.length <= 16 && lines.every(l => l.trim().length > 0 && l.trim().length <= 64);
                const isSectionLead = /^(?:CHƯƠNG|PHẦN|QUYỂN|HỒI|LỜI\s+MỞ\s+ĐẦU|NGOẠI\s+TRUYỆN|PHỤ\s+LỤC|TẬP)\b/iu.test(text) || (text.length <= 120 && text === text.toLocaleUpperCase('vi') && /\p{L}/u.test(text));
                const canDropCap = !dropCapPlaced && !isDialogue && !isQuoteBlock && !isDateline && !isVerse && !isSectionLead && text.length >= 48 && /^\p{L}/u.test(text);
                if (canDropCap) dropCapPlaced = true;
                const classes = [
                    'literary-paragraph',
                    isDialogue && 'literary-dialogue',
                    isQuoteBlock && 'literary-epigraph',
                    isDateline && 'literary-dateline',
                    isVerse && 'literary-verse',
                    canDropCap && 'literary-dropcap'
                ].filter(Boolean).join(' ');
                return `<p class="${classes}" data-start="${start}">${content}</p>`;
            }).join('');
        }
        globalThis.renderLiteraryProseHTML = renderLiteraryProseHTML;

        function finalizeLiteraryProseDOM(root) {
            if (!root) return;
            for (const p of [...root.querySelectorAll(':scope > p.v9-md-heading[data-md-prefix]')]) {
                const n = Number(p.dataset.mdPrefix) || 0;
                const first = p.firstChild;
                if (n > 0 && first?.nodeType === 3 && first.textContent.length >= n) {
                    const token = document.createElement('span');
                    token.className = 'tx-markup-token';
                    token.setAttribute('aria-hidden', 'true');
                    token.textContent = first.textContent.slice(0, n);
                    first.textContent = first.textContent.slice(n);
                    p.prepend(token);
                }
            }
        }
        globalThis.finalizeLiteraryProseDOM = finalizeLiteraryProseDOM;

        function renderReaderBody() {
            const source = readerChapter.content;
            const marks = highlights.filter(entry => isChapterEntry(entry, readerStory, readerChapter, readerIndex))
                .map(entry => highlightRange(entry, source)).filter(Boolean);
            const root = byId('reader-body');
            root.innerHTML = renderLiteraryProseHTML(source, {
                formats: readerChapter.formats,
                marks,
                search: readerSearch,
                dropCap: true,
                adaptiveInk: true
            });
            finalizeLiteraryProseDOM(root);
            txRenderReaderExtras();
        }

        function openReader(storyId, index, options = {}) {
            const direction=readerStory?.id===storyId?Math.sign(index-readerIndex):0;
            const story = storyById(storyId);
            const chapter = story?.chapters[index];
            if (!chapter) return;
            const journey = prepareReadingJourney(story,chapter,direction,options);
            const candidateResume=options.resume?(readLocal('txk_progress_by_work_v1',{})[storyId]||resume):null;
            const resumeOnEntry=candidateResume?.chapterId===chapter.id?candidateResume:null;
            if (!journey.entering && ['story-detail-modal','bookmarks-modal'].includes(topModalId())) closeModal(topModalId());
            const nextSoundtrack = getSoundtrack(story, chapter);
            const keepSoundtrack = Boolean(readerStory?.id === story.id && nextSoundtrack && soundtrack?.url.href === nextSoundtrack.url.href);
            const previousAudio=byId('reader-soundtrack-embed').querySelector('audio');
            const carryMusic=!!(readerStory?.id===story.id && !keepSoundtrack && previousAudio && !previousAudio.paused && nextSoundtrack?.source?.provider==='audio');
            if (readerChapter) finishReaderSession(keepSoundtrack);
            readerStory = story;
            readerChapter = chapter;
            readerIndex = index;
            readerSearch = null;
            if (options.search) {
                const needle = foldText(options.search.trim());
                const bodyMatch = needle ? foldText(chapter.content).indexOf(needle) : -1;
                if (bodyMatch >= 0 && !foldText(chapter.title).includes(needle)) readerSearch = foldedMatch(chapter.content, needle, bodyMatch);
            }
            if (options.highlight) readerSearch = highlightRange(options.highlight, chapter.content);
            const area = byId('reader-scroll-area');
            const heading = renderReaderChapter();
            byId('reader-note-text').value = '';
            renderChapterNotes();
            recordChapterRead(chapter.id);
            renderChapterSoundtrack(nextSoundtrack, keepSoundtrack);
            if(carryMusic){const playing=toggleSoundtrackPlayer(byId('soundtrack-play-btn'),byId('reader-soundtrack-embed'),nextSoundtrack,false);syncChapterMusicButtons(playing);}
            openModal('reader-modal');
            toggleReaderTOC(false, false);
            toggleReaderSettings(false);
            showReaderToolbar();
            area.scrollTop = 0;
            heading.focus({ preventScroll: true });
            if (resumeOnEntry) {
                const maximum = readingMaxScroll();
                const scroll = Number(resumeOnEntry.scrollTop ?? resumeOnEntry.scrollY ?? resumeOnEntry.scroll ?? 0);
                area.scrollTop = Math.min(maximum, Math.max(0, scroll || 0));
                if(resumeOnEntry.anchor){const blocks=[...byId('reader-body').querySelectorAll('[data-start]')];const block=blocks.find(p=>p.dataset.start===String(resumeOnEntry.offset)&&p.textContent.startsWith(resumeOnEntry.anchor))||blocks.find(p=>p.textContent.startsWith(resumeOnEntry.anchor)); if(block) area.scrollTop+=block.getBoundingClientRect().top-area.getBoundingClientRect().top-(resumeOnEntry.viewportOffset||0); else if(Number.isFinite(resumeOnEntry.fraction)) area.scrollTop=maximum*resumeOnEntry.fraction;}
            } else if (readerSearch) {
                const match = [...byId('reader-body').querySelectorAll('.reader-search-mark')].find(mark => mark.getClientRects().length);
                match?.scrollIntoView({ block: 'center', behavior: 'instant' });
            }
            lastReaderScroll = area.scrollTop;
            updateReadingProgress();
            persistResume();
            animateReadingArrival(journey,options,heading);
            chapterTimers.lastTick = Date.now();
            readingTimerInterval = setInterval(tickReadingTimer, 15000);
        }

        function renderReaderChapter({ titleChanged = true, contentChanged = true, tocQuery = '' } = {}) {
            const chapter = readerChapter;
            const metric = chapterDuration(chapter);
            byId('reader-story-title').textContent = readerStory.title;
            byId('reader-chapter-heading').textContent = `${chapterLabel(chapter)} · ${chapter.title}`;
            if (byId('reader-running-work')) byId('reader-running-work').textContent = readerStory.title;
            if (byId('reader-running-chapter')) byId('reader-running-chapter').textContent = `${chapterLabel(chapter)} · ${chapter.title}`;
            byId('reader-part-label').textContent = chapter.part || '';
            byId('reader-chapter-label').textContent = chapterLabel(chapter);
            byId('reader-meta-pill').textContent = [formatDateVN(chapter.date), `${wholeNumber.format(metric.words)} từ`, `${metric.minutes} phút`].filter(Boolean).join(' · ');
            const heading = byId('reader-main-title');
            if (titleChanged) heading.textContent = chapter.title;
            byId('reader-author-note').textContent = chapter.note || '';
            if (contentChanged) renderReaderBody();
            for (const [direction,offset] of [['prev',-1],['next',1]]) {
                const neighbor = readerStory.chapters[readerIndex + offset];
                byId(`reader-${direction}-btn`).disabled = !neighbor;
                byId(`reader-${direction}-title`).textContent = neighbor?.title || '';
            }
            renderReaderTOC(tocQuery);
            updateReaderBookmark();
            if (titleChanged || contentChanged) window.dispatchEvent(new Event('txk:reader-chapter'));
            return heading;
        }

        function refreshReaderStory() {
            if (!readerChapter) return;
            const story = storyById(readerStory.id);
            if (story === readerStory) return;
            const index = chapterIndexById(story, readerChapter.id);
            if (index < 0) {
                closeReader();
                showToast('Chương này đã được gỡ khỏi thư viện.', 'info');
                return;
            }
            const chapter = story.chapters[index];
            const titleChanged = chapter.title !== readerChapter.title;
            const contentChanged = chapter.content !== readerChapter.content || JSON.stringify(chapter.formats||[])!==JSON.stringify(readerChapter.formats||[]);
            if (titleChanged) cancelReadingMotion();
            if (contentChanged) {
                readerSearch = null;
                clearReaderSelection();
            }
            readerStory = story;
            readerChapter = chapter;
            readerIndex = index;
            const area = byId('reader-scroll-area');
            const position = area.scrollTop;
            renderReaderChapter({ titleChanged, contentChanged, tocQuery: byId('reader-toc-search').value });
            const track = getSoundtrack(story, chapter);
            renderChapterSoundtrack(track, Boolean(track && soundtrack?.url.href === track.url.href));
            area.scrollTop = position;
            lastReaderScroll = area.scrollTop;
            updateReadingProgress();
            persistResume();
        }

        function readingMaxScroll() {
            const area = byId('reader-scroll-area');
            return Math.max(0, area.scrollHeight - area.clientHeight);
        }

        function persistResume(render = false) {
            if (!readerChapter || !readerStory) return;
            clearTimeout(resumeTimer);
            const area = byId('reader-scroll-area');
            const visible = [...byId('reader-body').querySelectorAll('[data-start]')].find(p => p.getBoundingClientRect().bottom > area.getBoundingClientRect().top + 100);
            resume = { storyId: readerStory.id, chapterId: readerChapter.id, chapterIndex: readerIndex, scrollTop: area.scrollTop, fraction: readingMaxScroll() ? area.scrollTop / readingMaxScroll() : 0, anchor: visible?.textContent.slice(0,100)||'', offset: visible?.dataset.start, viewportOffset: visible ? visible.getBoundingClientRect().top-area.getBoundingClientRect().top : 0, updatedAt: Date.now() };
            const map=readLocal('txk_progress_by_work_v1',{}); map[readerStory.id]=resume; writeLocal('txk_progress_by_work_v1',map);
            writeLocal(RESUME_KEY, resume);
            if (render) renderResumeBar();
        }

        function tickReadingTimer() {
            if (!readerChapter || !chapterTimers.lastTick) return;
            const now = Date.now();
            if (!document.hidden && topModalId() === 'reader-modal') {
                chapterTimers.seconds += Math.min(20, (now - chapterTimers.lastTick) / 1000);
                if (chapterTimers.seconds >= 60) {
                    readingStats.totalMinutes = (Number(readingStats.totalMinutes) || 0) + Math.floor(chapterTimers.seconds / 60);
                    chapterTimers.seconds %= 60;
                    writeLocal(READING_STATS_KEY, readingStats);
                }
            }
            chapterTimers.lastTick = now;
        }

        function finishReaderSession(preserveSoundtrack = false) {
            tickReadingTimer();
            clearInterval(readingTimerInterval);
            persistResume();
            stopAutoScroll();
            if (!preserveSoundtrack) closeSoundtrack();
            txStopCue();
            clearReaderSelection();
        }

        function closeReader() {
            if (!readerChapter) return;
            finishReaderSession();
            toggleReaderTOC(false, false);
            toggleReaderSettings(false);
            if (document.fullscreenElement === byId('reader-modal')) document.exitFullscreen().catch(() => {});
            returnFromReading();
            byId('reader-scroll-area').scrollTop = 0;
            readerStory = null;
            readerChapter = null;
            renderResumeBar();
            if (typeof globalThis.txkSyncMiniPlayer === 'function') globalThis.txkSyncMiniPlayer();
            const fromTimeline = document.activeElement.closest('.timeline-item');
            renderTimeline();
            if (fromTimeline) {
                const id = CSS.escape(fromTimeline.dataset.chapterId);
                const target = document.querySelector(`.timeline-item[data-chapter-id="${id}"]`) || byId('timeline-reading-filter');
                target.focus({ preventScroll:true });
            }
        }

        function navigateReaderChapter(direction) {
            if (!readerStory || !readerChapter) return;
            const story = storyById(readerStory.id);
            const index = chapterIndexById(story, readerChapter.id);
            if (index >= 0 && story.chapters[index + direction]) openReader(story.id, index + direction, { direction });
        }

        function showReaderToolbar() {
            byId('reader-topbar').classList.remove('toolbar-hidden');
        }

        let lastCompletedReaderChapter;
        function updateReadingProgress() {
            if (!readerChapter) return;
            const area = byId('reader-scroll-area');
            const range = readingMaxScroll();
            const fraction = range ? Math.max(0, Math.min(1, area.scrollTop / range)) : 0;
            byId('reader-progress').style.transform = `scaleX(${fraction})`;
            const running = byId('reader-running-header');
            if (running) {
                running.classList.toggle('is-visible', area.scrollTop > 430);
                const pct = byId('reader-running-pct');
                const label = `${Math.round(fraction * 100)}%`;
                if (pct && pct.textContent !== label) pct.textContent = label;
            }
            if (range > 0 && fraction >= .97 && lastCompletedReaderChapter !== readerChapter.id) {
                lastCompletedReaderChapter = readerChapter.id;
                const completed = readLocal('tx8_completed', {});
                if (!completed[readerChapter.id]) {
                    completed[readerChapter.id] = Date.now();
                    writeLocal('tx8_completed', completed);
                }
            }
        }

        function onReaderScroll() {
            if (pendingScrollFrame) return;
            pendingScrollFrame = requestAnimationFrame(() => {
                pendingScrollFrame = 0;
                if (!readerChapter) return;
                const topbar = byId('reader-topbar');
                const area = byId('reader-scroll-area');
                const current = area.scrollTop;
                const delta = current - lastReaderScroll;
                updateReadingProgress();
                txCheckCues();
                if (current < 45 || delta < -4) showReaderToolbar();
                else if (delta > 1 && current > 85 && !topbar.querySelector(':focus-visible')
                    && !byId('reader-settings-panel').classList.contains('is-open') && !byId('reader-toc-drawer').classList.contains('is-open')) {
                    topbar.classList.add('toolbar-hidden');
                }
                lastReaderScroll = current;
                clearTimeout(resumeTimer);
                resumeTimer = setTimeout(persistResume, 260);
                if (currentSelection) scheduleSelection();
            });
        }

        function setAutoScrollSpeed(value, persist = true) {
            const speed = Number(value);
            readerPrefs.speed = Number.isInteger(speed) && speed >= 0 && speed < scrollSpeeds.length ? speed : 1;
            byId('reader-scroll-speed').value = readerPrefs.speed;
            byId('reader-scroll-speed-label').textContent = ['Chậm', 'Vừa', 'Nhanh'][readerPrefs.speed];
            if (persist) saveReaderPrefs();
        }

        function scrollOneFrame(now) {
            if (!autoScrollActive) return;
            const area = byId('reader-scroll-area');
            const step = autoScrollLastTime ? Math.min(40, now - autoScrollLastTime) / 1000 : 0;
            autoScrollLastTime = now;
            autoScrollPosition += step * scrollSpeeds[readerPrefs.speed];
            const limit = readingMaxScroll();
            area.scrollTop = Math.min(limit, Math.floor(autoScrollPosition));
            if (autoScrollPosition >= limit) stopAutoScroll();
            else autoScrollFrame = requestAnimationFrame(scrollOneFrame);
        }

        function stopAutoScroll() {
            autoScrollActive = false;
            if (autoScrollFrame) cancelAnimationFrame(autoScrollFrame);
            autoScrollFrame = 0;
            const button = byId('reader-autoscroll-btn');
            button.setAttribute('aria-pressed', 'false');
            button.setAttribute('aria-label', 'Tự cuộn');
        }

        function toggleAutoScroll() {
            if (!readerChapter) return;
            if (autoScrollActive) { stopAutoScroll(); return; }
            if (byId('reader-scroll-area').scrollTop >= readingMaxScroll() - 1) return;
            toggleReaderSettings(false);
            autoScrollActive = true;
            autoScrollLastTime = 0;
            autoScrollPosition = byId('reader-scroll-area').scrollTop;
            const button = byId('reader-autoscroll-btn');
            button.setAttribute('aria-pressed', 'true');
            button.setAttribute('aria-label', 'Tạm dừng tự cuộn');
            button.blur();
            autoScrollFrame = requestAnimationFrame(scrollOneFrame);
        }

        function updateReaderBookmark() {
            if (!readerChapter) return;
            const saved = bookmarks.some(entry => isChapterEntry(entry, readerStory, readerChapter, readerIndex));
            const button = byId('reader-bookmark-btn');
            const label = saved ? 'Bỏ dấu trang' : 'Lưu dấu trang';
            button.setAttribute('aria-pressed', String(saved));
            button.setAttribute('aria-label', label);
            button.title = label;
        }

        function toggleCurrentChapterBookmark() {
            if (!readerChapter) return;
            const hasBookmark = bookmarks.some(entry => isChapterEntry(entry, readerStory, readerChapter, readerIndex));
            const updated = hasBookmark ? bookmarks.filter(entry => !isChapterEntry(entry, readerStory, readerChapter, readerIndex))
                : [{ id: newId('bookmark'), storyId: readerStory.id, chapterId: readerChapter.id, chapterIndex: readerIndex, createdAt: new Date().toISOString() }, ...bookmarks];
            if (!saveReaderList(BOOKMARK_KEY, updated)) return;
            bookmarks = updated;
            updateReaderBookmark();
            acknowledgeReaderBookmark(!hasBookmark);
            updateBookmarkBadges();
            showToast(hasBookmark ? 'Đã bỏ dấu trang.' : 'Đã lưu vào Sổ đọc.');
        }

        function renderChapterNotes() {
            const list = chapterNotes[readerChapter?.id];
            const notes = Array.isArray(list) ? list : [];
            byId('chapter-notes-count').textContent = `${wholeNumber.format(notes.length)} cảm nhận`;
            byId('chapter-notes-list').innerHTML = notes.map((note, index) => `<article class="note-item">
                <div class="settings-heading"><strong>${escapeHTML(note.author || note.name || 'Độc giả')}</strong><span class="reading-meta">${escapeHTML(formatDateVN(String(note.date || note.createdAt || '').slice(0, 10)))}</span></div>
                <p>${escapeHTML(note.text || note.note || note.content)}</p>
                <button class="text-action" ${actionAttrs('delete-note', readerStory.id, index)}>Xóa cảm nhận</button>
            </article>`).join('');
        }

        function handleAddChapterNote(event) {
            event.preventDefault();
            if (!readerChapter) return;
            const text = byId('reader-note-text').value.trim();
            if (!text) return;
            const chapterId = readerChapter.id;
            const list = Array.isArray(chapterNotes[chapterId]) ? chapterNotes[chapterId] : [];
            const author = byId('reader-note-author').value.trim() || currentUser?.name || 'Độc giả';
            const next = { ...chapterNotes, [chapterId]: [{ id: newId('note'), author, text, date: getTodayISO() }, ...list] };
            if (!saveReaderList(NOTES_KEY, next)) return;
            chapterNotes = next;
            byId('reader-note-text').value = '';
            renderChapterNotes();
        }

        async function deleteReaderNote(index) {
            const chapter = readerChapter;
            const note = chapterNotes[chapter?.id]?.[index];
            if (!note || !await showConfirm('Xóa cảm nhận?', 'Cảm nhận này sẽ bị xóa khỏi trình duyệt.')) return;
            const list = chapterNotes[chapter.id].filter(item => item !== note);
            const next = { ...chapterNotes, [chapter.id]: list };
            if (!saveReaderList(NOTES_KEY, next)) return;
            chapterNotes = next;
            if (readerChapter) renderChapterNotes();
        }

        let selectingReaderText = false;

        function closeSelectionActions() {
            byId('selection-more').setAttribute('aria-expanded', 'false');
            byId('selection-actions').hidden = true;
        }

        function hideSelectionPopover() {
            const popover = byId('selection-popover');
            popover.classList.remove('is-open');
            popover.inert = true;
            closeSelectionActions();
        }

        function clearReaderSelection() {
            currentSelection = null;
            selectingReaderText = false;
            hideSelectionPopover();
            const selection = window.getSelection();
            if (selection?.anchorNode && byId('reader-body').contains(selection.anchorNode)) selection.removeAllRanges();
        }

        function refreshSelectionPopover() {
            const popover = byId('selection-popover'), body = byId('reader-body');
            const selection = window.getSelection();
            const range = selection && !selection.isCollapsed && selection.rangeCount ? selection.getRangeAt(0) : null;
            if (selectingReaderText || topModalId() !== 'reader-modal' ||
                document.documentElement.classList.contains('reader-panel-open') ||
                byId('reader-modal').classList.contains('txk-in-place-editing')) {
                hideSelectionPopover();
                return;
            }
            const blockAt = node => (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)?.closest('[data-start]');
            const startBlock = range && blockAt(range.startContainer), endBlock = range && blockAt(range.endContainer);
            if (!startBlock || !endBlock || !body.contains(startBlock) || !body.contains(endBlock)) {
                if (!popover.contains(document.activeElement)) { currentSelection = null; hideSelectionPopover(); }
                return;
            }
            const offsetAt = (block, node, offset) => {
                const prefix = document.createRange();
                prefix.selectNodeContents(block);
                prefix.setEnd(node, offset);
                return Number(block.dataset.start) + prefix.toString().length;
            };
            const start = offsetAt(startBlock, range.startContainer, range.startOffset);
            const end = offsetAt(endBlock, range.endContainer, range.endOffset);
            const text = selection.toString().trim();
            if (!text) { hideSelectionPopover(); return; }
            if (currentSelection?.start !== start || currentSelection?.end !== end) closeSelectionActions();
            currentSelection = { start, end, text };

            const viewport = window.visualViewport;
            const viewportTop = viewport?.offsetTop ?? 0;
            const viewportBottom = viewportTop + (viewport?.height ?? innerHeight);
            const viewportLeft = (viewport?.offsetLeft ?? 0) + 8;
            const viewportRight = viewportLeft - 16 + (viewport?.width ?? innerWidth);
            const toolbar = byId('reader-topbar');
            const topLimit = Math.max(viewportTop + 8, toolbar.classList.contains('toolbar-hidden') ? 20 : toolbar.getBoundingClientRect().bottom + 6);
            const rects = Array.from(range.getClientRects()).filter(rect => rect.width && rect.height && rect.bottom > topLimit && rect.top < viewportBottom - 8);
            if (!rects.length) { hideSelectionPopover(); return; }

            const { width, height } = popover.getBoundingClientRect();
            const first = rects[0], last = rects.at(-1);
            const above = first.top - height - 8;
            const below = last.bottom + 10;
            const useAbove = above >= topLimit && (!finePointer.matches ? below + height > viewportBottom - 12 : true);
            const anchor = useAbove ? first : last;
            const x = Math.round(Math.max(viewportLeft, Math.min(viewportRight - width, anchor.left + (anchor.width - width) / 2)));
            const y = Math.round(Math.max(topLimit, Math.min(viewportBottom - height - 12, useAbove ? above : below)));
            const placement = `translate(${x}px, ${y}px)`;
            if (popover.style.transform !== placement) popover.style.transform = placement;
            popover.toggleAttribute('data-menu-above', y + height + 104 > viewportBottom);
            popover.inert = false;
            popover.classList.add('is-open');
        }

        function scheduleSelection() {
            if (!readerChapter || selectionFrame) return;
            selectionFrame = requestAnimationFrame(() => {
                selectionFrame = 0;
                refreshSelectionPopover();
            });
        }

        function saveSelectionHighlight() {
            if (!currentSelection || !readerChapter) return;
            const { start, end, text } = currentSelection;
            if (highlights.some(entry => isChapterEntry(entry, readerStory, readerChapter, readerIndex)
                && entry.start === start && entry.end === end)) {
                clearReaderSelection();
                showToast('Đoạn này đã được tô sáng.');
                return;
            }
            const record = { id: newId('quote'), storyId: readerStory.id, chapterId: readerChapter.id, chapterIndex: readerIndex,
                text, start, end, anchor: readerChapter.content.slice(start, end), createdAt: new Date().toISOString() };
            const next = [record, ...highlights];
            if (!saveReaderList(HIGHLIGHTS_KEY, next)) return;
            highlights = next;
            clearReaderSelection();
            const area = byId('reader-scroll-area');
            const y = area.scrollTop;
            renderReaderBody();
            area.scrollTop = y;
            updateBookmarkBadges();
            showToast('Đã lưu trích dẫn vào Sổ đọc.');
        }

        async function copySelectedReaderText() {
            if (!currentSelection?.text) return;
            const text = currentSelection.text;
            try {
                if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
                else if (!document.execCommand('copy')) throw new Error();
                clearReaderSelection();
                showToast('Đã chép đoạn trích.');
            } catch {
                showToast('Trình duyệt chưa cho phép chép tự động. Dùng lệnh Sao chép của thiết bị.', 'warning');
            }
        }

        function openBookmarksModal(tab) {
            if (document.fullscreenElement === byId('reader-modal')) document.exitFullscreen().catch(() => {});
            if (readerChapter) {
                stopAutoScroll();
                toggleReaderSettings(false);
            }
            switchShelfTab(tab);
            openModal('bookmarks-modal');
        }

        function switchShelfTab(tab) {
            const views = ['bookmarks', 'highlights', 'notes', 'stats'];
            if (!views.includes(tab)) tab = 'bookmarks';
            activeShelfTab = tab;
            views.forEach(view => chooseTab(byId(`shelf-tab-${view}`), tab === view));
            const container = byId('bookmarks-list');
            if (tab === 'notes') {
                const entries = stories.flatMap(story => story.chapters.flatMap((chapter,index) =>
                    (Array.isArray(chapterNotes[chapter.id]) ? chapterNotes[chapter.id] : []).map(note => ({ story, chapter, index, note }))));
                entries.sort((a,b) => String(b.note.date || b.note.createdAt || '').localeCompare(String(a.note.date || a.note.createdAt || '')));
                container.innerHTML = entries.map(({ story,chapter,index,note }) => `<article class="reading-entry">
                    <p class="reading-meta">${escapeHTML(story.title)}</p><h3>${escapeHTML(chapter.title)}</h3>
                    <blockquote>${escapeHTML(note.text || note.note || note.content || '')}</blockquote>
                    <button class="text-action" ${actionAttrs('read',story.id,index)}>Mở chương ${icon('arrow')}</button>
                </article>`).join('') || '<p class="empty-message">Ghi chú bạn viết trong trình đọc sẽ xuất hiện ở đây.</p>';
                container.scrollTop = 0;
                return;
            }
            if (tab === 'stats') {
                container.innerHTML = `<div class="shelf-stats" aria-label="Hành trình đọc">
                    <div class="shelf-stat"><strong>${wholeNumber.format(readingStats.chaptersRead.length)}</strong><span>Chương đã mở</span></div>
                    <div class="shelf-stat"><strong>${wholeNumber.format(readingStats.totalMinutes || 0)}</strong><span>Phút đọc</span></div>
                    <div class="shelf-stat"><strong>${wholeNumber.format(readingStats.streakDays || 0)}</strong><span>Ngày liên tiếp</span></div>
                </div>`;
                return;
            }
            const items = tab === 'bookmarks' ? bookmarks : highlights;
            container.innerHTML = items.map((entry, position) => {
                const story = storyById(entry.storyId);
                const index = resolveSavedChapter(entry, story);
                const chapter = story?.chapters[index];
                const quote = entry.text || entry.quote || '';
                return `<article class="reading-entry">
                    <p class="reading-meta">${escapeHTML(story?.title || entry.storyTitle || 'Tác phẩm đã lưu')}</p>
                    <h3>${escapeHTML(chapter?.title || entry.chapterTitle || 'Chương đã lưu')}</h3>
                    ${tab === 'highlights' ? `<blockquote>${escapeHTML(quote)}</blockquote>` : ''}
                    <div class="book-actions">
                        ${chapter ? `<button class="text-action" ${actionAttrs(tab === 'highlights' ? 'highlight-read' : 'read', story.id, tab === 'highlights' ? position : index)}>Mở chương ${icon('arrow')}</button>` : ''}
                        ${tab === 'highlights' && quote ? `<button class="text-action" ${actionAttrs('shelf-quote', undefined, position)}>Xuất ảnh</button>` : ''}
                        <button class="text-action" ${actionAttrs('remove-entry', undefined, position)}>Bỏ lưu</button>
                    </div>
                </article>`;
            }).join('') || `<p class="empty-message">${tab === 'bookmarks' ? 'Bạn chưa lưu dấu trang nào.' : 'Bôi đen đoạn văn trong trình đọc để lưu trích dẫn.'}</p>`;
            container.scrollTop = 0;
        }

        function removeShelfEntry(index) {
            const isQuote = activeShelfTab === 'highlights';
            const values = isQuote ? highlights : bookmarks;
            const next = values.filter((_, position) => position !== index);
            if (!saveReaderList(isQuote ? HIGHLIGHTS_KEY : BOOKMARK_KEY, next)) return;
            if (isQuote) highlights = next;
            else bookmarks = next;
            if (readerChapter) {
                updateReaderBookmark();
                if (isQuote) renderReaderBody();
            }
            switchShelfTab(activeShelfTab);
            updateBookmarkBadges();
        }

        function soundtrackURL(value) {
            try {
                const url = new URL(value);
                return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url : null;
            } catch { return null; }
        }

        function describeSoundtrack(url) {
            if (url.hostname === 'open.spotify.com') {
                const path = url.pathname.match(/^\/(?:embed\/|intl-[a-z-]+\/)?(track|album|playlist)\/([A-Za-z0-9]{8,32})\/?$/u);
                return path ? { provider: 'spotify', mediaId: path[1] + '/' + path[2], title: 'Spotify' } : null;
            }
            if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtube-nocookie.com'].includes(url.hostname)) {
                const id = url.hostname === 'youtu.be' ? url.pathname.split('/')[1]
                    : url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/u)?.[1];
                return /^[A-Za-z0-9_-]{11}$/u.test(id || '') ? { provider: 'youtube', mediaId: id, title: 'YouTube' } : null;
            }
            let title = '';
            const file = url.pathname.split('/').pop();
            if (/\.(mp3|m4a|ogg|oga|wav|aac|flac|opus|webm|mp4)$/iu.test(file)) {
                try { title = decodeURIComponent(file).replace(/\.[^.]+$/u, '').replace(/[_]+/g, ' ').trim().slice(0, 180); } catch {}
            }
            return { provider: 'audio', title };
        }

        function getSoundtrack(story, chapter) {
            const demo = chapter ? DEFAULT_CHAPTER_SOUNDTRACKS[chapter.id] : null;
            if (txAudioData(chapter?.uploadedAudio)) {
                return { url: new URL(chapter.uploadedAudio), source: { provider: 'audio' }, title: chapter.soundtrackTitle || 'Nhạc của chương', sourceKind: 'chapter-upload' };
            }
            const allowStoryFallback = !chapter || !chapter.disableStorySoundtrack;
            const tracks = [
                [chapter?.soundtrackUrl || chapter?.soundtrack?.url, chapter?.soundtrackTitle || chapter?.soundtrack?.title, 'chapter'],
                ...(allowStoryFallback ? [[story?.soundtrackUrl || story?.soundtrack?.url, story?.soundtrackTitle || story?.soundtrack?.title, 'story']] : []),
                ...(allowStoryFallback ? [[demo?.url, demo?.title, 'demo']] : [])
            ];
            for (const [address, name, sourceKind] of tracks) {
                const url = soundtrackURL(address);
                const source = url && describeSoundtrack(url);
                if (source) return { url, source, title: (typeof name === 'string' && name.trim()) || source.title || 'Nhạc nền', sourceKind };
            }
            return null;
        }

        const soundtrackFades = new WeakMap();
        const soundtrackVolumes = new WeakMap();

        function fadeSoundtrack(audio, volume, duration, complete = () => {}) {
            soundtrackFades.get(audio)?.cancel();
            const start = performance.now();
            const from = audio.volume;
            let frame;
            let timeout;
            const cancel = () => { cancelAnimationFrame(frame); clearTimeout(timeout); };
            const finish = () => {
                cancel();
                audio.volume = volume;
                soundtrackFades.delete(audio);
                complete();
            };
            if (document.hidden || from === volume || duration <= 0) { finish(); return; }
            const animate = now => {
                // A frame queued while the current frame runs can carry an earlier timestamp.
                const progress = Math.max(0, Math.min(1, (now - start) / duration));
                if (progress === 1) { finish(); return; }
                audio.volume = from + (volume - from) * (progress * (2 - progress));
                frame = requestAnimationFrame(animate);
            };
            soundtrackFades.set(audio, { cancel });
            frame = requestAnimationFrame(animate);
            timeout = setTimeout(finish, duration + 45);
        }

        function createSoundtrackPlayer(track, repeat) {
            const { url, title } = track;
            const source = track.source || describeSoundtrack(url);
            if (!source) return null;
            if (source.provider === 'audio') {
                const audio = document.createElement('audio');
                const preferred = readLocal(SOUNDTRACK_VOLUME_KEY, .44);
                const gain = track.previewGain ?? preferred;
                const volume = typeof gain === 'number' && gain >= 0 && gain <= 1 ? gain : .44;
                soundtrackVolumes.set(audio, volume);
                audio.volume = 0;
                audio.controls = true;
                audio.loop = repeat !== false;
                audio.preload = 'none';
                audio.setAttribute('aria-label', title);
                audio.src = url.protocol === 'data:' ? txAudioPlaybackURL(url.href) : url.href;
                audio.addEventListener('playing', () => {
                    if (audio.isConnected) fadeSoundtrack(audio, volume, 300);
                }, { once: true });
                audio.addEventListener('volumechange', () => {
                    if (!audio.isConnected || audio.paused || soundtrackFades.has(audio) || audio.volume === soundtrackVolumes.get(audio)) return;
                    soundtrackVolumes.set(audio, audio.volume);
                    writeLocal(SOUNDTRACK_VOLUME_KEY, audio.volume);
                });
                return audio;
            }
            if(source.provider==='youtube') return tx8YouTube(track,repeat);
            const player = document.createElement('iframe');
            player.title = title;
            player.allow = 'autoplay; encrypted-media; picture-in-picture';
            player.referrerPolicy = 'strict-origin-when-cross-origin';
            player.height = source.provider === 'spotify' ? 152 : 172;
            const params = new URLSearchParams({ autoplay: '1', playsinline: '1' });
            if (repeat) { params.set('loop', '1'); params.set('playlist', source.mediaId); }
            player.src = source.provider === 'spotify' ? `https://open.spotify.com/embed/${source.mediaId}`
                : `https://www.youtube-nocookie.com/embed/${source.mediaId}?${params}`;
            return player;
        }

        function stopSoundtrackPlayer(container) {
            const audio = container?.querySelector('audio');
            container?.querySelectorAll('.tx8-video-player').forEach(el=>el.tx8Dispose?.());
            container?.replaceChildren();
            container?.classList.add('hidden');
            if (!audio) return;
            fadeSoundtrack(audio, 0, 220, () => {
                audio.pause();
                audio.removeAttribute('src');
                audio.load();
            });
        }

        function updateSoundtrackButton(button, expanded) {
            button.setAttribute('aria-expanded', String(expanded));
            button.querySelector('use')?.setAttribute('href', expanded ? '#i-pause' : '#i-play');
        }

        function toggleSoundtrackPlayer(button, container, track, repeat = false) {
            if (!track || !container) return false;
            const expanded = container.classList.contains('hidden');
            if (expanded) {
                const player = createSoundtrackPlayer(track, repeat);
                if (!player) return false;
                container.replaceChildren(player);
                container.classList.remove('hidden');
                if (player instanceof HTMLAudioElement) {
                    const onError = () => {
                        if (player.parentNode !== container) return;
                        stopSoundtrackPlayer(container);
                        updateSoundtrackButton(button, false);
                        if (container.id === 'reader-soundtrack-embed') syncChapterMusicButtons(false);
                        if (button.hasAttribute('data-music-preview')) button.textContent = button.dataset.previewLabel || 'Nghe thử';
                        showToast('Chưa phát được nhạc. Hãy kiểm tra đường dẫn tới tệp âm thanh.', 'warning');
                    };
                    player.addEventListener('error', onError, { once: true });
                    player.play().catch(onError);
                }
            } else {
                stopSoundtrackPlayer(container);
            }
            updateSoundtrackButton(button, expanded);
            return expanded;
        }

        function renderChapterSoundtrack(track, stayOpen) {
            if (!stayOpen) closeSoundtrack();
            soundtrack = track;
            byId('reader-soundtrack-pill').classList.toggle('hidden', !track);
            byId('chapter-soundtrack-btn').hidden = !track;
            byId('soundtrack-title-label').textContent = track?.title || '';
            syncChapterMusicButtons(!byId('reader-soundtrack-embed').classList.contains('hidden'));
            if (typeof globalThis.txkSyncMiniPlayer === 'function') globalThis.txkSyncMiniPlayer();
        }

        function syncChapterMusicButtons(playing) {
            const label = playing ? 'Tắt nhạc nền' : 'Bật nhạc nền';
            for (const id of ['soundtrack-play-btn', 'chapter-soundtrack-btn']) {
                const button = byId(id);
                updateSoundtrackButton(button, playing);
                button.setAttribute('aria-pressed', String(playing));
                button.setAttribute('aria-label', soundtrack ? `${label} · ${soundtrack.title}` : label);
                button.querySelector('[data-soundtrack-label]').textContent = label;
            }
        }

        function closeSoundtrack() {
            stopSoundtrackPlayer(byId('reader-soundtrack-embed'));
            syncChapterMusicButtons(false);
        }

        function toggleChapterSoundtrack() {
            txStopCue();
            const playing = toggleSoundtrackPlayer(byId('soundtrack-play-btn'), byId('reader-soundtrack-embed'), soundtrack, false);
            syncChapterMusicButtons(playing);
        }

        function exportCurrentChapter(format) {
            if (!readerStory || !readerChapter) return;
            const chapter = readerChapter;
            const title = `${chapterLabel(chapter)}: ${chapter.title}`;
            const heading = [readerStory.title, readerStory.author, title, chapter.part, chapter.note].filter(Boolean);
            if (format === 'doc') {
                const html = `<!doctype html><html lang="vi"><meta charset="utf-8"><style>body{font:12pt "Times New Roman"}</style>
                    ${heading.map((line, index) => index === 0 || line === title ? `<h1>${escapeHTML(line)}</h1>` : `<p>${escapeHTML(line)}</p>`).join('')}
                    <div style="white-space:pre-wrap">${escapeHTML(chapter.content).replace(/\r?\n/g, '<br>')}</div></html>`;
                downloadBlob(new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' }), `${filenameFrom(title)}.doc`);
            } else {
                const contents = `${heading.join('\n')}\n\n${chapter.content}`;
                downloadBlob(new Blob(['\ufeff', contents], { type: 'text/plain;charset=utf-8' }), `${filenameFrom(title)}.txt`);
            }
        }

        async function toggleReaderFullscreen() {
            try {
                if (document.fullscreenElement) await document.exitFullscreen();
                else if (byId('reader-modal').requestFullscreen) await byId('reader-modal').requestFullscreen();
                else throw new Error();
            } catch {
                showToast('Toàn màn hình chưa khả dụng trên trình duyệt này.', 'warning');
            }
        }

        function openQuoteCardFromChapter() {
            if (!readerStory || !readerChapter) return;
            const opening = proseBlocks(readerChapter.content).find(block => !block.isPS)?.text || readerChapter.title;
            openQuoteCard(opening, readerStory, readerChapter);
        }

        function createQuoteCardFromSelection() {
            if (!currentSelection?.text || !readerChapter) return;
            const selectedText = currentSelection.text;
            clearReaderSelection();
            openQuoteCard(selectedText, readerStory, readerChapter);
        }

        function openQuoteCard(text, story, chapter) {
            if (document.fullscreenElement === byId('reader-modal')) document.exitFullscreen().catch(() => {});
            stopAutoScroll();
            toggleReaderSettings(false);
            quoteCardState = {
                text,
                title: story?.title || 'Thanh Xuân Ký',
                author: story?.author || 'Nguyễn Đình Vũ',
                chapter: chapter ? chapterLabel(chapter) : '',
                ratio: 'story'
            };
            openModal('quote-card-modal');
            setQuoteCardRatio('story');
        }

        function canvasLines(ctx, text, maxWidth) {
            const lines = [];
            for (const paragraph of text.split(/\n/)) {
                if (!paragraph.trim()) { lines.push(''); continue; }
                let line = '';
                for (const word of paragraph.trim().split(/\s+/u)) {
                    const next = line ? `${line} ${word}` : word;
                    if (ctx.measureText(next).width > maxWidth && line) { lines.push(line); line = ''; }
                    if (ctx.measureText(word).width > maxWidth) {
                        for (const char of word) {
                            if (ctx.measureText(line + char).width > maxWidth && line) { lines.push(line); line = ''; }
                            line += char;
                        }
                    } else {
                        line += line ? ' ' + word : word;
                    }
                }
                lines.push(line);
            }
            return lines;
        }

        function setQuoteCardRatio(ratio) {
            if (!quoteCardState) return;
            quoteCardState.ratio = ratio === 'post' ? 'post' : 'story';
            ['post', 'story'].forEach(item => chooseTab(byId(`qc-ratio-${item}`), item === quoteCardState.ratio));
            const snapshot = { ...quoteCardState };
            quoteRender = drawQuoteCard(snapshot);
        }

        async function drawQuoteCard(state) {
            await document.fonts.load('600 26px "Source Serif 4"','Tiến').catch(() => {});
            const canvas = byId('quote-card-canvas');
            const status = byId('quote-card-status');
            const button = byId('quote-card-download');
            button.disabled = true;
            status.textContent = '';
            const img = new Image();
            img.src = verifiedWorldScenes.length ? chosenEnvironment().thumb : offlineSceneFallback;
            try { await img.decode(); } catch {}
            if (!quoteCardState || quoteCardState.ratio !== state.ratio || quoteCardState.text !== state.text) return false;
            const width = 1080;
            const height = state.ratio === 'post' ? 1350 : 1920;
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return false;
            const border = 73;
            const bodyWidth = width - 2 * (border + 50);
            ctx.fillStyle = '#f3eddf';
            ctx.fillRect(0, 0, width, height);
            const photoTop = Math.round(height * .65);
            if (img.naturalWidth) {
                const imageHeight = height - photoTop;
                const scale = Math.max(width / img.naturalWidth, imageHeight / img.naturalHeight);
                const iw = img.naturalWidth * scale;
                const ih = img.naturalHeight * scale;
                ctx.save();
                ctx.beginPath();
                ctx.rect(0, photoTop, width, imageHeight);
                ctx.clip();
                ctx.drawImage(img, (width - iw) * .55, photoTop + (imageHeight - ih) * .58, iw, ih);
                ctx.restore();
                const seam = ctx.createLinearGradient(0, photoTop, 0, photoTop + 130);
                seam.addColorStop(0, '#f3eddf');
                seam.addColorStop(1, 'rgba(243,237,223,0)');
                ctx.fillStyle = seam;
                ctx.fillRect(0, photoTop, width, 132);
            }
            const glassRim = ctx.createLinearGradient(0, border, 0, height - border);
            glassRim.addColorStop(0, 'rgba(255,255,247,.94)');
            glassRim.addColorStop(.57, 'rgba(22,44,61,.24)');
            glassRim.addColorStop(1, 'rgba(247,255,245,.82)');
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = glassRim;
            ctx.strokeRect(border, border, width - 2 * border, height - 2 * border);
            ctx.lineWidth = 1;
            ctx.strokeStyle = 'rgba(22,44,61,.20)';
            ctx.strokeRect(border + 7, border + 7, width - 2 * (border + 7), height - 2 * (border + 7));
            const left = border + 50;
            ctx.fillStyle = '#923e35';
            ctx.font = '600 26px "Source Serif 4", Georgia, serif';
            ctx.fillText('THANH XUÂN KÝ', left, border + 68);
            ctx.fillRect(left, border + 92, 48, 2);
            const quotation = `“${state.text.trim()}”`;
            let size = 59;
            let lines;
            const top = border + 152;
            const byline = photoTop - 32;
            for (; size >= 25; size -= 2) {
                ctx.font = `italic ${size}px "Times New Roman", Times, serif`;
                lines = canvasLines(ctx, quotation, bodyWidth);
                if (lines.length * size * 1.23 < byline - top - 94) break;
            }
            if (size < 25) {
                ctx.fillStyle = '#162c3d';
                ctx.font = '38px "Times New Roman", Times, serif';
                ctx.fillText('Hãy chọn một đoạn trích ngắn hơn.', left, top + 40);
                status.textContent = 'Đoạn trích quá dài để dàn trang. Chọn đoạn ngắn hơn hoặc dùng khổ 9:16.';
                return false;
            }
            ctx.fillStyle = '#162c3d';
            lines.forEach((line, index) => ctx.fillText(line, left, top + size + index * size * 1.23));
            ctx.font = 'bold 31px "Times New Roman", Times, serif';
            const titleLines = canvasLines(ctx, state.title, bodyWidth).slice(0, 2);
            titleLines.forEach((line, index) => ctx.fillText(line, left, byline - 42 + 34 * (index - titleLines.length + 1)));
            ctx.font = '24px "Source Serif 4", Georgia, serif';
            ctx.fillText([state.author, state.chapter].filter(Boolean).join(' · '), left, byline, bodyWidth);
            button.disabled = false;
            return true;
        }

        async function downloadQuoteCardPNG() {
            if (!await quoteRender) return;
            const filename = `${filenameFrom(quoteCardState.title)}-trich-dan.png`;
            byId('quote-card-canvas').toBlob(blob => {
                if (blob) downloadBlob(blob, filename);
                else showToast('Không xuất được ảnh PNG.', 'warning');
            }, 'image/png');
        }


        const SITE_LIBRARY_ORIGIN = 'https://thanh-xuan-ky-doc-truyen.liendinh1983.chatgpt.site';
        const PUBLISHED_API = SITE_LIBRARY_ORIGIN + '/api/thanh-xuan-ky/v1';
        const configuredRuntime = document.querySelector('meta[name="txk-runtime"]')?.content || 'auto';
        function resolveSiteLibraryAPI() {
            if (configuredRuntime === 'local' || configuredRuntime === 'private') return '';
            const configured = document.querySelector('meta[name="txk-api-base"]')?.content.trim();
            if (!configured) return configuredRuntime === 'auto' && location.origin === SITE_LIBRARY_ORIGIN ? PUBLISHED_API : '';
            try {
                const url = new URL(configured,location.href);
                const local = ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
                if (url.username || url.password || url.search || url.hash ||
                    (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))) return '';
                return url.href.replace(/\/$/,'');
            } catch { return ''; }
        }
        const SITE_LIBRARY_API = resolveSiteLibraryAPI();
        const SITE_CACHE_KEY = 'thanhxuanky_shared_library_v2:' + SITE_LIBRARY_API;
        const STUDIO_SESSION_KEY = 'thanhxuanky_studio_session_v2:' + SITE_LIBRARY_API;
        const LEGACY_SESSION_KEY = 'thanhxuanky_studio_session_v1';
        let studioSession = null;
        let studioSessionGeneration = 0;
        let studioSessionTimer = 0;
        let sharedCatalog = null;
        let sharedETag = '';
        let sharedReadBusy = false;
        let sharedSyncError = '';
        let catalogConnected = false;
        let restoreInProgress = false;
        let legacyLibrary = null;

        async function siteRequest(path, options = {}, timeoutMs = 9000) {
            if (!SITE_LIBRARY_API) throw new Error('Bản đọc này chưa kết nối với máy chủ xuất bản.');
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), timeoutMs);
            try {
                return await fetch(SITE_LIBRARY_API + path, {
                    cache: 'no-store', credentials: 'omit', redirect:'error', ...options, signal: controller.signal
                });
            } finally { clearTimeout(timeout); }
        }

        async function siteResponse(response) {
            const body = await response.json().catch(() => null);
            if (!response.ok || !body) {
                const status = response.status;
                const fallbackByStatus = {
                    401: 'Phiên đăng nhập quản trị đã hết hạn hoặc chưa hợp lệ. Hãy đăng nhập lại.',
                    403: 'Bạn không có quyền thực hiện thao tác này trên máy chủ.',
                    409: 'Thư viện trên máy chủ vừa được cập nhật ở nơi khác (xung đột phiên bản). Hãy làm mới trước khi lưu.',
                    413: 'Gói dữ liệu vượt giới hạn kích thước của máy chủ (HTTP 413). Tệp âm thanh nhúng base64 tăng ~33% và đi kèm toàn bộ thư viện trong PUT /catalog; hãy giảm dung lượng tệp hoặc dùng liên kết HTTPS trực tiếp tới tệp MP3.',
                    429: 'Bạn gửi yêu cầu quá nhanh. Vui lòng đợi một lát rồi thử lại.',
                    502: 'Máy chủ trung gian chưa phản hồi hợp lệ (HTTP 502). Hãy thử lại sau.',
                    503: 'Máy chủ đang tạm bận (HTTP 503). Hãy thử lại sau.',
                    504: 'Quá thời gian chờ phản hồi từ máy chủ (HTTP 504).'
                };
                const error = new Error(body?.error || fallbackByStatus[status] || `Máy chủ trả mã lỗi ${status || 'không xác định'}. Hãy thử lại.`);
                error.status = status;
                throw error;
            }
            return body;
        }

        function setStudioSession(value) {
            studioSessionGeneration++;
            clearTimeout(studioSessionTimer);
            studioSession = value;
            if (value) studioSessionTimer = setTimeout(expireStudioSession, Math.max(0, value.expires - Date.now()));
            try {
                if (value) sessionStorage.setItem(STUDIO_SESSION_KEY, JSON.stringify(value));
                else sessionStorage.removeItem(STUDIO_SESSION_KEY);
                if (SITE_LIBRARY_API === PUBLISHED_API) sessionStorage.removeItem(LEGACY_SESSION_KEY);
            } catch {}
        }

        function checkedStudioSession(token, expires) {
            if (typeof token !== 'string' || !token || !Number.isFinite(expires) || expires <= Date.now())
                throw new Error('Phiên quản trị không hợp lệ.');
            return { token, expires };
        }

        function studioAuth() {
            if (!isAdminUser()) throw new Error('Hãy đăng nhập quản trị để lưu lên web.');
            return { 'X-TX-Session': studioSession.token };
        }

        async function restoreStudioSession() {
            if (!SITE_LIBRARY_API || privateLibrary || !navigator.onLine || studioSession || restoreInProgress) return;
            const generation = studioSessionGeneration;
            let cached;
            try {
                const raw = sessionStorage.getItem(STUDIO_SESSION_KEY) ||
                    (SITE_LIBRARY_API === PUBLISHED_API && sessionStorage.getItem(LEGACY_SESSION_KEY));
                cached = JSON.parse(raw || 'null');
            } catch {}
            if (!cached) return;
            if (typeof cached.token !== 'string' || cached.expires <= Date.now()) { setStudioSession(null); return; }
            restoreInProgress = true;
            try {
                const response = await siteRequest('/session', { headers: { 'X-TX-Session': cached.token } });
                const data = await siteResponse(response);
                if (studioSessionGeneration !== generation) return;
                setStudioSession(checkedStudioSession(cached.token,data.expires));
                syncPermissionUI();
                renderAll();
                window.dispatchEvent(new CustomEvent('txk:session-restored'));
            } catch (error) {
                if (studioSessionGeneration === generation && [401,403].includes(error.status)) setStudioSession(null);
            } finally { restoreInProgress = false; }
        }

        function renderSharedSyncState() {
            const mode = privateLibrary || configuredRuntime === 'private' ? 'private' : !SITE_LIBRARY_API ?
                (configuredRuntime === 'connected' ? 'unavailable' : 'local')
                : catalogConnected ? 'connected' : sharedCatalog?.stories ? 'cached' :
                    sharedSyncError || !navigator.onLine ? 'unavailable' : 'connecting';
            document.documentElement.dataset.runtime = mode;
            const revision = sharedCatalog?.revision ? ` · phiên bản ${wholeNumber.format(sharedCatalog.revision)}` : '';
            const messages = {
                private:'Thư viện cá nhân · Lưu trên thiết bị',
                local:'Thư viện tại thiết bị',
                connecting:'Đang kết nối thư viện trực tuyến…',
                connected:'Thư viện trực tuyến' + revision,
                cached:'Đang đọc bản lưu' + revision + ' · Chờ kết nối',
                unavailable:SITE_LIBRARY_API ? 'Chưa tải được thư viện trực tuyến.' : 'Chưa cấu hình API xuất bản.'
            };
            const message = libraryWritePending ? 'Đang lưu lên web…' : messages[mode];
            byId('shared-sync-status').textContent = message;
            byId('manage-sync-status').textContent = message;
            if (!privateLibrary) byId('local-library-status').textContent = message;
            byId('publish-legacy-library').hidden = !isAdminUser() || !legacyLibrary || !catalogConnected || Boolean(sharedCatalog?.revision);
            byId('sync-catalog-retry').hidden = !SITE_LIBRARY_API || !['cached','unavailable'].includes(mode);
        }

        function readSharedSnapshot(snapshot) {
            if (!Number.isSafeInteger(snapshot?.revision) || snapshot.revision < 0) throw new Error('Phiên bản thư viện chưa hợp lệ.');
            return { ...snapshot, stories: snapshot.revision ? validateLibraryBackup(snapshot.stories) : null };
        }

        function acceptSharedSnapshot(snapshot, etag = '', repaint = true) {
            if (sharedCatalog && snapshot.revision <= sharedCatalog.revision) {
                if (snapshot.revision === sharedCatalog.revision && etag) sharedETag = etag;
                return false;
            }
            sharedCatalog = snapshot;
            sharedETag = etag;
            if (!snapshot.stories || privateLibrary) return true;
            stories = snapshot.stories;
            if (repaint) {
                renderAll();
                refreshDetailModal();
                refreshReaderStory();
                if (isAdminUser()) syncStudioStorySelects();
            }
            return true;
        }

        async function refreshSharedLibrary(force = false) {
            if (!SITE_LIBRARY_API || privateLibrary || sharedReadBusy || libraryWritePending || (document.hidden && !force)) return;
            sharedReadBusy = true;
            try {
                const response = await siteRequest('/catalog', { headers: sharedETag ? { 'If-None-Match': sharedETag } : {} });
                if (response.status !== 304 && !libraryWritePending) {
                    const snapshot = readSharedSnapshot(await siteResponse(response));
                    if (!libraryWritePending && acceptSharedSnapshot(snapshot, response.headers.get('ETag') || '')) {
                        await idbSet(SITE_CACHE_KEY, snapshot);
                    }
                }
                catalogConnected = true;
                sharedSyncError = '';
            } catch {
                catalogConnected = false;
                sharedSyncError = 'Đang chờ kết nối. Thư viện sẽ kiểm tra lại.';
            } finally {
                sharedReadBusy = false;
                renderSharedSyncState();
            }
        }

        async function initSharedLibrary() {
            renderSharedSyncState();
            if (!SITE_LIBRARY_API) return;
            const lifecycle = new AbortController(), { signal } = lifecycle;
            const recover = () => {
                if (!document.hidden) { refreshSharedLibrary(); restoreStudioSession(); }
            };
            byId('sync-catalog-retry').addEventListener('click', () => refreshSharedLibrary(true), { signal });
            addEventListener('online',recover,{ signal });
            addEventListener('offline',() => { catalogConnected = false; renderSharedSyncState(); },{ signal });
            document.addEventListener('visibilitychange',recover,{ signal });
            const [cached, oldGitHub] = await Promise.all([
                idbGet(SITE_CACHE_KEY).then(value => value || (SITE_LIBRARY_API === PUBLISHED_API ? idbGet('thanhxuanky_shared_library_v1') : null)),
                idbGet('thanhxuanky_github_catalog_v1')
            ]);
            if (cached) {
                try { acceptSharedSnapshot(readSharedSnapshot(cached)); } catch {}
            }
            const online = refreshSharedLibrary(true);
            if (!sharedCatalog?.revision && Array.isArray(oldGitHub?.stories)) {
                try { legacyLibrary = validateLibraryBackup(oldGitHub.stories); } catch {}
            }
            if (!sharedCatalog?.revision && /\.github\.io$/iu.test(location.hostname)) {
                try {
                    const previous = await fetch(new URL('thanh-xuan-ky.library.json', location.href), { signal: AbortSignal.timeout(5000) });
                    if (previous.ok && !sharedCatalog?.revision) legacyLibrary = validateLibraryBackup(await previous.json());
                } catch {}
            }
            await online;
            renderSharedSyncState();
            const refresh = setInterval(refreshSharedLibrary, 12000);
            addEventListener('pageshow',event => { if (event.persisted) recover(); },{ signal });
            addEventListener('pagehide', event => { if (!event.persisted) { clearInterval(refresh); lifecycle.abort(); } },{ signal });
        }

        async function writeSharedLibrary(update, expectedRevision = null) {
            let current;
            try { current = readSharedSnapshot(await siteResponse(await siteRequest('/catalog'))); }
            catch (error) {
                if (error?.name === 'AbortError' || error instanceof TypeError) {
                    throw new Error('Chưa kết nối được thư viện. Bản chỉnh sửa vẫn ở trong biểu mẫu.');
                }
                throw error;
            }
            if (sharedCatalog?.revision > current.revision)
                throw new Error('Bản trên máy chủ cũ hơn bản đang đọc. Hãy kiểm tra đồng bộ trước khi xuất bản.');
            if (expectedRevision !== null && current.revision !== expectedRevision)
                throw new Error('Thư viện trên máy chủ đã thay đổi sau khi bạn xem bản sao lưu. Làm mới thư viện và xác nhận lại trước khi khôi phục.');
            const next = validateLibraryBackup(update(structuredClone(current.stories || [])));
            const body = { baseRevision: current.revision, changeId: newId('commit'), stories: next };
            const serialized = JSON.stringify(body);
            const payloadBytes = new TextEncoder().encode(serialized).length;
            const timeoutMs = Math.min(120000, 30000 + Math.ceil(payloadBytes / 100000) * 1000);
            try {
                const response = await siteRequest('/catalog', { method: 'PUT',
                    headers: { 'Content-Type': 'application/json', ...studioAuth() }, body: serialized }, timeoutMs);
                if ([401,403].includes(response.status)) expireStudioSession();
                const saved = await siteResponse(response);
                const snapshot = readSharedSnapshot({ ...saved, stories: next });
                acceptSharedSnapshot(snapshot, response.headers.get('ETag') || '', false);
                await idbSet(SITE_CACHE_KEY, snapshot);
                catalogConnected = true;
                sharedSyncError = '';
                return next;
            } catch (error) {
                if (error?.name === 'AbortError' || error instanceof TypeError) {
                    const checked = await siteRequest('/catalog').then(siteResponse).catch(() => null);
                    if (checked?.changeId === body.changeId) {
                        const snapshot = readSharedSnapshot(checked);
                        acceptSharedSnapshot(snapshot, '', false);
                        await idbSet(SITE_CACHE_KEY, snapshot);
                        return next;
                    }
                    if (error instanceof TypeError && payloadBytes > 6 * 1024 * 1024) {
                        const mb = (payloadBytes / (1024 * 1024)).toFixed(1).replace('.', ',');
                        throw new Error(`Không gửi được gói ${mb} MB (lỗi mạng/CORS hoặc máy chủ chặn kích thước yêu cầu). Hãy thử tệp âm thanh nhẹ hơn hoặc dùng liên kết HTTPS trực tiếp.`);
                    }
                    throw new Error(error?.name === 'AbortError'
                        ? 'Quá thời gian tải lên. Hãy kiểm tra mạng và làm mới thư viện trước khi thử lại.'
                        : 'Kết nối gián đoạn. Làm mới thư viện trước khi thử lưu lại.');
                }
                throw error;
            }
        }

        async function publishLegacyLibrary() {
            if (!isAdminUser() || !legacyLibrary || sharedCatalog?.revision || libraryWritePending) return;
            if (!await showConfirm('Đưa thư viện cũ lên web?', 'Các tác phẩm đang lưu trên thiết bị sẽ được xuất bản cho độc giả.')) return;
            const saved = await changeLibrary(current => {
                if (current.length && JSON.stringify(current) !== JSON.stringify(legacyLibrary)) {
                    throw new Error('Thư viện trực tuyến đang chứa bản khác. Hãy xem lại trước khi khôi phục.');
                }
                return legacyLibrary;
            });
            if (saved) showToast('Đã đưa thư viện cũ lên web.', 'success');
        }


        let accountSignInPending = false;

        function showLoginError(message = '') {
            const error = byId('login-error');
            error.textContent = message;
            error.hidden = !message;
            byId('login-password').setAttribute('aria-invalid', String(Boolean(message)));
        }

        function openAccountModal(studio = false) {
            if (accountSignInPending) return;
            const admin = isAdminUser();
            const canSignIn = Boolean(SITE_LIBRARY_API && !privateLibrary);
            const form = byId('login-form');
            form.reset();
            byId('login-password').type = 'password';
            byId('password-visibility').setAttribute('aria-pressed','false');
            byId('password-visibility').textContent = 'Hiện mật khẩu';
            byId('account-submit-btn').textContent = 'Vào Studio';
            showLoginError();
            form.hidden = form.inert = !studio || admin || !canSignIn;
            const profileForm = byId('reader-profile-form');
            profileForm.hidden = profileForm.inert = studio;
            byId('device-profile-name').value = studio ? '' : currentUser?.name || '';
            byId('account-reader-actions').hidden = studio;
            byId('clear-reader-profile').hidden = !currentUser;
            byId('account-title').textContent = studio ? (admin ? 'Quản trị Studio' : 'Đăng nhập Studio') : 'Hồ sơ độc giả';
            byId('account-status-card').textContent = studio ? (admin ? 'Phiên quản trị đã xác thực' : canSignIn ?
                'Quản lý tác phẩm, chương và nhạc nền.' : 'Studio xuất bản cần kết nối với máy chủ.') : 'Sổ đọc và tên hiển thị được lưu trên thiết bị này.';
            byId('account-logged-actions').hidden = !admin;
            byId('modal-open-studio-btn').hidden = !admin;
            const switchMode = byId('account-switch-mode');
            switchMode.hidden = !studio && (!canSignIn || admin);
            switchMode.dataset.target = studio ? 'reader' : 'studio';
            switchMode.textContent = studio ? 'Hồ sơ độc giả' : 'Đăng nhập quản trị';
            openModal('account-modal');
            if (!form.hidden) byId('login-email').focus({ preventScroll: true });
        }

        function saveReaderProfile(event) {
            event.preventDefault();
            if (event.currentTarget.inert) return;
            const field = byId('device-profile-name');
            const name = field.value.trim().normalize('NFC');
            if (!name || name.length > 60) { field.focus(); return; }
            if (!writeLocal(READER_PROFILE_KEY, { name })) {
                showToast('Chưa lưu được tên trên thiết bị.', 'warning');
                return;
            }
            currentUser = { name };
            syncPermissionUI();
            closeModal('account-modal');
        }

        function clearReaderProfile() {
            try { localStorage.removeItem(READER_PROFILE_KEY); }
            catch { showToast('Chưa xóa được tên đã lưu.', 'warning'); return; }
            currentUser = null;
            syncPermissionUI();
            openAccountModal();
        }

        function expireStudioSession() {
            setStudioSession(null);
            syncPermissionUI();
            refreshDetailModal();
            if (topModalId() === 'studio-modal') openAccountModal(true);
        }

        async function handleAccountLogin(event) {
            event.preventDefault();
            if (accountSignInPending || event.currentTarget.inert || !SITE_LIBRARY_API || privateLibrary) return;
            const email = byId('login-email').value.trim();
            const passwordField = byId('login-password');
            if (!email || !passwordField.value) return;
            accountSignInPending = true;
            const submit = byId('account-submit-btn');
            submit.disabled = true;
            submit.textContent = 'Đang đăng nhập…';
            showLoginError();
            try {
                const data = await siteResponse(await siteRequest('/login', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password: passwordField.value })
                }));
                setStudioSession(checkedStudioSession(data.token,data.expires));
            } catch (error) {
                const message = [401,403].includes(error.status) ? 'Thông tin đăng nhập không hợp lệ.' :
                    error.status === 429 ? 'Hãy chờ trước khi thử đăng nhập lại.' : 'Chưa kết nối được phiên quản trị. Hãy thử lại.';
                showLoginError(message);
                passwordField.focus();
                return;
            } finally {
                accountSignInPending = false;
                submit.disabled = false;
                submit.textContent = 'Vào Studio';
                passwordField.value = '';
                passwordField.type = 'password';
                byId('password-visibility').setAttribute('aria-pressed','false');
                byId('password-visibility').textContent = 'Hiện mật khẩu';
            }
            syncPermissionUI();
            closeModal('account-modal');
            if (isAdminUser() && !byId('studio-modal').classList.contains('open')) handleStudioAccess();
        }

        function handleAccountLogout() {
            setStudioSession(null);
            syncPermissionUI();
            refreshDetailModal();
            closeModal('studio-modal');
            closeModal('account-modal');
        }


        function handleStudioAccess(tab = 'manage', preselectStoryId = null) {
            if (!SITE_LIBRARY_API || privateLibrary || !navigator.onLine || (!catalogConnected && sharedSyncError)) {
                openLocalStudio(preselectStoryId);
                return;
            }
            if (!isAdminUser()) {
                openAccountModal(true);
                return;
            }
            byId('word-publish-date').value ||= getTodayISO();
            syncStudioStorySelects(preselectStoryId);
            if (tab === 'word' && (storyById(preselectStoryId) || !parsedWordChapters.length)) {
                const mode = storyById(preselectStoryId) ? 'existing' : 'new';
                document.querySelector(`input[name="word-target-mode"][value="${mode}"]`).checked = true;
                toggleWordTargetMode();
            }
            if (tab === 'chapter' && !byId('editing-chapter-id').value) suggestNextChapterNumber();
            byId('chap-date').value ||= getTodayISO();
            byId('story-first-chap-date').value ||= getTodayISO();
            closeModal('story-detail-modal');
            openModal('studio-modal');
            switchStudioTab(tab);
        }

        let studioStoryOptions = '';
        function syncStudioStorySelects(preselect) {
            const fingerprint = JSON.stringify(stories.map(story => [story.id, story.title]));
            const changed = fingerprint !== studioStoryOptions;
            studioStoryOptions = fingerprint;
            for (const id of ['manage-story-select', 'chap-story-select', 'word-target-story-select']) {
                const select = byId(id);
                const current = storyById(preselect) ? preselect : select.value;
                if (changed) select.replaceChildren(...stories.map(story => new Option(story.title, story.id)));
                const next = storyById(current) ? current : stories[0]?.id || '';
                if (select.value !== next) select.value = next;
            }
            if (changed) {
                const editor = byId('studio-story-edit-select');
                const selected = editor.value;
                editor.replaceChildren(new Option('Tạo tác phẩm mới', ''), ...stories.map(story => new Option(story.title, story.id)));
                editor.value = storyById(selected) ? selected : '';
                const existing = document.querySelector('input[name="word-target-mode"][value="existing"]');
                existing.disabled = !stories.length;
                if (!stories.length) document.querySelector('input[name="word-target-mode"][value="new"]').checked = true;
                toggleWordTargetMode();
            }
            if (!byId('panel-studio-manage').classList.contains('hidden')) renderStudioManagement();
        }

        function switchStudioTab(tab) {
            if(studioTab==='chapter'&&tab!=='chapter'&&tx8Dirty){tx8SaveRecovery();tx8Dirty=false;}
            if (!isAdminUser()) return;
            const panels = { manage: 'panel-studio-manage', word: 'panel-import-word', chapter: 'form-add-chapter',
                story: 'form-add-story', sync: 'panel-github-sync', backup: 'panel-backup-export' };
            if (!Object.hasOwn(panels, tab)) tab = 'manage';
            if (studioTab !== tab) {studioScrollByTab.set(studioTab,document.querySelector('#studio-modal .studio-body').scrollTop);closeStudioMusicPreviews();}
            for (const [key, id] of Object.entries(panels)) {
                byId(id).classList.toggle('hidden', key !== tab);
                byId(`tab-btn-${key}`).setAttribute('aria-pressed',String(key === tab));
            }
            const panel = byId(panels[tab]);
            if (!motionPreference.matches && studioTab !== tab) {
                studioPanelTransition?.cancel();
                const order = Object.keys(panels);
                const direction = order.indexOf(tab) >= order.indexOf(studioTab) ? 1 : -1;
                studioPanelTransition = panel.animate([{ transform: `translateX(${direction * 12}px)`, opacity: .66 }, { transform: "none", opacity: 1 }], { duration: 290, easing: "cubic-bezier(.18,.82,.24,1)" });
            }
            if (tab === 'manage') renderStudioManagement();
            if (tab === 'chapter' && !byId('chap-number').value) suggestNextChapterNumber();
            if (tab === 'sync') renderSharedSyncState();
            if(studioTab!==tab)document.querySelector('#studio-modal .studio-body').scrollTop=studioScrollByTab.get(tab)||0;
            studioTab = tab;
            studioHotbarSelect(tab);
        }


        async function deleteStory(storyId) {
            if (!isAdminUser() || libraryWritePending) return;
            const story = storyById(storyId);
            if (!story || !await showConfirm('Xóa tác phẩm?',
                `“${story.title}” và toàn bộ ${wholeNumber.format(story.chapters.length)} chương sẽ bị gỡ khỏi web.`)) return;
            const snapshot = JSON.stringify(story);
            const saved = await changeLibrary(library => {
                if (JSON.stringify(storyById(storyId, library)) !== snapshot) {
                    throw new Error('Tác phẩm vừa thay đổi. Hãy xem lại trước khi xóa.');
                }
                return library.filter(item => item.id !== storyId);
            });
            if (saved) {
                if (editingStoryId === storyId) selectStudioStory('');
                if (byId('editing-chapter-id').value && !storyById(byId('chap-story-select').value)?.chapters
                    .some(chapter => chapter.id === byId('editing-chapter-id').value)) cancelEditChapterMode();
                showToast('Đã xóa tác phẩm khỏi web.', 'success');
            }
        }

        let editingChapterSnapshot = null;

        function closeStudioMusicPreviews() {
            document.querySelectorAll('[data-music-preview][aria-expanded="true"]').forEach(button => {
                stopSoundtrackPlayer(byId(button.getAttribute('aria-controls')));
                updateSoundtrackButton(button, false);
                button.textContent = button.dataset.previewLabel || 'Nghe thử';
            });
        }

        function toggleStudioMusicPreview(button) {
            if (!isAdminUser()) return;
            const prefix = button.dataset.musicPreview;
            const player = byId(button.getAttribute('aria-controls'));
            if (!player.classList.contains('hidden')) { closeStudioMusicPreviews(); return; }
            const address = byId(`${prefix}-soundtrack-url`);
            const url = soundtrackURL(address.value.trim());
            if (!url) {
                address.focus();
                showToast('Điền đường dẫn nhạc hợp lệ để nghe thử.', 'warning');
                return;
            }
            closeStudioMusicPreviews();
            const title = byId(`${prefix}-soundtrack-title`).value.trim() || 'Nghe thử nhạc nền';
            if (toggleSoundtrackPlayer(button, player, { url, title }, true)) button.textContent = 'Dừng nghe thử';
        }

        function cancelEditChapterMode() {
            if(tx8Dirty){tx8SaveRecovery();tx8Dirty=false;}
            closeStudioMusicPreviews();
            const selectedStory = byId('chap-story-select').value;
            byId('form-add-chapter').reset();
            byId('chap-story-select').disabled = false;
            if (storyById(selectedStory)) byId('chap-story-select').value = selectedStory;
            byId('editing-chapter-id').value = '';
            byId('edit-chapter-banner').classList.add('hidden');
            byId('chap-submit-btn').textContent = 'Xuất bản chương mới';
            byId('chap-date').value = getTodayISO();
            editingChapterSnapshot = null;
            txLoadChapterEditor(null);
            identifyStudioTrack('chap', false);
            suggestNextChapterNumber();
            updateWordCount();
        }

        function suggestNextChapterNumber() {
            if (byId('editing-chapter-id').value) return;
            const story = storyById(byId('chap-story-select').value);
            const kind=byId('tx-chapter-kind')?.value||'normal';
            const highest = story?.chapters.filter(c=>(c.chapterKind||'normal')===kind).reduce((max, chapter) => Math.max(max, Number(chapter.sourceNumber??chapter.number) || 0), 0) || 0;
            byId('chap-number').value = highest + 1;
        }

        let txWordCountTimer = 0;
        function updateWordCount(immediate = false) {
            const run = () => {
                txWordCountTimer = 0;
                txSyncEditor();
                const out = byId('chap-word-count');
                const field = byId('chap-content');
                if (out && field) out.textContent = `${wholeNumber.format(countWords(field.value))} từ`;
                if (typeof globalThis.txkOnManuscriptChanged === 'function') globalThis.txkOnManuscriptChanged();
            };
            clearTimeout(txWordCountTimer);
            if (immediate) run();
            else txWordCountTimer = setTimeout(run, 160);
        }

        function editChapter(storyId, index) {
            if (!isAdminUser()) return;
            if(tx8Dirty){tx8SaveRecovery();tx8Dirty=false;}
            closeStudioMusicPreviews();
            const chapter = storyById(storyId)?.chapters[index];
            if (!chapter) return;
            if (readerChapter) closeReader();
            handleStudioAccess('chapter', storyId);
            editingChapterSnapshot = JSON.stringify(chapter);
            byId('chap-story-select').value = storyId;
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
            const disChk = byId('chap-disable-story-soundtrack');
            if (disChk) disChk.checked = Boolean(chapter.disableStorySoundtrack);
            byId('chap-content').value = chapter.content;
            txLoadChapterEditor(chapter);
            identifyStudioTrack('chap', false);
            updateWordCount();
            byId('chap-title').focus({ preventScroll: true });
        }

        function editCurrentReaderChapter() {
            if (readerChapter) editChapter(readerStory.id, readerIndex);
        }

        function openAddChapter(storyId) {
            if (!isAdminUser()) return;
            if (readerChapter) closeReader();
            cancelEditChapterMode();
            handleStudioAccess('chapter', storyId);
        }

        function openAddChapterForCurrentStory() {
            if (readerStory) openAddChapter(readerStory.id);
        }

        async function handleSaveChapter(event, { keepEditor = false } = {}) {
            event.preventDefault();
            if (!isAdminUser() || libraryWritePending) return;
            if (studioAudioReads.size) {
                showToast('Đợi Studio đọc xong tệp âm thanh rồi lưu chương.', 'info');
                return;
            }
            const chapterId = byId('editing-chapter-id').value;
            const storyId = byId('chap-story-select').value;
            const title = byId('chap-title').value.trim();
            const content = byId('chap-content').value;
            if (!title || !content.trim()) { showToast('Hãy nhập tiêu đề và nội dung chương.', 'warning'); return; }
            const url = byId('chap-soundtrack-url').value.trim();
            const address = soundtrackURL(url);
            if (url && (!address || !describeSoundtrack(address))) {
                byId('chap-soundtrack-url').focus();
                showToast('Hãy dùng link tệp âm thanh, video YouTube hoặc Spotify.', 'warning');
                return;
            }
            const rawPart = byId('chap-part').value.trim();
            const canonicalPart = typeof globalThis.txkCanonicalizePart === 'function'
                ? globalThis.txkCanonicalizePart(storyById(storyId), rawPart)
                : rawPart;
            if (canonicalPart && canonicalPart !== rawPart) byId('chap-part').value = canonicalPart;
            const chapter = {
                id: chapterId || newId('ch'), title, content, number: Number(byId('chap-number').value),
                date: byId('chap-date').value || getTodayISO(), part: canonicalPart,
                note: byId('chap-note').value.trim(), soundtrackTitle: byId('chap-soundtrack-title').value.trim(), soundtrackUrl: url,
                soundtrack: url ? { title: byId('chap-soundtrack-title').value.trim(), url } : null,
                disableStorySoundtrack: Boolean(byId('chap-disable-story-soundtrack')?.checked),
                formats: txValidFormats(txEditorFormats, content), musicCues: txReadCues(), uploadedAudio: txUploadedAudio,
                chapterKind: byId('tx-chapter-kind').value
            };
            if (chapter.musicCues.some(c => !c.anchor || !content.includes(c.anchor) || (!c.upload && !soundtrackURL(c.url)))) { showToast('Kiểm tra câu neo và nguồn nhạc của từng mốc.', 'warning'); return; }
            const snapshot = editingChapterSnapshot;
            const saved = await changeLibrary(library => {
                const story = storyById(storyId, library);
                if (!story) throw new Error('Không tìm thấy tác phẩm.');
                const index = chapterIndexById(story, chapterId);
                if (chapterId && (index < 0 || JSON.stringify(story.chapters[index]) !== snapshot)) {
                    throw new Error('Chương đã thay đổi ở cửa sổ khác. Mở lại chương để chỉnh sửa.');
                }
                const existing = story.chapters[index];
                chapter.sourceNumber = chapter.number;
                if (existing) chapter.number = existing.number;
                else chapter.number = Math.max(0, ...story.chapters.map(c => Number(c.number)||0)) + 1;
                if (story.chapters.some(item => item.id !== chapterId && Number(item.number) === chapter.number)) {
                    throw new Error('Tác phẩm đã có số chương này.');
                }
                if (index >= 0) story.chapters[index] = { ...story.chapters[index], ...chapter };
                else story.chapters.push(chapter);
                story.chapters.sort((a, b) => a.number - b.number);
                return library;
            });
            if (!saved) return;
            tx8Dirty=false;clearTimeout(tx8DraftTimer);
            if (keepEditor && byId('editing-chapter-id').value === chapter.id && byId('chap-story-select').value === storyId) {
                const story = storyById(storyId);
                editingChapterSnapshot = JSON.stringify(story.chapters[chapterIndexById(story, chapter.id)]);
            } else if (!keepEditor) {
                cancelEditChapterMode();
                handleStudioAccess('manage', storyId);
            }
            showToast(chapterId ? 'Đã lưu chỉnh sửa.' : 'Đã xuất bản chương mới.', 'success');
        }

        async function deleteChapter(storyId, index) {
            if (!isAdminUser()) return;
            const chapter = storyById(storyId)?.chapters[index];
            if (!chapter || !await showConfirm('Xóa chương?', `“${chapter.title}” sẽ bị xóa khỏi thư viện.`)) return;
            const saved = await changeLibrary(library => {
                const story = storyById(storyId, library);
                const current = story?.chapters.find(item => item.id === chapter.id);
                if (!current || JSON.stringify(current) !== JSON.stringify(chapter)) {
                    throw new Error('Chương vừa thay đổi. Hãy xem lại trước khi xóa.');
                }
                story.chapters = story.chapters.filter(item => item.id !== chapter.id);
                return library;
            });
            if (saved) {
                if (byId('editing-chapter-id').value === chapter.id) cancelEditChapterMode();
                showToast('Đã xóa chương khỏi web.', 'success');
            }
        }

        async function compressImageFile(file, maxEdge = 1200, quality = .87) {
            const img = new Image();
            const url = URL.createObjectURL(file);
            try {
                img.src = url;
                await img.decode();
                const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
                canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
                const context = canvas.getContext('2d', { alpha: false });
                context.fillStyle = '#f8f6ef';
                context.fillRect(0, 0, canvas.width, canvas.height);
                context.drawImage(img, 0, 0, canvas.width, canvas.height);
                return canvas.toDataURL('image/jpeg', quality);
            } catch {
                throw new Error('Không đọc được định dạng ảnh này.');
            } finally {
                URL.revokeObjectURL(url);
            }
        }

        function triggerQuickCoverUpload(storyId) {
            if (!isAdminUser()) return;
            quickCoverTargetStoryId = storyId;
            const input = byId('quick-cover-file-input');
            input.value = '';
            input.click();
        }

        async function handleQuickCoverUpload(event) {
            const storyId = quickCoverTargetStoryId;
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file || !storyId || !isAdminUser()) return;
            try {
                const image = await compressImageFile(file);
                await setStoryCover(storyId, image);
            } catch (error) { showToast(error.message, 'warning'); }
        }

        async function setStoryCover(storyId, image) {
            const saved = await changeLibrary(library => {
                const story = storyById(storyId, library);
                if (!story) throw new Error('Không còn tìm thấy tác phẩm.');
                story.coverImage = image;
                return library;
            });
            if (saved) showToast(image ? 'Đã lưu ảnh bìa.' : 'Đã khôi phục bìa biển.');
        }

        async function exportAllStoriesJSON() {
            if (!isAdminUser()) return;
            await refreshSharedLibrary();
            const backup = {
                format: 'thanh-xuan-ky', version: 1, exportedAt: new Date().toISOString(),
                sourceRevision: sharedCatalog?.stories && JSON.stringify(sharedCatalog.stories) === JSON.stringify(stories) ? sharedCatalog.revision : null,
                stories
            };
            downloadBlob(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' }), `thanh-xuan-ky-${getTodayISO()}.json`);
        }

        function validateLibraryBackup(value) {
            if (value && !Array.isArray(value) &&
                ((value.format !== undefined && value.format !== 'thanh-xuan-ky') ||
                 (value.version !== undefined && value.version !== 1))) {
                throw new Error('Phiên bản sao lưu này chưa được hỗ trợ.');
            }
            const entries = Array.isArray(value) ? value : value?.stories;
            if (!Array.isArray(entries)) throw new Error('Tệp không chứa danh sách tác phẩm.');
            const allStories = new Set();
            const allChapters = new Set();
            return entries.map((story, index) => {
                if (!story || typeof story.id !== 'string' || !story.id || allStories.has(story.id)
                    || typeof story.title !== 'string' || !story.title.trim() || !Array.isArray(story.chapters)) {
                    throw new Error(`Tác phẩm thứ ${index + 1} thiếu dữ liệu hoặc trùng mã.`);
                }
                allStories.add(story.id);
                const chapters = story.chapters.map((chapter, position) => {
                    if (!chapter || typeof chapter.id !== 'string' || !chapter.id || allChapters.has(chapter.id)
                        || typeof chapter.title !== 'string' || !chapter.title.trim() || typeof chapter.content !== 'string'
                        || !Number.isSafeInteger(Number(chapter.number)) || Number(chapter.number) < 0) {
                        throw new Error(`Chương thứ ${position + 1} trong “${story.title}” thiếu dữ liệu hoặc trùng mã.`);
                    }
                    allChapters.add(chapter.id);
                    const normalized = { ...chapter, number: Number(chapter.number) };
                    tx6RestoreFormats(normalized);
                    for (const key of ['date', 'part', 'note', 'soundtrackTitle', 'soundtrackUrl']) {
                        if (key in normalized && typeof normalized[key] !== 'string') normalized[key] = '';
                    }
                    return normalized;
                });
                const normalized = { ...story, chapters };
                for (const key of ['author', 'genre', 'status', 'synopsis', 'coverClass', 'coverImage', 'soundtrackTitle', 'soundtrackUrl']) {
                    if (typeof normalized[key] !== 'string') normalized[key] = '';
                }
                return normalized;
            });
        }

        async function importAllStoriesJSON(event) {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file || !isAdminUser() || libraryWritePending) return;
            if (file.size > 100 * 1024 * 1024) { showToast('Tệp sao lưu vượt quá 100 MB.', 'warning'); return; }
            let imported, backup;
            try {
                backup = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
                imported = validateLibraryBackup(backup);
            } catch (error) {
                showToast(error instanceof SyntaxError ? 'Tệp sao lưu chưa đúng định dạng JSON.' : error.message, 'warning');
                return;
            }
            const count = imported.reduce((sum, story) => sum + story.chapters.length, 0);
            let current;
            try { current = readSharedSnapshot(await siteResponse(await siteRequest('/catalog'))); }
            catch { showToast('Chưa kiểm tra được phiên bản máy chủ. Không khôi phục để tránh mất dữ liệu.', 'warning'); return; }
            const backupRev = Number.isSafeInteger(backup?.sourceRevision) ? ` Bản sao: phiên bản ${backup.sourceRevision}.` : ' Bản sao không ghi phiên bản.';
            const warning = Number.isSafeInteger(backup?.sourceRevision) && backup.sourceRevision < current.revision
                ? ' Bản sao cũ hơn máy chủ; các thay đổi mới sẽ bị thay thế nếu bạn tiếp tục.' : '';
            if (!await showConfirm('Khôi phục toàn bộ thư viện?', `Bản sao có ${imported.length} tác phẩm và ${count} chương. Máy chủ: phiên bản ${current.revision}.${backupRev}${warning} Thao tác sẽ thay thế toàn bộ thư viện; nếu máy chủ thay đổi trong lúc xác nhận, thao tác sẽ bị chặn.`)) return;
            if (await changeLibrary(() => imported, current.revision)) {
                cancelEditChapterMode();
                resetWordImportState();
                syncStudioStorySelects();
                selectStudioStory('');
                showToast('Đã khôi phục thư viện từ tệp JSON.', 'success');
            }
        }


        const manuscriptNumberWords = {
            khong: 0, mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, lam: 5, sau: 6, bay: 7, tam: 8, chin: 9,
            muoi: 10, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
            ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
            seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40,
            fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, first: 1, second: 2, third: 3
        };
        const manuscriptSentenceSegmenter = typeof Intl.Segmenter === 'function'
            ? new Intl.Segmenter('vi', { granularity: 'sentence' }) : null;

        function manuscriptOrdinal(value) {
            const text = value.replace(/^(?:thứ|thu|number|no\.?)\s+/iu, '').trim();
            const digits = text.match(/^(\d{1,6})(?:[.)\]:：–—-]+|\s+|$)(.*)$/u);
            if (digits) return { number: Number(digits[1]), rest: digits[2].trim().replace(/^[:：–—-]\s*/u, '') };
            const roman = text.match(/^([ivxlcdm]{1,12})(?:[.)\]:：–—-]+|\s+|$)(.*)$/iu);
            if (roman && /^(?:m{0,3})(?:cm|cd|d?c{0,3})(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})$/i.test(roman[1])) {
                const values = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
                const numbers = [...roman[1].toLowerCase()].map(character => values[character]);
                const number = numbers.reduce((sum, unit, index) => sum + (unit < (numbers[index + 1] || 0) ? -unit : unit), 0);
                return { number, rest: roman[2].trim().replace(/^[:：–—-]\s*/u, '') };
            }
            const prefix = text.match(/^[\p{L}-]+(?:\s+[\p{L}-]+){0,4}/u)?.[0] || '';
            const words = prefix.split(/\s+/u).filter(Boolean);
            for (let length = words.length; length > 0; length--) {
                const phrase = words.slice(0, length).join(' ');
                const key = foldText(phrase).replace(/-/g, ' ');
                let number = Object.hasOwn(manuscriptNumberWords, key) ? manuscriptNumberWords[key] : undefined;
                const vietnamese = key.match(/^(?:([a-z]+) )?muoi(?: ([a-z]+))?$/u);
                const english = key.match(/^(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety) ([a-z]+)$/u);
                if (vietnamese) {
                    const tens = vietnamese[1] ? manuscriptNumberWords[vietnamese[1]] : 1;
                    const units = vietnamese[2] ? manuscriptNumberWords[vietnamese[2]] : 0;
                    if (tens >= 1 && tens <= 9 && units >= 0 && units <= 9) number = 10 * tens + units;
                }
                if (english) {
                    const units = manuscriptNumberWords[english[2]];
                    if (units >= 1 && units <= 9) number = manuscriptNumberWords[english[1]] + units;
                }
                if (number === undefined) continue;
                const next = [...prefix.matchAll(/\S+/gu)][length - 1];
                return { number, rest: text.slice(next.index + next[0].length).trim().replace(/^[:：.―–—-]\s*/u, '') };
            }
            return null;
        }

        function suggestManuscriptOverview(text, maxLength = 300) {
            const opening = String(text || '').slice(0, 3600).split(/\n\s*\n/u).filter(paragraph =>
                paragraph.trim() && !/^\s*(?:p\.?s\.?\s*:|https?:\/\/)/iu.test(paragraph));
            const paragraphs = opening.slice(0, 5).map(paragraph => paragraph.trim().replace(/\s+/gu, ' '));
            const prose = paragraphs.find(paragraph => paragraph.length >= 39 &&
                !/^[“"'—–-]/u.test(paragraph)) || paragraphs.find(paragraph => paragraph.length >= 20) || paragraphs[0] || '';
            if (!prose) return '';
            const sentences = manuscriptSentenceSegmenter
                ? [...manuscriptSentenceSegmenter.segment(prose)].map(item => item.segment.trim()).filter(Boolean)
                : (prose.match(/[^.!?…]+(?:[.!?…]+[”"]?|$)/gu) || [prose]).map(item => item.trim());
            const chosen = [];
            for (const sentence of sentences) {
                if (chosen.length && chosen.join(' ').length + sentence.length + 1 > maxLength) break;
                chosen.push(sentence);
                if (chosen.length === 2) break;
            }
            const result = chosen.join(' ') || prose;
            if (result.length <= maxLength) return result;
            const pass = result.slice(0, maxLength - 1);
            const edge = pass.lastIndexOf(' ');
            return (edge > maxLength * .65 ? pass.slice(0, edge) : pass).trimEnd() + '…';
        }

        function suggestBookSynopsis(chapters) {
            const main = chapters.filter(chapter => chapter.number !== 0);
            const opening = main[0] || chapters[0];
            if (!opening) return '';
            const lead = suggestManuscriptOverview(opening.content, 240);
            const words = text => new Set(foldText(text).match(/\b[a-z]{4,}\b/gu) || []);
            const leadWords = words(lead);
            let bridge = '';
            let best = 0;
            for (const chapter of main.slice(1, 4)) {
                const candidate = suggestManuscriptOverview(chapter.content, 155);
                const shared = [...words(candidate)].filter(word => leadWords.has(word)).length;
                if (shared > best && candidate.length > 30 && !lead.includes(candidate) && !lead.endsWith('…')) {
                    bridge = candidate;
                    best = shared;
                }
            }
            return best >= 2 ? [lead, bridge].join(' ') : suggestManuscriptOverview(opening.content);
        }

        function manuscriptRows(text, hints) {
            let fenced = false;
            return text.split('\n').map((raw, index) => {
                const trimmed = raw.trim();
                if (/^(?:```|~~~)/u.test(trimmed)) {
                    const marker = trimmed.slice(0, 3);
                    if (!fenced) fenced = marker;
                    else if (fenced === marker && trimmed === marker) fenced = false;
                    return { index, raw, value: trimmed, fenced: true };
                }
                const markdown = fenced ? null : trimmed.match(/^(#{1,6})\s+(.+?)(?:\s+#+)?$/u);
                const wrapped = (markdown?.[2] || trimmed).replace(/^(?:\*\*|__)(.+)(?:\*\*|__)$/u, '$1').trim();
                return {
                    index, raw, value: wrapped, fenced,
                    level: markdown?.[1].length || hints.get(index)?.level || 0,
                    bookTitle: hints.get(index)?.bookTitle || false,
                    emphasis: hints.get(index)?.emphasis || false,
                    word: Boolean(hints.get(index)?.level)
                };
            });
        }

        function readManuscriptHeading(row) {
            const value = row.value;
            if (row.fenced || row.bookTitle || !value || /\.{3,}\s*\d+\s*$/u.test(value) || /https?:\/\//iu.test(value)) return null;
            const strongHeading = row.level > 0 || row.emphasis || (value === value.toLocaleUpperCase('vi') && /\p{L}/u.test(value));
            const explicit = (tail, ordinal) => {
                if (!ordinal) return /^[:：–—-]/u.test(tail);
                const prefix = tail.slice(0, tail.length - ordinal.rest.length).trimEnd();
                return !ordinal.rest || strongHeading || /[:：–—.\-)]$/u.test(prefix);
            };
            // Explicit structural labels take precedence over typography or generic subheadings.
            const special = value.match(/^(?:chương|chuong|chapter)\s+(?:đặc\s+biệt|dac\s+biet|special)(?=$|\s|[:：–—-])\s*(.*)$/iu)
                || value.match(/^special\s+chapter(?=$|\s|[:：–—-])\s*(.*)$/iu);
            if (special) {
                const tail = special[1].trim();
                const ordinal = manuscriptOrdinal(tail);
                if (strongHeading || !tail || explicit(tail, ordinal) || /^[:：–—-]/u.test(tail)) {
                    return { ...row, kind: 'chapter', chapterKind: 'special', number: ordinal?.number,
                        title: ordinal?.rest || (ordinal ? '' : tail.replace(/^[:：–—-]\s*/u, '')) };
                }
            }
            const chapter = value.match(/^(chương|chuong|chapter|ch\.)\s*(?:[:：]\s*|\s+)(.+)$/iu);
            if (chapter) {
                const ordinal = manuscriptOrdinal(chapter[2]);
                const prefixedColon = /^(?:chương|chuong|chapter|ch\.)\s*[:：]/iu.test(value);
                // A reference in ordinary prose (e.g. “Chương 44 khép lại…”) is not a chapter.
                if ((ordinal && explicit(chapter[2], ordinal)) || (!ordinal && (row.level || prefixedColon))) {
                    return { ...row, kind: 'chapter', number: ordinal?.number, title: ordinal?.rest || (ordinal ? '' : chapter[2]) };
                }
            }
            const named = value.match(/^(lời mở đầu|loi mo dau|mở đầu|mo dau|lời tựa|loi tua|dẫn nhập|dan nhap|prologue|preface|hồi kết|hoi ket|lời kết|loi ket|hậu truyện|hau truyen|ngoại truyện|ngoai truyen|epilogue|interlude|phụ lục|phu luc|afterword)(?=$|\s*[:：–—-]|\s+\d)(.*)$/iu);
            if (named) {
                const isOpening = /^(?:loi mo dau|mo dau|loi tua|dan nhap|prologue|preface)$/u.test(foldText(named[1]));
                const tail = named[2].trim();
                const ordinal = manuscriptOrdinal(tail);
                const label = named[1].charAt(0).toLocaleUpperCase('vi') + named[1].slice(1).toLocaleLowerCase('vi');
                return { ...row, kind: 'chapter', chapterKind: isOpening ? 'normal' : 'extra', number: isOpening ? 0 : ordinal?.number,
                    sourceLabel: label + (ordinal ? ` ${ordinal.number}` : ''), title: (ordinal?.rest || tail.replace(/^[:：–—-]\s*/u, '')) || label };
            }
            const part = value.match(/^(phần|phan|quyển|quyen|hồi|hoi|tập|tap|bộ|bo|arc|part|volume|book)\s+(.+)$/iu);
            if (part) {
                const ordinal = manuscriptOrdinal(part[2]);
                if ((ordinal && explicit(part[2], ordinal)) || ordinal || strongHeading && /[:：–—-]/u.test(part[2])) {
                    const kind = foldText(part[1]);
                    const depth = /^(quyen|volume|book)$/u.test(kind) ? 0 : /^(tap)$/u.test(kind) ? 1 : /^(phan|part)$/u.test(kind) ? 2 : 3;
                    return { ...row, kind: 'part', depth, title: value };
                }
            }
            if (value.length > 156) return null;
            if (row.level > 0 && row.level <= 3) return { ...row, kind: 'style', title: value };
            const numbered = value.match(/^(\d{1,4}|[IVXLCDM]{1,8})\s*[.)：:–—]\s+(.{2,120})$/u);
            const simpleRoman = /^[IVXLCDM]{1,8}$/u.test(value);
            if (numbered || simpleRoman) {
                const ordinal = manuscriptOrdinal(numbered?.[1] || value);
                if (ordinal) return { ...row, kind: 'numbered', number: ordinal.number, title: numbered?.[2] || '' };
            }
            if (value.length <= 83 && !/[.!?…]$/u.test(value) && /\p{L}{2}/u.test(value)
                && value === value.toLocaleUpperCase('vi')) return { ...row, kind: 'caps', title: value };
            return null;
        }

        function manuscriptMetadata(rows, firstChapter, sourceName) {
            let title = '';
            let author = '';
            let synopsis = '';
            const consumed = new Set();
            const limit = Math.min(firstChapter, 40);
            const firstText = rows.findIndex(row => row.value);
            for (let i = 0; i < limit; i++) {
                const row = rows[i];
                if (!row || row.fenced) continue;
                const match = row.value.match(/^([^:：]{3,32})\s*[:：]\s*(.*)$/u);
                const key = foldText(match?.[1] || '').trim();
                const value = match?.[2]?.trim() || '';
                if (/^(ten truyen|ten sach|tac pham|tieu de|title|book title)$/u.test(key) && value) {
                    title ||= value;
                    consumed.add(i);
                } else if (/^(tac gia|nguoi viet|author|written by)$/u.test(key) && value) {
                    author ||= value;
                    consumed.add(i);
                } else if (/^(van an|gioi thieu|mo ta|tom tat|synopsis|summary|description)$/u.test(key)) {
                    const lines = value ? [value] : [];
                    consumed.add(i);
                    let j = i + 1;
                    while (j < firstChapter && j < rows.length && !rows[j].value) j++;
                    if (!value) {
                        while (j < firstChapter && j < rows.length && rows[j].value && !rows[j].fenced && !readManuscriptHeading(rows[j])) {
                            lines.push(rows[j].raw);
                            consumed.add(j++);
                        }
                    }
                    synopsis ||= lines.join('\n').trim();
                } else if (row.bookTitle && row.value) {
                    title ||= row.value;
                    consumed.add(i);
                } else if (i === firstText && firstChapter < rows.length && row.value.length >= 4 && row.value.length <= 120
                    && ((row.level === 1 && !row.word)
                        || /^(?:tac gia|author)\s*[:：]/u.test(foldText(rows[i + 1]?.value)))) {
                    title ||= row.value;
                    consumed.add(i);
                }
            }
            const filenameTitle = sourceName.replace(/\.(docx|txt|md)$/iu, '').replace(/_+/gu, ' ').trim();
            return { title: title || filenameTitle || '', author, synopsis, consumed };
        }

        function analyzeManuscript(raw, sourceName = '', hints = new Map(), mode = 'auto') {
            const normalized = raw.replace(/^\uFEFF/u, '').replace(/\r\n?/gu, '\n');
            const rows = manuscriptRows(normalized, hints);
            const candidates = rows.map(readManuscriptHeading).filter(Boolean);
            const hard = candidates.filter(candidate => candidate.kind === 'chapter');
            const parts = candidates.filter(candidate => candidate.kind === 'part');
            const styled = candidates.filter(candidate => candidate.kind === 'style');
            const tocAt = rows.findIndex(row => /^(?:muc luc|table of contents|contents)\s*:?\s*$/u.test(foldText(row.value)));
            const hasText = (from, to) => rows.slice(from, to).some(row =>
                row.value && !/^(?:[-*_=~•·\s]{3,}|[.·]{2,}\s*\d+)\s*$/u.test(row.value));
            const structuralRows = new Set(candidates.map(candidate => candidate.index));
            const hasProse = (from, to) => rows.slice(from, to).some(row =>
                row.value.length >= 12 && !structuralRows.has(row.index) &&
                !/\.{3,}\s*\d+\s*$/u.test(row.value));
            const hasBody = (candidate, index, outline) => hasProse(candidate.index + 1, outline[index + 1]?.index ?? rows.length);
            const firstVolume = parts[0];
            const lowerStyles = firstVolume?.level
                ? styled.filter(candidate => candidate.index > firstVolume.index && candidate.level > firstVolume.level)
                : styled;
            const chapterStyles = lowerStyles.length ? lowerStyles : styled;
            const sortedOutline = [...hard, ...chapterStyles, ...parts].sort((a, b) => a.index - b.index);
            const validStyles = sortedOutline.filter((candidate, index) =>
                candidate.kind === 'style' && candidate.index !== tocAt && hasBody(candidate, index, sortedOutline));
            const explicitStyles = new Set(hard.filter(candidate => candidate.level && candidate.number !== 0)
                .map(candidate => candidate.level));
            let starts;
            if (hard.length) {
                starts = [...hard, ...validStyles.filter(candidate => explicitStyles.size === 1 &&
                    explicitStyles.has(candidate.level) && candidate.index >= hard[0].index)];
            } else {
                const level = validStyles.reduce((min, candidate) => Math.min(min, candidate.level), Infinity);
                const styleHeadings = validStyles.filter(candidate => candidate.level === level);
                const generic = candidates.filter(candidate => candidate.kind === 'numbered' || candidate.kind === 'caps')
                    .filter(candidate => !rows[candidate.index - 1]?.value && !rows[candidate.index + 1]?.value);
                const plausible = generic.filter(hasBody);
                starts = styleHeadings.length ? styleHeadings
                    : plausible.length >= 2 ? plausible : parts;
            }
            starts.sort((a, b) => a.index - b.index);

            // Bỏ vai trò tiêu đề của các dòng mục lục trùng nhau. Bản văn gốc vẫn nằm trong phần mở đầu.
            if (tocAt >= 0 && tocAt < 32 && starts.length > 1) {
                const firstBody = starts.findIndex((candidate, index) => candidate.index > tocAt
                    && hasBody(candidate, index, starts));
                if (firstBody > 0) {
                    const keyOf = candidate => `${candidate.number ?? ''}|${foldText(candidate.title)}`;
                    const bodyKeys = new Set(starts.slice(firstBody).map(keyOf));
                    starts = starts.filter((candidate, index) => index >= firstBody || candidate.index < tocAt
                        || !bodyKeys.has(keyOf(candidate)));
                }
            }
            if (!hard.length) starts = starts.filter((candidate, index) => hasText(candidate.index + 1, starts[index + 1]?.index ?? rows.length));
            const first = starts[0]?.index ?? rows.length;
            const metadata = manuscriptMetadata(rows, first, sourceName);
            if (tocAt >= 0 && tocAt < first && starts.length > 1) {
                const tocRows = rows.slice(tocAt + 1, first);
                const navigationOnly = row => !row.value || readManuscriptHeading(row) || /[.·]{3,}\s*\d+\s*$/u.test(row.value);
                if (tocRows.some(row => row.value) && tocRows.every(navigationOnly)) {
                    metadata.consumed.add(tocAt);
                    tocRows.forEach(row => metadata.consumed.add(row.index));
                }
            }
            const trackParts = starts[0]?.kind !== 'part';
            const lastChapterStart = starts.at(-1)?.index ?? -1;
            const partAt = trackParts ? new Map(parts.filter(part => part.index < lastChapterStart)
                .map(part => [part.index, part.value])) : new Map();
            const skipRows = new Set([...metadata.consumed, ...partAt.keys()]);
            const contentFrom = (from, to) => rows.slice(from, to).filter(row => !skipRows.has(row.index)).map(row => row.raw).join('\n').trim();
            const chapters = [];
            const addChapter = (title, content, number, part = '', chapterKind = 'normal', sourceLabel = '', confidence = 'review') => {
                chapters.push({ title, content, number, sourceNumber: number, chapterKind, sourceLabel, part, confidence, selected: Boolean(content.trim()), note: suggestManuscriptOverview(content, 160) });
            };
            if (mode === 'single' || !starts.length) {
                const body = mode === 'single' || !metadata.consumed.size ? normalized.trim() : contentFrom(0, rows.length);
                addChapter(metadata.title || starts[0]?.title || 'Chương 1', body || normalized.trim(), 1);
            } else {
                let preamble = contentFrom(0, first);
                let part = '';
                const outline = [];
                let partCursor = 0;
                let nextNumber = 1;
                let nextSpecial = 1;
                let nextExtra = 1;
                starts.forEach((candidate, index) => {
                    while (partCursor < parts.length && parts[partCursor].index < candidate.index) {
                        if (trackParts) {
                            const section = parts[partCursor];
                            while (outline.length && outline.at(-1).depth >= section.depth) outline.pop();
                            if (section.depth === 0) { nextNumber = 1; nextSpecial = 1; nextExtra = 1; }
                            outline.push(section);
                            part = outline.map(item => item.value).join(' › ');
                        }
                        partCursor++;
                    }
                    const kind = candidate.chapterKind || 'normal';
                    const number = candidate.number ?? (kind === 'special' ? nextSpecial : kind === 'extra' ? nextExtra : nextNumber);
                    if (kind === 'special') nextSpecial = Math.max(nextSpecial, number + 1);
                    else if (kind === 'extra') nextExtra = Math.max(nextExtra, number + 1);
                    else nextNumber = Math.max(nextNumber, number + 1);
                    let title = candidate.title;
                    let from = candidate.index + 1;
                    const to = starts[index + 1]?.index ?? rows.length;
                    if (!title) {
                        let possible = from;
                        while (possible < to && !rows[possible].value) possible++;
                        const line = rows[possible]?.value || '';
                        const separated = !rows[possible + 1]?.value;
                        if (possible < to && possible + 1 < to && separated && line.length >= 4 && line.length <= 74
                            && !/^[—–"'“(\d]|[.!?…:;,]$/u.test(line) && !readManuscriptHeading(rows[possible]) && hasText(possible + 1, to)) {
                            title = line;
                            from = possible + 1;
                        }
                    }
                    let content = contentFrom(from, to);
                    if (preamble) {
                        if (number === 0) content = `${preamble}\n\n${content}`;
                        else addChapter('Lời mở đầu', preamble, 0);
                        preamble = '';
                    }
                    const confidence = candidate.kind === 'chapter' && hasText(from, to) ? 'explicit'
                        : candidate.kind === 'style' ? 'heading' : 'review';
                    addChapter(title || chapterLabel({ number, chapterKind: kind, sourceLabel: candidate.sourceLabel }),
                        content, number, part, kind, candidate.sourceLabel || '', confidence);
                });
            }
            if (!chapters.length) addChapter(metadata.title || 'Chương 1', normalized.trim(), 1);
            if (hints.txParagraphs) txAttachFormats(chapters, hints.txParagraphs);
            return {
                title: metadata.title, author: metadata.author,
                synopsis: metadata.synopsis || suggestBookSynopsis(chapters),
                chapters,
                detection: mode !== 'single' && starts.length > 0 ? 'headings' : 'single'
            };
        }

        async function readManuscriptFile(file) {
            if (!/\.docx$/iu.test(file.name)) return { text: await extractTextFromUploadedFile(file), hints: new Map() };
            const word = await loadWordParser();
            const arrayBuffer = await file.arrayBuffer();
            const chunks = [];
            const fallbackFormats=[];
            const hints = new Map();
            let line = 0;
            const inlineText = node => {
                if (node.type === 'text') return node.value;
                if (node.type === 'tab') return '\t';
                if (node.type === 'break') return '\n';
                return (node.children || []).map(inlineText).join('');
            };
            const collect = node => {
                if (node.type !== 'paragraph') {
                    (node.children || []).forEach(collect);
                    return;
                }
                const text = inlineText(node).replace(/\r\n?/gu, '\n');
                const style = foldText(node.styleName || node.styleId || '').replace(/[\s_-]+/gu, '');
                const level = style.match(/^(?:heading|tieude)([1-6])$/u)?.[1];
                const runs = [];
                const collectRuns = child => { if (child.type === 'run') runs.push(child); else (child.children || []).forEach(collectRuns); };
                collectRuns(node);
                const visibleRuns = runs.filter(run => inlineText(run).trim());
                const emphasis = visibleRuns.length > 0 && visibleRuns.every(run => run.isBold);
                if (level || emphasis) hints.set(line, { level: Number(level) || 0, emphasis });
                if (['title', 'booktitle', 'tentruyen', 'tieudetacpham'].includes(style)) hints.set(line, { bookTitle: true });
                let offset=0;const formats=[];for(const run of runs){const part=inlineText(run),at=text.indexOf(part,offset);if(at<0||!part)continue;offset=at+part.length;if(run.isBold||run.isItalic||run.isUnderline||run.isStrikethrough)formats.push({start:at,end:offset,b:run.isBold,i:run.isItalic,u:run.isUnderline,s:run.isStrikethrough});}fallbackFormats.push({text,formats});
                chunks.push(text);
                line += (text.match(/\n/gu)?.length || 0) + 2;
            };
            await word.convertToHtml({ arrayBuffer }, {
                includeEmbeddedStyleMap: false,
                transformDocument(document) {
                    collect(document);
                    // Reuse the parsed Word tree. The HTML output is not needed for a plain-text manuscript.
                    return { ...document, children: [] };
                }
            });
            try { hints.txParagraphs = await txDocxFormats(arrayBuffer); } catch(error) { console.warn('Word formatting:',error); hints.txFormatWarning = true; hints.txParagraphs=fallbackFormats; }
            return { text: chunks.join('\n\n'), hints };
        }


        let manuscriptHints = new Map();
        let manuscriptDraftIndex = 0;
        let manuscriptChapterEdits = false;
        let manuscriptMetadataEdits = false;
        let manuscriptPasteTimer = 0;
        let manuscriptCountTimer = 0;
        let manuscriptInputKind = '';
        let manuscriptReviewMode = 'auto';

        function initManuscriptStudio() {
            const paste = byId('word-paste-input');
            paste.addEventListener('paste', () => {
                clearTimeout(manuscriptPasteTimer);
                manuscriptPasteTimer = setTimeout(analyzePastedManuscript, 140);
            });
            paste.addEventListener('keydown', event => {
                if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                    event.preventDefault();
                    analyzePastedManuscript();
                }
            });

            const dropzone = byId('word-dropzone');
            dropzone.addEventListener('dragover', event => {
                event.preventDefault();
                dropzone.classList.add('drag-active');
            });
            dropzone.addEventListener('dragleave', event => {
                if (!dropzone.contains(event.relatedTarget)) dropzone.classList.remove('drag-active');
            });
            dropzone.addEventListener('drop', event => {
                event.preventDefault();
                dropzone.classList.remove('drag-active');
                const file = event.dataTransfer?.files?.[0];
                if (file) processWordFileForStudio(file);
                else if (event.dataTransfer) {
                    paste.value = event.dataTransfer.getData('text/plain');
                    analyzePastedManuscript();
                }
            });

            const list = byId('word-chapters-preview-list');
            let draggedDraft = null;
            list.addEventListener('click', event => {
                const button = event.target.closest('[data-manuscript-chapter]');
                if (button) selectManuscriptDraft(Number(button.dataset.manuscriptChapter));
                const rename = event.target.closest('[data-volume-rename]');
                if (rename && isAdminUser()) {
                    const group = rename.closest('[data-volume-start]');
                    const part = parsedWordChapters[Number(group.dataset.volumeStart)].part;
                    const next = group.querySelector('input[data-volume-name]').value.trim();
                    for (const draft of parsedWordChapters) {
                        if (draft.part === part) draft.part = next;
                    }
                    refreshManuscriptReview(manuscriptDraftIndex);
                    byId('word-edit-part').focus({ preventScroll: true });
                }
            });
            list.addEventListener('change', event => {
                const control = event.target;
                if (!isAdminUser()) return;
                if (control.matches('[data-volume-check]')) {
                    const index = Number(control.closest('[data-volume-start]').dataset.volumeStart);
                    const part = parsedWordChapters[index].part;
                    for (const draft of parsedWordChapters) {
                        if (draft.part === part) draft.selected = control.checked;
                    }
                    renderParsedWordChapters();
                } else if (control.matches('[data-manuscript-choice]')) {
                    parsedWordChapters[Number(control.dataset.manuscriptChoice)].selected = control.checked;
                    updateManuscriptReview();
                }
                manuscriptChapterEdits = true;
            });
            list.addEventListener('dragstart', event => {
                const row = event.target.closest('[data-manuscript-row]');
                if (!row || !isAdminUser()) return;
                draggedDraft = parsedWordChapters[Number(row.dataset.manuscriptRow)];
                event.dataTransfer.setData('text/plain', draggedDraft.title || 'Chương');
                event.dataTransfer.effectAllowed = 'move';
            });
            list.addEventListener('dragover', event => {
                if (!draggedDraft || !event.target.closest('[data-volume-start]')) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
            });
            list.addEventListener('drop', event => {
                const group = event.target.closest('[data-volume-start]');
                if (!group || !draggedDraft || !isAdminUser() || libraryWritePending) return;
                event.preventDefault();
                const row = event.target.closest('[data-manuscript-row]');
                const target = Number(row ? row.dataset.manuscriptRow : group.dataset.volumeStart);
                const source = parsedWordChapters.indexOf(draggedDraft);
                draggedDraft = null;
                if (target !== source && source >= 0) reorderManuscriptChapter(source, target);
            });
            list.addEventListener('dragend', () => { draggedDraft = null; });
            byId('word-edit-part').addEventListener('change', () => renderParsedWordChapters());

            for (const [id, field] of Object.entries({
                'word-edit-number': 'number', 'word-edit-title': 'title', 'word-edit-part': 'part',
                'word-edit-body': 'content', 'word-edit-note': 'note'
            })) {
                byId(id).addEventListener('input', event => editManuscriptDraft(field, event.target.value));
            }
            ['word-new-title', 'word-new-author', 'word-new-genre', 'word-new-synopsis'].forEach(id => {
                byId(id).addEventListener('input', () => { manuscriptMetadataEdits = true; });
            });
            byId('word-new-synopsis').addEventListener('input', () => {
                byId('word-synopsis-origin').textContent = 'Đã chỉnh sửa';
            });
        }

        function manuscriptStatus(message = '', error = false) {
            const status = byId('word-analysis-status');
            status.textContent = message;
            status.toggleAttribute('data-error', error);
        }

        function setManuscriptBusy(busy) {
            byId('word-source-compose').setAttribute('aria-busy', String(busy));
            byId('word-analyze-btn').disabled = busy;
            byId('word-analyze-btn').textContent = busy ? 'Đang phân tích…' : 'Phân tích bản thảo';
        }

        function applyManuscriptAnalysis(result, preserveMetadata = false) {
            const fromCompose = !byId('word-source-compose').hidden;
            parsedWordChapters = result.chapters.map(chapter => ({ ...chapter, words: countWords(chapter.content) }));
            manuscriptDraftIndex = 0;
            manuscriptChapterEdits = false;
            manuscriptReviewMode = byId('word-split-mode').value;
            if (!preserveMetadata) {
                const meaningfulTitle = result.chapters.find(chapter => chapter.number !== 0 && !/^chương\s+\d+$/iu.test(chapter.title));
                byId('word-new-title').value = result.title || meaningfulTitle?.title || '';
                byId('word-new-author').value = result.author || 'Nguyễn Đình Vũ';
                byId('word-new-synopsis').value = result.synopsis;
                byId('word-synopsis-origin').textContent = result.synopsis ? 'Từ bản thảo' : '';
                manuscriptMetadataEdits = false;
            }
            byId('word-file-name-label').textContent = loadedWordFileName || 'Văn bản đã dán';
            byId('word-source-compose').hidden = true;
            byId('word-parsed-container').classList.remove('hidden');
            toggleWordTargetMode();
            renderParsedWordChapters();
            selectManuscriptDraft(0);
            if (fromCompose) {
                const label = byId('word-file-name-label');
                label.tabIndex = -1;
                label.focus({ preventScroll: true });
            }
        }

        async function analyzePastedManuscript() {
            clearTimeout(manuscriptPasteTimer);
            if (!isAdminUser() || byId('word-source-compose').hidden) return;
            const text = byId('word-paste-input').value;
            if (!text.trim()) {
                manuscriptStatus('Dán văn bản hoặc chọn tệp bản thảo.', true);
                return;
            }
            const revision = ++wordReadGeneration;
            setManuscriptBusy(true);
            manuscriptStatus();
            await new Promise(requestAnimationFrame);
            if (revision !== wordReadGeneration || !isAdminUser()) return;
            try {
                loadedWordFileName = '';
                loadedWordRawText = text;
                manuscriptHints = new Map();
                manuscriptInputKind = 'paste';
                applyManuscriptAnalysis(analyzeManuscript(text));
            } catch (error) {
                manuscriptStatus(error.message || 'Chưa phân tích được văn bản.', true);
            } finally {
                if (revision === wordReadGeneration) setManuscriptBusy(false);
            }
        }

        async function processWordFileForStudio(file) {
            if (!isAdminUser() || byId('word-source-compose').hidden) return;
            clearTimeout(manuscriptPasteTimer);
            const revision = ++wordReadGeneration;
            setManuscriptBusy(true);
            manuscriptStatus(file.name);
            try {
                const source = await readManuscriptFile(file);
                if (revision !== wordReadGeneration || !isAdminUser()) return;
                if (!source.text.trim()) throw new Error('Tệp này chưa có văn bản có thể đọc.');
                loadedWordFileName = file.name;
                loadedWordRawText = source.text;
                manuscriptHints = source.hints;
                if(source.hints.txFormatWarning)showToast('Trình duyệt chỉ đọc được định dạng Word cơ bản; màu có thể không đầy đủ.','warning');
                manuscriptInputKind = 'file';
                applyManuscriptAnalysis(analyzeManuscript(source.text, file.name, source.hints));
            } catch (error) {
                if (revision === wordReadGeneration) manuscriptStatus(error.message || 'Chưa đọc được bản thảo.', true);
            } finally {
                if (revision === wordReadGeneration) setManuscriptBusy(false);
            }
        }

        function handleWordFileInput(event) {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) processWordFileForStudio(file);
        }

        async function changeManuscriptSplitMode(event) {
            const select = event.target;
            const newMode = select.value;
            if (!isAdminUser() || !loadedWordRawText || manuscriptReviewMode === newMode) return;
            if (manuscriptChapterEdits && !await showConfirm('Tách lại bản thảo?', 'Thao tác này sẽ tạo lại danh sách chương từ nguồn ban đầu.')) {
                select.value = manuscriptReviewMode;
                return;
            }
            applyManuscriptAnalysis(analyzeManuscript(loadedWordRawText, loadedWordFileName, manuscriptHints, newMode), true);
        }

        async function requestAnotherManuscript() {
            if (!isAdminUser()) return;
            if ((manuscriptChapterEdits || manuscriptMetadataEdits)
                && !await showConfirm('Thay bản thảo?', 'Các chỉnh sửa đang duyệt sẽ được xóa.')) return;
            const previousPaste = manuscriptInputKind === 'paste' ? loadedWordRawText : '';
            resetWordImportState();
            byId('word-paste-input').value = previousPaste;
            byId('word-paste-input').focus({ preventScroll: true });
            byId('word-paste-input').select();
        }

        function resetWordImportState() {
            ++wordReadGeneration;
            clearTimeout(manuscriptPasteTimer);
            clearTimeout(manuscriptCountTimer);
            loadedWordFileName = '';
            loadedWordRawText = '';
            parsedWordChapters = [];
            pendingWordNewCoverDataUrl = '';
            manuscriptHints = new Map();
            manuscriptDraftIndex = 0;
            manuscriptChapterEdits = false;
            manuscriptMetadataEdits = false;
            manuscriptInputKind = '';
            manuscriptReviewMode = 'auto';
            for (const id of ['word-paste-input', 'word-file-input', 'word-new-cover-file', 'word-new-title', 'word-new-synopsis']) {
                byId(id).value = '';
            }
            byId('word-split-mode').value = 'auto';
            byId('word-new-genre').value = 'Tiểu Thuyết';
            byId('word-new-cover-label').textContent = 'Chọn ảnh bìa';
            byId('word-chapters-preview-list').replaceChildren();
            byId('word-parsed-container').classList.add('hidden');
            byId('word-source-compose').hidden = false;
            setManuscriptBusy(false);
            manuscriptStatus();
        }

        function toggleWordTargetMode() {
            const newStory = document.querySelector('input[name="word-target-mode"]:checked').value === 'new';
            byId('word-target-new').classList.toggle('hidden', !newStory);
            byId('word-target-existing').classList.toggle('hidden', newStory);
            if (parsedWordChapters.length) updateManuscriptReview();
        }

        const manuscriptConfidence = {
            explicit: 'Đề mục rõ',
            heading: 'Từ kiểu Heading · cần soát',
            review: 'Ranh giới cần soát'
        };

        function refreshManuscriptReview(index) {
            manuscriptChapterEdits = true;
            manuscriptDraftIndex = index;
            renderParsedWordChapters();
            selectManuscriptDraft(index);
        }

        async function txkPolishManuscriptAll() {
            if (!isAdminUser() || libraryWritePending) return;
            const dash = /^[-–](?=[ \t]+\S)/gmu;
            const drafts = parsedWordChapters.filter(draft => draft.selected && /^[-–](?=[ \t]+\S)/mu.test(draft.content));
            if (!drafts.length) return showToast('Không thấy dấu thoại đầu dòng cần đổi.');
            if (!await showConfirm('Chuẩn hóa dấu thoại?',
                `Đổi dấu gạch đầu dòng thành gạch thoại — trong ${drafts.length} chương đã chọn. Số ký tự, xuống dòng và định dạng Word được giữ nguyên.`)) return;
            for (const draft of drafts) {
                draft.content = draft.content.replace(dash, '—');
            }
            refreshManuscriptReview(manuscriptDraftIndex);
        }

        function txkAutoSplitVolumes() {
            if (!isAdminUser() || libraryWritePending || !parsedWordChapters.length) return;
            const field = byId('word-volume-size');
            if (!field.reportValidity()) return;
            const perVolume = field.valueAsNumber;
            parsedWordChapters.forEach((draft, index) => {
                draft.part = `Quyển ${Math.floor(index / perVolume) + 1}`;
            });
            refreshManuscriptReview(manuscriptDraftIndex);
        }

        function splitManuscriptVolume() {
            if (!isAdminUser() || libraryWritePending) return;
            const source = parsedWordChapters[manuscriptDraftIndex];
            if (!source) return;
            const names = new Set(parsedWordChapters.map(draft => draft.part));
            let number = 1;
            while (names.has(`Quyển ${number}`)) number++;
            const oldPart = source.part;
            for (let index = manuscriptDraftIndex; parsedWordChapters[index]?.part === oldPart; index++) {
                parsedWordChapters[index].part = `Quyển ${number}`;
            }
            refreshManuscriptReview(manuscriptDraftIndex);
            byId('word-edit-part').focus({ preventScroll: true });
        }

        function renderParsedWordChapters() {
            const list = byId('word-chapters-preview-list');
            const scroll = list.scrollTop;
            const size = list.querySelector('#word-volume-size')?.value || '10';
            const groups = [];
            const volumes = [...new Set(parsedWordChapters.map(draft => draft.part).filter(Boolean))];
            parsedWordChapters.forEach((draft, index) => {
                const key = draft.part.trim();
                if (groups.at(-1)?.key !== key) groups.push({ key, items: [] });
                groups.at(-1).items.push({ draft, index });
            });
            const toolbar = `<div class="txk-smart-import-bar">
                <strong>${volumes.length ? volumes.length + ' Quyển' : 'Chưa phân Quyển'}</strong>
                <label for="word-volume-size">Chương mỗi Quyển
                    <input type="number" id="word-volume-size" min="2" max="200" step="1" required value="${escapeHTML(size)}">
                </label>
                <div class="manage-actions">
                    <button type="button" class="studio-quiet" onclick="txkAutoSplitVolumes()">Chia Quyển</button>
                    <button type="button" class="studio-quiet" onclick="txkPolishManuscriptAll()">Chuẩn hóa dấu thoại</button>
                </div>
            </div>`;
            list.innerHTML = toolbar + groups.map(group => {
                const index = group.items[0].index;
                return `<section class="txk-vol-group" data-volume-start="${index}">
                    <div class="txk-vol-group-head">
                        <label><input type="checkbox" data-volume-check ${group.items.every(item => item.draft.selected) ? 'checked' : ''}>
                            <strong>${escapeHTML(group.key || 'Ngoài Quyển')}</strong> · ${group.items.length} chương
                        </label>
                        <div class="txk-vol-name-editor">
                            <input data-volume-name aria-label="Tên Quyển" value="${escapeHTML(group.key)}" placeholder="Tên Quyển mới">
                            <button type="button" class="studio-quiet" data-volume-rename>Lưu tên</button>
                        </div>
                    </div>
                    ${group.items.map(({ draft, index }) => `
                        <div class="manuscript-chapter-row" data-manuscript-row="${index}" draggable="true">
                            <input type="checkbox" data-manuscript-choice="${index}" aria-label="Chọn chương ${index + 1}" ${draft.selected ? 'checked' : ''}>
                            <button type="button" data-manuscript-chapter="${index}" aria-current="${index === manuscriptDraftIndex}">
                                <span>${escapeHTML(chapterShortLabel(draft))}</span><strong>${escapeHTML(draft.title || 'Chưa đặt tên')}</strong>
                                <small data-confidence="${draft.confidence || 'review'}">${manuscriptConfidence[draft.confidence] || manuscriptConfidence.review}</small>
                            </button>
                        </div>`).join('')}
                </section>`;
            }).join('');
            byId('word-volume-names').replaceChildren(...volumes.map(name => new Option(name)));
            list.scrollTop = scroll;
            updateManuscriptReview();
        }

        function selectManuscriptDraft(index) {
            const draft = parsedWordChapters[index];
            byId('word-chapter-editor').hidden = !draft;
            if (!draft) return;
            const list = byId('word-chapters-preview-list');
            list.querySelector('[aria-current="true"]')?.setAttribute('aria-current', 'false');
            list.querySelector(`[data-manuscript-chapter="${index}"]`)?.setAttribute('aria-current', 'true');
            manuscriptDraftIndex = index;
            byId('word-confidence').textContent = manuscriptConfidence[draft.confidence] || manuscriptConfidence.review;
            byId('word-edit-number').value = draft.number;
            byId('word-edit-title').value = draft.title;
            byId('word-edit-part').value = draft.part;
            byId('word-edit-body').value = draft.content;
            if(byId('tx-word-preview'))byId('tx-word-preview').hidden=true;
            byId('word-edit-note').value = draft.note;
            byId('word-order-up').disabled = index === 0;
            byId('word-order-down').disabled = index === parsedWordChapters.length - 1;
        }

        function moveManuscriptChapter(direction) {
            if (!isAdminUser() || libraryWritePending) return;
            const from = manuscriptDraftIndex;
            const to = from + direction;
            if (!parsedWordChapters[to]) return;
            reorderManuscriptChapter(from, to);
            const focused = direction < 0 ? byId('word-order-up') : byId('word-order-down');
            if (focused.disabled) byId('word-edit-title').focus({ preventScroll: true });
        }

        function reorderManuscriptChapter(from, to) {
            const targetPart = parsedWordChapters[to].part;
            const [draft] = parsedWordChapters.splice(from, 1);
            draft.part = targetPart;
            parsedWordChapters.splice(to, 0, draft);
            refreshManuscriptReview(to);
        }

        function renumberManuscript() {
            if (!isAdminUser() || libraryWritePending) return;
            const selected = parsedWordChapters.filter(chapter => chapter.selected);
            if (!selected.length) return;
            const editingExisting = document.querySelector('input[name="word-target-mode"]:checked').value === 'existing';
            const story = editingExisting ? storyById(byId('word-target-story-select').value) : null;
            const lastNumber = story?.chapters.reduce((highest, chapter) => Math.max(highest, chapter.number), 0);
            const firstNumber = story ? lastNumber + 1 : Number(selected[0].number) === 0 ? 0 : 1;
            let next = firstNumber;
            selected.forEach(chapter => {
                if (['special', 'extra'].includes(chapter.chapterKind)) return;
                chapter.number = chapter.sourceNumber = next++;
            });
            manuscriptChapterEdits = true;
            renderParsedWordChapters();
            selectManuscriptDraft(manuscriptDraftIndex);
            showToast('Đã đánh lại số cho các chương được chọn.');
        }

        function refreshManuscriptSynopsis() {
            if (!isAdminUser() || libraryWritePending) return;
            const synopsis = suggestBookSynopsis(parsedWordChapters.filter(chapter => chapter.selected));
            if (!synopsis) return;
            byId('word-new-synopsis').value = synopsis;
            byId('word-synopsis-origin').textContent = 'Từ nội dung đã chọn';
            manuscriptMetadataEdits = true;
        }

        function editManuscriptDraft(field, value) {
            const draft = parsedWordChapters[manuscriptDraftIndex];
            if (!draft || !isAdminUser()) return;
            if(field === "content") draft.formats = txRebaseFormats(draft.content, value, draft.formats);
            draft[field] = value;
            manuscriptChapterEdits = true;
            const button = byId('word-chapters-preview-list').querySelector(`[data-manuscript-chapter="${manuscriptDraftIndex}"]`);
            if (field === 'title') button.querySelector('strong').textContent = value || 'Chưa đặt tên';
            if (field === 'number') {
                draft.sourceNumber = value === '' ? undefined : Number(value);
                button.querySelector('span').textContent = chapterShortLabel(draft);
            }
            if (field === 'content') {
                clearTimeout(manuscriptCountTimer);
                manuscriptCountTimer = setTimeout(() => {
                    const edited = parsedWordChapters.find(item => item === draft);
                    if (edited) edited.words = countWords(edited.content);
                    updateManuscriptReview();
                }, 130);
            }
        }

        function toggleAllParsedChapters(checked) {
            if (!isAdminUser()) return;
            manuscriptChapterEdits = true;
            parsedWordChapters.forEach(draft => { draft.selected = checked; });
            renderParsedWordChapters();
        }

        function updateManuscriptReview() {
            const selected = parsedWordChapters.filter(draft => draft.selected);
            const total = parsedWordChapters.length;
            const words = selected.reduce((sum, draft) => sum + draft.words, 0);
            const checkbox = byId('word-select-all');
            checkbox.checked = Boolean(total) && selected.length === total;
            checkbox.indeterminate = selected.length > 0 && selected.length < total;
            const label = selected.length === total ? wholeNumber.format(total) : `${selected.length}/${total}`;
            const destination = document.querySelector('input[name="word-target-mode"]:checked').value;
            byId('word-file-stats-label').textContent = `${label} chương · ${wholeNumber.format(words)} từ`;
            const unresolved = selected.filter(draft => draft.confidence !== 'explicit').length;
            byId('word-review-note').textContent = unresolved
                ? `${unresolved} ranh giới dựa trên kiểu đề mục hoặc suy đoán. Kiểm tra trước khi xuất bản.` : '';
            const button = byId('word-publish-btn');
            button.disabled = libraryWritePending || !selected.length;
            button.textContent = destination === 'new' ? 'Xuất bản tác phẩm' : `Đăng ${selected.length} chương`;
        }

        async function handleWordNewCoverSelect(event) {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file || !isAdminUser()) return;
            const revision = wordReadGeneration;
            try {
                const data = await compressImageFile(file);
                if (revision !== wordReadGeneration || !isAdminUser()) return;
                pendingWordNewCoverDataUrl = data;
                manuscriptMetadataEdits = true;
                byId('word-new-cover-label').textContent = file.name;
            } catch (error) { showToast(error.message, 'warning'); }
        }

        async function publishParsedWordChapters() {
            if (!isAdminUser() || libraryWritePending) return;
            const selected = parsedWordChapters.filter(chapter => chapter.selected);
            if (!selected.length) return;
            const invalid = selected.find(chapter => !chapter.content.trim());
            if (invalid) {
                selectManuscriptDraft(parsedWordChapters.indexOf(invalid));
                byId('word-edit-body').focus();
                showToast('Điền nội dung chương hoặc bỏ chọn chương này.', 'warning');
                return;
            }
            const newStory = document.querySelector('input[name="word-target-mode"]:checked').value === 'new';
            const target = byId('word-target-story-select').value;
            const title = byId('word-new-title').value.trim();
            if (newStory && !title) {
                byId('word-new-title').focus();
                showToast('Đặt tên tác phẩm trước khi xuất bản.', 'warning');
                return;
            }
            if (!newStory && !storyById(target)) {
                showToast('Chọn tác phẩm nhận chương.', 'warning');
                return;
            }
            const date = byId('word-publish-date').value || getTodayISO();
            const newWork = {
                id: newId('story'), title, author: byId('word-new-author').value.trim() || 'Nguyễn Đình Vũ',
                genre: byId('word-new-genre').value, synopsis: byId('word-new-synopsis').value.trim(),
                status: 'Đang cập nhật', isPrimary: false, coverClass: 'cover-sea-4',
                coverImage: pendingWordNewCoverDataUrl || '', chapters: []
            };
            const drafts = selected.map(draft => ({
                id: newId('ch-w'), number: draft.number === '' ? NaN : Number(draft.number),
                part: draft.part.trim(), title: draft.title.trim(),
                sourceNumber: draft.number === '' ? undefined : Number(draft.number), chapterKind: draft.chapterKind || 'normal', sourceLabel: draft.sourceLabel || '',
                note: draft.note.trim(), content: draft.content, formats: txValidFormats(draft.formats, draft.content), date
            }));
            const currentStory = newStory ? null : storyById(target);
            const titleKey = chapter => foldText(chapter.title).replace(/\s+/gu, ' ').trim();
            const incomingTitles = new Set(drafts.map(titleKey));
            const existingChapters = currentStory?.chapters || [];
            const firstOld = existingChapters.find(chapter => Number(chapter.sourceNumber ?? chapter.number) !== 0);
            const firstNew = drafts.find(chapter => chapter.sourceNumber !== 0);
            const overlap = existingChapters.filter(chapter => incomingTitles.has(titleKey(chapter))).length;
            const replaceExisting = !newStory && selected.length === parsedWordChapters.length && drafts.length >= 3
                && firstOld && firstNew && titleKey(firstOld) === titleKey(firstNew)
                && overlap >= Math.max(3, Math.ceil(existingChapters.length * .6));
            const replacementSnapshot = replaceExisting ? JSON.stringify(existingChapters) : '';
            if (replaceExisting && !await showConfirm('Phân chia lại bản thảo đã đăng?',
                `Bản thảo trùng với tác phẩm “${currentStory.title}”. Thay ${existingChapters.length} mục đọc cũ bằng ${drafts.length} mục đã phân tích lại? Giữ thông tin tác phẩm và mã chương có tiêu đề trùng; các chương không còn trong bản thảo sẽ bị thay thế. Nên sao lưu thư viện trước. Chọn Hủy để không thay đổi dữ liệu.`)) return;
            if (!replaceExisting) {
                const destination = newStory ? title : currentStory.title;
                if (!await showConfirm('Xuất bản bản thảo?', `${drafts.length} chương sẽ được đưa lên “${destination}” · ${formatDateVN(date)}.`)) return;
            }
            byId('word-publish-btn').disabled = true;
            const saved = await changeLibrary(library => {
                const story = newStory ? newWork : storyById(target, library);
                if (!story) throw new Error('Tác phẩm đã thay đổi. Hãy chọn lại nơi xuất bản.');
                const oldByTitle = new Map();
                if (replaceExisting) {
                    if (JSON.stringify(story.chapters) !== replacementSnapshot) throw new Error('Tác phẩm vừa thay đổi. Hãy phân tích lại bản thảo.');
                    for (const chapter of story.chapters) {
                        const key = titleKey(chapter);
                        if (!oldByTitle.has(key)) oldByTitle.set(key, []);
                        oldByTitle.get(key).push(chapter);
                    }
                    story.chapters = [];
                }
                let lastNumber = story.chapters.reduce((max, chapter) => Math.max(max, Number(chapter.number) || 0), (newStory || replaceExisting) ? -1 : 0);
                for (const draft of drafts) {
                    const number = Number.isSafeInteger(draft.number) && draft.number >= 0 && draft.number > lastNumber
                        ? draft.number : lastNumber + 1;
                    lastNumber = number;
                    draft.number = number;
                    if (!Number.isSafeInteger(draft.sourceNumber) || draft.sourceNumber < 0) draft.sourceNumber = number;
                    draft.title ||= chapterLabel(draft);
                    const previous = oldByTitle.get(titleKey(draft))?.shift();
                    story.chapters.push(previous ? { ...previous, ...draft, id: previous.id, date: previous.date || draft.date } : draft);
                }
                story.chapters.sort((first, second) => first.number - second.number);
                if (newStory) library.push(story);
                return library;
            });
            if (!saved) { updateManuscriptReview(); return; }
            resetWordImportState();
            syncStudioStorySelects();
            closeModal('studio-modal');
            showToast(newStory ? `Đã xuất bản “${title}” · ${drafts.length} chương.`
                : replaceExisting ? `Đã phân chia lại ${drafts.length} chương.` : `Đã đăng ${drafts.length} chương.`, 'success');
        }


        let editingStoryId = '';
        let editingStorySnapshot = '';

        function snapshotStoryDetails(story) {
            return JSON.stringify({
                title: story.title || '', author: story.author || '', genre: story.genre || '',
                status: story.status || '', synopsis: story.synopsis || '',
                coverClass: story.coverClass || '', coverImage: story.coverImage || '', isPrimary: Boolean(story.isPrimary),
                soundtrackTitle: story.soundtrackTitle || story.soundtrack?.title || '',
                soundtrackUrl: story.soundtrackUrl || story.soundtrack?.url || ''
            });
        }

        function selectStudioStory(id = '') {
            if (!isAdminUser()) return;
            closeStudioMusicPreviews();
            const current = storyById(id);
            const form = byId('form-add-story');
            form.reset();
            editingStoryId = current?.id || '';
            editingStorySnapshot = current ? snapshotStoryDetails(current) : '';
            byId('studio-story-edit-select').value = editingStoryId;
            byId('studio-story-heading').textContent = current ? 'Thông tin tác phẩm' : 'Tạo tác phẩm';
            byId('studio-story-submit').textContent = current ? 'Lưu thay đổi' : 'Tạo tác phẩm';
            const first = byId('studio-first-chapter');
            first.disabled = Boolean(current);
            first.classList.toggle('hidden', Boolean(current));
            byId('story-first-chap-date').value = getTodayISO();
            clearNewStoryCover();
            if (!current) {
                const firstColor = form.querySelector('.prism-picker');
                selectCoverSea('cover-sea-1', firstColor);
                identifyStudioTrack('story', false);
                return;
            }

            byId('story-title').value = current.title || '';
            byId('story-author').value = current.author || '';
            byId('story-synopsis').value = current.synopsis || '';
            byId('story-featured').checked = Boolean(current.isPrimary);
            byId('story-soundtrack-title').value = current.soundtrackTitle || current.soundtrack?.title || '';
            byId('story-soundtrack-url').value = current.soundtrackUrl || current.soundtrack?.url || '';
            identifyStudioTrack('story', false);
            for (const [field, value] of [['story-genre', current.genre], ['story-status', current.status]]) {
                const select = byId(field);
                select.querySelector('[data-legacy-option]')?.remove();
                if (value && ![...select.options].some(option => option.value === value)) {
                    const option = new Option(value, value);
                    option.dataset.legacyOption = '';
                    select.add(option);
                }
                if (value) select.value = value;
            }
            const colors = ['cover-sea-1', 'cover-sea-2', 'cover-sea-3', 'cover-sea-4'];
            const color = colors.includes(current.coverClass) ? current.coverClass : colors[0];
            selectCoverSea(color, form.querySelectorAll('.prism-picker')[colors.indexOf(color)]);
            if (trustedImage(current.coverImage)) {
                pendingNewStoryCoverDataUrl = current.coverImage;
                const preview = byId('new-story-cover-preview');
                const image = new Image();
                image.src = current.coverImage;
                image.alt = 'Ảnh bìa tác phẩm';
                image.className = 'w-full h-full object-cover';
                preview.replaceChildren(image);
                byId('clear-new-cover-btn').classList.remove('hidden');
            }
        }

        function openStoryEdit(id) {
            if (!isAdminUser() || !storyById(id)) return;
            handleStudioAccess('story', id);
            selectStudioStory(id);
            byId('story-synopsis').focus({ preventScroll: true });
        }

        async function handleAddStory(event) {
            event.preventDefault();
            if (!isAdminUser() || libraryWritePending) return;
            const title = byId('story-title').value.trim();
            const synopsis = byId('story-synopsis').value.trim();
            if (!title || !synopsis) {
                showToast('Hãy điền tên và văn án của tác phẩm.', 'warning');
                return;
            }
            const soundtrackUrl = byId('story-soundtrack-url').value.trim();
            const address = soundtrackURL(soundtrackUrl);
            if (soundtrackUrl && (!address || !describeSoundtrack(address))) {
                byId('story-soundtrack-url').focus();
                showToast('Hãy dùng link tệp âm thanh, video YouTube hoặc Spotify.', 'warning');
                return;
            }
            const fields = {
                title, synopsis, author: byId('story-author').value.trim() || 'Nguyễn Đình Vũ',
                genre: byId('story-genre').value, status: byId('story-status').value,
                coverClass: byId('story-cover-class').value || 'cover-sea-1',
                coverImage: pendingNewStoryCoverDataUrl || '', isPrimary: byId('story-featured').checked,
                soundtrackTitle: byId('story-soundtrack-title').value.trim(), soundtrackUrl,
                soundtrack: soundtrackUrl ? { title: byId('story-soundtrack-title').value.trim(), url: soundtrackUrl } : null
            };
            const editId = editingStoryId;
            const snapshot = editingStorySnapshot;
            let savedStoryId = editId;
            let result;
            if (editId) {
                result = await changeLibrary(library => {
                    const current = storyById(editId, library);
                    if (!current || snapshotStoryDetails(current) !== snapshot) {
                        throw new Error('Thông tin tác phẩm đã thay đổi. Mở lại tác phẩm để chỉnh sửa.');
                    }
                    if (fields.isPrimary) library.forEach(story => { story.isPrimary = false; });
                    Object.assign(current, fields);
                    return library;
                });
            } else {
                const firstTitle = byId('story-first-chap-title').value.trim();
                const content = byId('story-first-chap-content').value;
                if (!firstTitle || !content.trim()) {
                    showToast('Hãy điền chương đầu hoặc dùng tab Bản thảo.', 'warning');
                    return;
                }
                const work = {
                    id: newId('story'), ...fields, chapters: [{
                        id: newId('ch'), number: 1, title: firstTitle, date: byId('story-first-chap-date').value,
                        part: '', note: '', content
                    }]
                };
                savedStoryId = work.id;
                result = await changeLibrary(library => {
                    if (work.isPrimary) library.forEach(story => { story.isPrimary = false; });
                    return [...library, work];
                });
            }
            if (!result) return;
            selectStudioStory(editId);
            handleStudioAccess('manage', savedStoryId);
            showToast(editId ? 'Đã lưu thông tin tác phẩm.' : 'Đã tạo tác phẩm.', 'success');
        }



        const studioTrackLookups = new Map();

        function identifyStudioTrack(prefix, lookup = true) {
            const field = byId(`${prefix}-soundtrack-url`);
            const title = byId(`${prefix}-soundtrack-title`);
            const status = byId(`${prefix}-soundtrack-status`);
            const entered = field.value.trim();
            const old = studioTrackLookups.get(prefix);
            clearTimeout(old?.timer);
            if (lookup && old?.automatic && title.value === old.automatic) title.value = '';
            const state = { automatic: '' };
            studioTrackLookups.set(prefix, state);

            const url = soundtrackURL(entered);
            const source = url && describeSoundtrack(url);
            status.textContent = entered ? 'Dùng link tệp âm thanh, video YouTube hoặc Spotify.' : status.dataset.empty;
            byId(`${prefix}-soundtrack-test`).disabled = !source;
            if (!source) return;
            if (source.provider === 'audio') {
                if (lookup && !title.value.trim() && source.title) title.value = state.automatic = source.title;
                status.textContent = 'Tệp âm thanh · phát lặp. Dùng Nghe thử để kiểm tra.';
                return;
            }
            const providerNote = source.provider === 'youtube' ? 'YouTube · phát lặp nếu video cho phép nhúng.'
                : 'Spotify · phát qua trình nhúng của Spotify.';
            status.textContent = providerNote;
            if (!lookup || !isAdminUser()) return;
            state.timer = setTimeout(async () => {
                try {
                    const data = await siteResponse(await siteRequest('/track', {
                        method: 'POST', headers: { 'Content-Type': 'application/json', ...studioAuth() },
                        body: JSON.stringify({ provider: source.provider, mediaId: source.mediaId })
                    }));
                    if (studioTrackLookups.get(prefix) !== state || field.value.trim() !== entered) return;
                    if (data.title && !title.value.trim()) title.value = state.automatic = data.title;
                } catch {}
            }, 350);
        }

        function initStudioMusic() {
            for (const prefix of ['story', 'chap']) {
                byId(`${prefix}-soundtrack-url`).addEventListener('input', () => {
                    closeStudioMusicPreviews();
                    identifyStudioTrack(prefix);
                });
                identifyStudioTrack(prefix, false);
            }
        }


        async function extractTextFromUploadedFile(file) {
            const nameLower = (file.name || '').toLowerCase();
            if (nameLower.endsWith('.docx')) {
                const word = await loadWordParser();
                const arrayBuffer = await file.arrayBuffer();
                const result = await word.extractRawText({ arrayBuffer });
                return (result.value || '').replace(/\r\n/g, '\n').trim();
            }
            if (nameLower.endsWith('.txt') || nameLower.endsWith('.md')) {
                const text = await file.text();
                return text.replace(/\r\n/g, '\n').trim();
            }
            throw new Error('Vui lòng chọn file Word (.docx) hoặc văn bản (.txt).');
        }

        function txkCanonicalizePart(story, rawPart) {
            const clean = String(rawPart || '').trim().replace(/\s+/g, ' ');
            if (!clean) return '';
            const norm = s => String(s || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
            const existingParts = [...new Set((story?.chapters || []).map(c => String(c.part || '').trim()).filter(Boolean))];
            if (!existingParts.length) return clean;
            const targetNorm = norm(clean);
            // 1. Exact case-insensitive match
            const exact = existingParts.find(p => norm(p) === targetNorm);
            if (exact) return exact;
            // 2. Match by Quyển/Phần number (e.g. "Quyển 1" -> "QUYỂN 1: KHỞI NGUYÊN")
            const volMatch = targetNorm.match(/^(quyển|phần|tập|hồi)\s*(\d+|[ivxlcdm]+)\b/iu);
            if (volMatch) {
                const keyPrefix = `${volMatch[1]} ${volMatch[2]}`;
                const byPrefix = existingParts.find(p => norm(p).startsWith(keyPrefix));
                if (byPrefix) return byPrefix;
            }
            // 3. Match existing casing convention (e.g., if existing parts are UPPERCASE)
            const upperCount = existingParts.filter(p => p === p.toLocaleUpperCase('vi')).length;
            if (upperCount >= Math.ceil(existingParts.length / 2)) return clean.toLocaleUpperCase('vi');
            return clean;
        }
        globalThis.txkCanonicalizePart = txkCanonicalizePart;

        function txkSmartParseWordManuscript(rawText, fileName, story) {
            const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
            let detectedPart = '';
            let detectedNumber = null;
            let detectedTitle = '';
            const consumedIndices = new Set();

            const volRe = /^\s*(?:QUYỂN|PHẦN|TẬP)\s*(\d+|[IVXLCDM]+)\s*(?:[:–—.-]\s*(.+))?$/iu;
            const chapRe = /^\s*(?:CHƯƠNG|HỒI|CH\.?)\s*(\d+)\s*(?:[:–—.-]\s*(.+))?$/iu;

            let scannedNonEmpty = 0;
            for (let i = 0; i < lines.length && scannedNonEmpty < 5; i++) {
                const line = lines[i].trim();
                if (!line) continue;
                scannedNonEmpty++;

                const vm = !detectedPart && line.length <= 110 && line.match(volRe);
                if (vm) {
                    detectedPart = line.replace(/\s+/g, ' ').trim();
                    consumedIndices.add(i);
                    continue;
                }
                const cm = detectedNumber === null && line.length <= 140 && line.match(chapRe);
                if (cm) {
                    detectedNumber = Number(cm[1]);
                    if (cm[2] && cm[2].trim()) detectedTitle = cm[2].trim();
                    consumedIndices.add(i);
                    continue;
                }
                // If chapter number was found on previous line without title, next short line is the title
                if (detectedNumber !== null && !detectedTitle && line.length <= 110 && !/^[-–—―“"]/.test(line)) {
                    detectedTitle = line;
                    consumedIndices.add(i);
                    break;
                }
                break;
            }

            // Fallback to filename if title or number missing
            const baseName = String(fileName || '').replace(/\.(docx|txt|md)$/i, '').trim();
            if (!detectedTitle) {
                const fm = baseName.match(chapRe);
                if (fm) {
                    if (detectedNumber === null) detectedNumber = Number(fm[1]);
                    detectedTitle = (fm[2] || '').trim() || baseName;
                } else {
                    detectedTitle = baseName;
                }
            } else {
                // Ensure any leftover "Chương X:" prefix is stripped from title
                detectedTitle = detectedTitle.replace(/^\s*(?:CHƯƠNG|HỒI|CH\.?)\s*\d+\s*[:–—.-]?\s*/iu, '').trim() || detectedTitle;
            }

            // Match existing story's title casing convention (UPPERCASE if majority of chapters are UPPERCASE)
            const existingTitles = (story?.chapters || []).map(c => String(c.title || '').trim()).filter(Boolean);
            if (existingTitles.length) {
                const upperTitles = existingTitles.filter(t => t === t.toLocaleUpperCase('vi') && /\p{L}/u.test(t)).length;
                if (upperTitles >= Math.ceil(existingTitles.length / 2)) {
                    detectedTitle = detectedTitle.toLocaleUpperCase('vi');
                }
            }

            // Canonicalize part against existing story parts (or inherit latest chapter's part if omitted)
            let canonicalPart = detectedPart ? txkCanonicalizePart(story, detectedPart) : '';
            if (!canonicalPart && story?.chapters?.length) {
                const lastWithPart = [...story.chapters].reverse().find(c => String(c.part || '').trim());
                if (lastWithPart) canonicalPart = lastWithPart.part.trim();
            }

            // Build cleaned body prose (strip consumed header lines & leading blank lines)
            const bodyLines = lines.filter((_, idx) => !consumedIndices.has(idx));
            while (bodyLines.length && !bodyLines[0].trim()) bodyLines.shift();
            const cleanedBody = bodyLines.join('\n').trim();

            return {
                part: canonicalPart,
                number: detectedNumber,
                title: detectedTitle,
                body: cleanedBody || String(rawText || '').trim(),
                strippedHeaders: consumedIndices.size
            };
        }
        globalThis.txkSmartParseWordManuscript = txkSmartParseWordManuscript;

        async function loadSingleWordIntoChapterTextarea(event) {
            const file = event.target.files && event.target.files[0];
            if (!file) return;
            try {
                const source = await readManuscriptFile(file);
                const rawText = source.text;
                const storyId = byId('chap-story-select')?.value;
                const story = storyById(storyId);
                const parsed = txkSmartParseWordManuscript(rawText, file.name, story);

                byId('chap-content').value = parsed.body;
                const draft = { content: parsed.body };
                txAttachFormats([draft], source.hints.txParagraphs || []);
                txEditorFormats = draft.formats || [];
                txEditorText = parsed.body;

                if (parsed.title) byId('chap-title').value = parsed.title;
                if (parsed.number !== null && Number.isFinite(parsed.number)) byId('chap-number').value = parsed.number;
                if (parsed.part) byId('chap-part').value = parsed.part;

                updateWordCount(true);
                if (typeof globalThis.txkOnManuscriptLoaded === 'function') globalThis.txkOnManuscriptLoaded(parsed);
                const summaryBits = [
                    `${countWords(parsed.body).toLocaleString('vi-VN')} chữ`,
                    parsed.number !== null ? `Chương ${parsed.number}` : null,
                    parsed.part ? parsed.part : null
                ].filter(Boolean).join(' · ');
                showToast(`Đã tự tách bản thảo thông minh: ${summaryBits}`, 'success');
            } catch (err) {
                showToast(err.message || 'Không thể đọc file Word.', 'warning');
            }
            event.target.value = '';
        }

        async function handleNewStoryCoverSelect(event) {
            const file = event.target.files && event.target.files[0];
            if (!file) return;
            try {
                const dataUrl = await compressImageFile(file);
                pendingNewStoryCoverDataUrl = dataUrl;
                const preview = document.getElementById('new-story-cover-preview');
                preview.innerHTML = `<img src="${dataUrl}" alt="Xem trước bìa" class="w-full h-full object-cover">`;
                document.getElementById('clear-new-cover-btn').classList.remove('hidden');
                showToast('Đã tải ảnh bìa xem trước!', 'success');
            } catch (err) {
                showToast(err.message || 'Lỗi tải ảnh bìa.', 'warning');
            }
        }

        function clearNewStoryCover() {
            pendingNewStoryCoverDataUrl = '';
            const input = document.getElementById('story-cover-file');
            if (input) input.value = '';
            const cls = document.getElementById('story-cover-class').value || 'cover-sea-1';
            const preview = document.getElementById('new-story-cover-preview');
            if (preview) {
                preview.className = `w-20 h-28 rounded-xl ${cls} border border-white shadow-sm overflow-hidden flex items-center justify-center text-[10px] text-[#162c3d] font-bold text-center p-1`;
                preview.innerHTML = 'Bìa mẫu';
            }
            const clearBtn = document.getElementById('clear-new-cover-btn');
            if (clearBtn) clearBtn.classList.add('hidden');
        }

        function selectCoverSea(cls, btnEl) {
            document.getElementById('story-cover-class').value = cls;
            document.querySelectorAll('.prism-picker').forEach(el => {
                el.classList.remove('ring-2', 'ring-[#162c3d]');
                el.classList.add('opacity-75');
            });
            btnEl.classList.add('ring-2', 'ring-[#162c3d]');
            btnEl.classList.remove('opacity-75');
            if (!pendingNewStoryCoverDataUrl) {
                const preview = document.getElementById('new-story-cover-preview');
                preview.className = `w-20 h-28 rounded-xl ${cls} border border-white shadow-sm overflow-hidden flex items-center justify-center text-[10px] text-[#162c3d] font-bold text-center p-1`;
            }
        }


        function handleAppAction(event) {
            const button = event.target.closest('button[data-action]');
            if (!button || button.disabled) return;
            const { action, story: storyId } = button.dataset;
            const index = Number(button.dataset.index);
            switch (action) {
                case 'detail': openStoryDetail(storyId, 'toc', button); break;
                case 'cast': openStoryDetail(storyId, 'cast'); break;
                case 'read': openReader(storyId, index); break;
                case 'search-read': openReader(storyId, index, { search: searchQuery }); break;
                case 'resume': openReader(storyId, index, { resume: true }); break;
                case 'word': handleStudioAccess('word', storyId); break;
                case 'cover': triggerQuickCoverUpload(storyId); break;
                case 'remove-cover': setStoryCover(storyId, ''); break;
                case 'story-soundtrack': toggleSoundtrackPlayer(button, byId('story-soundtrack-player'), getSoundtrack(storyById(storyId))); break;
                case 'publication': txSelectPublicationRealm(storyId); break;
                case 'edit-story': openStoryEdit(storyId); break;
                case 'delete-story': deleteStory(storyId); break;
                case 'add-chapter': openAddChapter(storyId); break;
                case 'edit': editChapter(storyId, index); break;
                case 'delete-chapter': deleteChapter(storyId, index); break;
                case 'delete-note': deleteReaderNote(index); break;
                case 'remove-entry': removeShelfEntry(index); break;
                case 'highlight-read': {
                    const entry = highlights[index];
                    const chapterIndex = resolveSavedChapter(entry, storyById(storyId));
                    if (entry && chapterIndex >= 0) openReader(storyId, chapterIndex, { highlight: entry });
                    break;
                }
                case 'shelf-quote': {
                    const entry = highlights[index];
                    const story = storyById(entry?.storyId);
                    const chapter = story?.chapters[resolveSavedChapter(entry, story)];
                    if (entry?.text || entry?.quote) openQuoteCard(entry.text || entry.quote, story || { title: entry.storyTitle, author: entry.author }, chapter);
                    break;
                }
                case 'genre':
                    activeGenre = storyId || null;
                    renderGenreFilters();
                    renderStoriesGrid();
                    if (event.detail === 0) byId('genre-filters').querySelector('[aria-pressed="true"]')?.focus();
                    break;
                case 'more-search':
                    searchLimit += 20;
                    renderStoriesGrid();
                    byId('fulltext-search-results').querySelectorAll('.search-result')[searchLimit - 20]?.focus({ preventScroll: false });
                    break;
            }
        }

        function escapeTopWindow() {
            const top = topModalId();
            if (top === 'confirm-modal') resolveConfirmModal(false);
            else if (top === 'reader-modal') {
                if (byId('txk-companion-drawer')?.hidden === false) globalThis.txkCloseCompanion?.();
                else if (byId('reader-toc-drawer').classList.contains('is-open')) toggleReaderTOC(false);
                else if (byId('reader-settings-panel').classList.contains('is-open')) toggleReaderSettings(false);
                else if (currentSelection) clearReaderSelection();
                else closeReader();
            } else if (top) closeModal(top);
            else if (byId('ocean-dock-trigger').getAttribute('aria-expanded') === 'true') toggleOceanDock(false);
            else if (document.body.classList.contains('zen-ocean-mode')) toggleZenOceanView(false);
            else return false;
            return true;
        }

        function trapFocus(event, modal) {
            const drawer = byId('reader-toc-drawer');
            const scope = modal.id === 'reader-modal' && drawer.classList.contains('is-open') ? drawer : modal;
            const controls = [...scope.querySelectorAll('a[href], button, input, textarea, select, [tabindex]')]
                .filter(node => !node.disabled && node.tabIndex >= 0 && !node.closest('[inert]') && node.getClientRects().length
                    && getComputedStyle(node).visibility === 'visible');
            const first = controls[0];
            const last = controls.at(-1);
            if (!first) { event.preventDefault(); modal.focus({ preventScroll: true }); return; }
            const active = document.activeElement;
            if (event.shiftKey && (active === first || !controls.includes(active))) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && active === last) {
                event.preventDefault();
                first.focus();
            }
        }

        function handleKeyboard(event) {
            if (event.defaultPrevented || event.isComposing) return;
            const top = topModalId();
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !event.altKey && (!top || top === 'studio-modal')) {
                event.preventDefault(); openCommandPalette(); return;
            }
            if (event.key === 'Escape' && escapeTopWindow()) { event.preventDefault(); return; }
            if (event.key === 'Tab' && top) { trapFocus(event, byId(top)); return; }
            if (top !== 'reader-modal' || event.altKey || event.ctrlKey || event.metaKey
                || event.target.isContentEditable || event.target.closest?.('input, textarea, select')) return;
            const key = event.key.toLowerCase();
            if (['pageup', 'pagedown', 'arrowup', 'arrowdown', 'home', 'end', ' '].includes(key)) stopAutoScroll();
            if (event.repeat || window.getSelection()?.toString()) return;
            if (key === 'm') { event.preventDefault(); toggleReaderTOC(); }
            else if (key === 'a') { event.preventDefault(); toggleAutoScroll(); }
            else if (key === 'f') { event.preventDefault(); toggleReaderFullscreen(); }
            else if (key === 'arrowleft' || key === 'arrowright') {
                event.preventDefault();
                navigateReaderChapter(key === 'arrowleft' ? -1 : 1);
            }
        }

        function initReaderEvents() {
            const reader = byId('reader-modal');
            const area = byId('reader-scroll-area');
            byId('reader-toc-search').addEventListener('input', event => renderReaderTOC(event.target.value));
            byId('reader-toc-filter').addEventListener('change', () => renderReaderTOC(byId('reader-toc-search').value));
            byId('reader-topbar').addEventListener('focusin', showReaderToolbar);
            reader.addEventListener('pointermove', event => {
                if (event.pointerType !== 'touch' && event.clientY < 69) showReaderToolbar();
            }, { passive: true });
            reader.addEventListener('click', event => {
                const settings = byId('reader-settings-panel');
                if (settings.classList.contains('is-open') && !event.target.closest('#reader-settings-panel, #reader-settings-trigger')) toggleReaderSettings(false);
            });
            area.addEventListener('scroll', onReaderScroll, { passive: true });
            area.addEventListener('wheel', stopAutoScroll, { passive: true });
            const popover = byId('selection-popover');
            popover.addEventListener('pointerdown', event => {
                if (event.target.closest('button')) event.preventDefault();
            });
            byId('selection-more').onclick = () => {
                const actions = byId('selection-actions');
                actions.hidden = !actions.hidden;
                byId('selection-more').setAttribute('aria-expanded', String(!actions.hidden));
            };
            window.visualViewport?.addEventListener('resize', scheduleSelection, { passive:true });
            area.addEventListener('pointerdown', event => {
                stopAutoScroll();
                selectingReaderText = event.pointerType !== 'touch' && Boolean(event.target.closest('#reader-body'));
                if (selectingReaderText) hideSelectionPopover();
                if (event.pointerType === 'touch') touchStart = { x: event.clientX, y: event.clientY, time: performance.now() };
            }, { passive: true });
            area.addEventListener('pointercancel', () => { touchStart = null; selectingReaderText = false; }, { passive: true });
            document.addEventListener('pointerup', () => {
                if (selectingReaderText) { selectingReaderText = false; scheduleSelection(); }
            }, { passive: true });
            area.addEventListener('pointerup', event => {
                if (touchStart && event.pointerType === 'touch' && performance.now() - touchStart.time < 330
                    && Math.hypot(event.clientX - touchStart.x, event.clientY - touchStart.y) < 12
                    && !window.getSelection()?.toString() && !event.target.closest('button, a, input, textarea, select')
                    && event.clientY > innerHeight * .23 && event.clientY < innerHeight * .76) {
                    showReaderToolbar();
                }
                touchStart = null;
                scheduleSelection();
            }, { passive: true });
            document.addEventListener('selectionchange', scheduleSelection);
        }

        function initEvents() {
            document.querySelectorAll('.spatial-modal').forEach(element => {
                element.inert = true;
                element.tabIndex = -1;
                if (element.id !== 'reader-modal') {
                    element.setAttribute('role', 'dialog');
                    element.addEventListener('click', event => {
                        if (event.target !== element || topModalId() !== element.id) return;
                        if (element.id === 'confirm-modal') resolveConfirmModal(false);
                        else closeModal(element.id);
                    });
                }
            });
            document.addEventListener('click', event => {
                handleAppAction(event);
                if (!event.target.closest('#floating-ocean-dock, .spatial-rail, .colophon, [aria-controls="ocean-dock-panel"]')) toggleOceanDock(false);
            });
            document.addEventListener('keydown', handleKeyboard);
            let searchTimeout = 0;
            const updateSearch = event => {
                clearTimeout(searchTimeout);
                if (event.isComposing) return;
                searchQuery = event.target.value;
                searchLimit = 20;
                searchTimeout = setTimeout(renderStoriesGrid, 130);
            };
            byId('search-input').addEventListener('input', updateSearch);
            byId('search-input').addEventListener('compositionend', updateSearch);
            byId('library-sort').addEventListener('change', renderStoriesGrid);
            initReaderEvents();
            initManuscriptStudio();
            initStudioMusic();
            addEventListener('pagehide', event => {
                if (event.persisted) return;
                postCommitChannel?.close();
            });
            document.addEventListener('visibilitychange', () => {
                syncOceanRendering();
                if (!document.hidden) refreshSharedLibrary();
                tickReadingTimer();
                if (document.hidden) {
                    stopAutoScroll();
                    persistResume();
                }
            });
            window.addEventListener('online', refreshSharedLibrary);
            window.addEventListener('focus', refreshSharedLibrary);
            window.addEventListener('pagehide', () => { tickReadingTimer(); persistResume(); });
            window.addEventListener('resize', () => {
                if (backdropMode === 'webgl') syncOceanRendering();
                updateReadingProgress();
                if (currentSelection) scheduleSelection();
            }, { passive: true });
            motionPreference.addEventListener('change', event => {
                if (event.matches) {
                    byId('featured-hero-card').classList.remove('is-catching-light');
                    cancelReadingMotion();
                }
                syncOceanRendering();
            });
            if (postCommitChannel) postCommitChannel.onmessage = event => {
                if (event.data === 'shared-library-changed') refreshSharedLibrary();
            };
        }

        async function startApplication() {
            initEvents();
            initLocalStudio();
            initStudioMedia();
            initReadingArchive();
            await loadInitialState();
            await openEmbeddedLibrary();
            syncPermissionUI();
            renderAll();
            initSharedLibrary().catch(() => {});
            restoreStudioSession();
            initLandingNavigation();
            initEditorialMotion();
            initEditorialControls();
            window.dispatchEvent(new CustomEvent('txk:app-ready'));
        }

        // TXK V5 — data extensions are additive; the manuscript text and chapter IDs remain authoritative.
        let txEditorFormats=[], txEditorText='', txUploadedAudio='', txCueDraft=[], txCueAudio=null, txCueTimer=0, txCueChapter='', txPlayed=new Set(), txCueLast=-1, txAutoMusic=false;
        const txAudioData = v => {
            if (typeof v !== 'string' || v.length > 8500000 || !v.startsWith('data:audio/')) return false;
            const comma = v.indexOf(',');
            if (comma < 18 || comma > 96) return false;
            const header = v.slice(5, comma).toLowerCase();
            if (!header.endsWith(';base64')) return false;
            const mime = header.slice(0, -7).split(';')[0].trim();
            if (!/^audio\/(?:mpeg|mp3|x-mpeg|x-mp3|mpeg3|x-mpeg-3|mp4|m4a|x-m4a|wav|x-wav|wave|ogg|oga|opus|flac|x-flac|aac|x-aac|webm)$/.test(mime)) return false;
            const payload = v.slice(comma + 1);
            if (!payload || payload.length % 4 !== 0) return false;
            return /^[A-Za-z0-9+/]+={0,2}$/.test(payload);
        };
        const txAudioBlobCache = new Map();
        function txAudioPlaybackURL(dataUri) {
            if (!txAudioData(dataUri)) return dataUri;
            const cached = txAudioBlobCache.get(dataUri);
            if (cached) { txAudioBlobCache.delete(dataUri); txAudioBlobCache.set(dataUri, cached); return cached; }
            try {
                const comma = dataUri.indexOf(',');
                const mime = dataUri.slice(5, comma).split(';')[0] || 'audio/mpeg';
                const bin = atob(dataUri.slice(comma + 1));
                const bytes = new Uint8Array(bin.length);
                for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                const objectUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
                txAudioBlobCache.set(dataUri, objectUrl);
                if (txAudioBlobCache.size > 8) {
                    const [oldestKey, oldestUrl] = txAudioBlobCache.entries().next().value;
                    URL.revokeObjectURL(oldestUrl);
                    txAudioBlobCache.delete(oldestKey);
                }
                return objectUrl;
            } catch { return dataUri; }
        }
        window.addEventListener('pagehide', event => {
            if (event.persisted) return;
            for (const url of txAudioBlobCache.values()) URL.revokeObjectURL(url);
            txAudioBlobCache.clear();
        });
        function formatAudioMB(bytes) {
            if (bytes > 0 && bytes < 1024 * 100) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
            return new Intl.NumberFormat('vi', { maximumFractionDigits: 2 }).format(bytes / (1024 * 1024)) + ' MB';
        }
        function updateChapterAudioPayload() {
            const box = byId('chapter-audio-payload');
            if (!box) return;
            const cueBytes = txCueDraft.reduce((sum, c) => sum + (c?.upload?.length || 0), 0);
            const chapB64 = txUploadedAudio.length;
            if (!chapB64 && !cueBytes) { box.hidden = true; box.textContent = ''; box.removeAttribute('data-level'); return; }
            const audioB64Total = chapB64 + cueBytes;
            const rawApprox = Math.round(audioB64Total * 0.75);
            const editingId = byId('editing-chapter-id')?.value || '';
            let baseCatalog = 0;
            try {
                const existing = stories.flatMap(s => s.chapters).find(c => c.id === editingId);
                const oldAudio = (existing?.uploadedAudio?.length || 0) + (existing?.musicCues || []).reduce((s, c) => s + (c?.upload?.length || 0), 0);
                baseCatalog = Math.max(0, new TextEncoder().encode(JSON.stringify(stories)).byteLength - oldAudio);
            } catch {}
            const totalEst = baseCatalog + audioB64Total;
            let level = 'ok';
            let hint = '';
            if (totalEst > 12 * 1024 * 1024) {
                level = 'high';
                hint = ' — Rất lớn: nhiều máy chủ/proxy giới hạn PUT /catalog và có thể trả HTTP 413. Nên dùng link HTTPS MP3 trực tiếp.';
            } else if (totalEst > 8 * 1024 * 1024) {
                level = 'warn';
                hint = ' — Gần ngưỡng giới hạn phổ biến của proxy (8–10 MB). Nếu gặp lỗi 413, hãy dùng link HTTPS MP3.';
            }
            box.hidden = false;
            box.dataset.level = level;
            box.textContent = `Âm thanh nhúng: ~${formatAudioMB(rawApprox)} gốc → ${formatAudioMB(audioB64Total)} base64 · Tổng gói PUT /catalog ước tính: ${formatAudioMB(totalEst)}${hint}`;
        }
        function txValidFormats(list,text){return (Array.isArray(list)?list:[]).filter(f=>f&&Number.isInteger(f.start)&&Number.isInteger(f.end)&&f.start>=0&&f.end>f.start&&f.end<=text.length).map(f=>({start:f.start,end:f.end,b:!!f.b,i:!!f.i,u:!!f.u,s:!!f.s,color:/^#[0-9a-f]{6}$/i.test(f.color||'')?f.color:'',bg:/^#[0-9a-f]{6}$/i.test(f.bg||'')?f.bg:'',hide:!!f.hide}));}
        const readerPapers = [['white','#fafbfd','#132334'], ['ivory','#f6efe0','#281c12'],
            ['mist','#eaf3f5','#112736'], ['midnight','#0e192a','#ece6da']];
        const readerColorCache = new Map();

        function readerInkStyles(color, background) {
            const key = `${color || ''}/${background || ''}`;
            if (readerColorCache.has(key)) return readerColorCache.get(key);
            const rgb = hex => hex.slice(1).match(/../g).map(x => parseInt(x, 16));
            const mix = (a, b, t) => a.map((part, index) => Math.round(part + (b[index] - part) * t));
            const luminance = channels => channels.reduce((sum, c, i) => {
                const v = c / 255;
                return sum + [0.2126, 0.7152, 0.0722][i] * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
            }, 0);
            const result = {};
            for (const [paper, surface, ink] of readerPapers) {
                const base = rgb(surface), fallback = rgb(ink);
                const behind = background ? mix(base, rgb(background), .16) : base;
                const original = color ? rgb(color) : fallback;
                const bgLight = luminance(behind);
                const clears = value => {
                    const fgLight = luminance(value);
                    return (Math.max(fgLight,bgLight)+.05)/(Math.min(fgLight,bgLight)+.05) >= 5;
                };
                let candidate = original;
                for (let step = 1; step <= 20 && !clears(candidate); step++) candidate = mix(original, fallback, step / 20);
                result[`--ink-${paper}`] = `rgb(${candidate.join(' ')})`;
            }
            if (background) result['--annotation-paper'] = `color-mix(in srgb,var(--reader-paper-sheet) 84%,${background})`;
            if (readerColorCache.size >= 512) readerColorCache.clear();
            readerColorCache.set(key, result);
            return result;
        }

        function txStyledText(text, formats, adaptiveInk = false) {
            const value = escapeHTML(text);
            if (!formats.length) return value;
            if (formats.some(f => f.hide)) return `<span class="tx-markup-token" aria-hidden="true">${value}</span>`;
            const style = {};
            let color, background;
            for (const format of formats) {
                if (format.b) style['font-weight'] = '700';
                if (format.i) style['font-style'] = 'italic';
                if (format.u || format.s) style['text-decoration'] = [format.u ? 'underline' : '',format.s ? 'line-through' : ''].filter(Boolean).join(' ');
                if (format.color) color = format.color;
                if (format.bg) background = format.bg;
            }
            const adapt = adaptiveInk && (color || background);
            if (adapt) Object.assign(style, readerInkStyles(color, background));
            else {
                if (color) style.color = color;
                if (background) style['background-color'] = background;
            }
            return `<span${adapt ? ' class="reader-ink"' : ''} style="${Object.entries(style).map(([k,v]) => `${k}:${v}`).join(';')}">${value}</span>`;
        }
        function txMarkdownFormats(text){const ranges=[]; const re=/(\*\*\*|\*\*|__|~~|\*|\/\/)(?=\S)([^\n]+?)(?<=\S)\1/g; for(const m of text.matchAll(re)){const a=m.index,k=m[1].length,e=a+m[0].length; if(m[1]==='*'&&(text[a-1]==='*'||text[e]==='*'))continue;if(m[1]==='//'&&(text[a-1]===':'||m[2].includes('://')))continue; ranges.push({start:a,end:a+k,hide:true},{start:a+k,end:e-k,b:['***','**','__'].includes(m[1]),i:['*','***','//'].includes(m[1]),s:m[1]==='~~'},{start:e-k,end:e,hide:true});}return ranges;}
        function txRebaseFormats(oldText,newText,formats){if(oldText===newText)return formats||[];let a=0,b=0;while(a<oldText.length&&a<newText.length&&oldText[a]===newText[a])a++;while(b<oldText.length-a&&b<newText.length-a&&oldText[oldText.length-1-b]===newText[newText.length-1-b])b++;const end=oldText.length-b,delta=newText.length-oldText.length;return txValidFormats((formats||[]).flatMap(f=>{if(f.end<=a)return [f];if(f.start>=end)return [{...f,start:f.start+delta,end:f.end+delta}];if(f.start<=a&&f.end>=end)return [{...f,end:f.end+delta}];return [{...f,end:Math.min(f.end,a)},{...f,start:Math.max(f.start,end)+delta,end:f.end+delta}];}),newText);}
        async function txZipEntry(ab,name){const view=new DataView(ab),bytes=new Uint8Array(ab);let e=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){if(view.getUint32(i,true)===0x06054b50){e=i;break;}}if(e<0)throw Error('ZIP không hợp lệ');let p=view.getUint32(e+16,true),n=view.getUint16(e+10,true);for(let i=0;i<n;i++){if(view.getUint32(p,true)!==0x02014b50)break;const method=view.getUint16(p+10,true),size=view.getUint32(p+20,true),nl=view.getUint16(p+28,true),xl=view.getUint16(p+30,true),cl=view.getUint16(p+32,true),off=view.getUint32(p+42,true);const filename=new TextDecoder().decode(bytes.slice(p+46,p+46+nl));if(filename===name){const st=off+30+view.getUint16(off+26,true)+view.getUint16(off+28,true);const data=bytes.slice(st,st+size);if(method===0)return new TextDecoder().decode(data);if(method!==8)throw Error('Kiểu nén không hỗ trợ');return await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();}p+=46+nl+xl+cl;}return '';}
        async function txDocxFormats(ab){const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';const parse=x=>new DOMParser().parseFromString(x,'application/xml');const xml=parse(await txZipEntry(ab,'word/document.xml'));const sx=parse(await txZipEntry(ab,'word/styles.xml'));const child=(el,n)=>el&&[...el.children].find(x=>x.namespaceURI===ns&&x.localName===n);const val=(el,n='val')=>el?.getAttributeNS(ns,n)||'';const styles=new Map([...sx.getElementsByTagNameNS(ns,'style')].map(x=>[val(x,'styleId'),x]));const colors={yellow:'#fff39b',green:'#a5ebaa',cyan:'#b4edfa',magenta:'#f4b6e8',blue:'#b3c9ff',red:'#ffb4ad',darkYellow:'#b9a650',lightGray:'#dedede',black:'#222222',white:'#ffffff'};const properties=(pr)=>{let out={};for(const k of ['b','i','u','strike']){const el=child(pr,k);if(el)out[k==='strike'?'s':k]=!['0','false','off','none'].includes(val(el));}const color=val(child(pr,'color'));if(/^[a-f0-9]{6}$/i.test(color))out.color='#'+color;const h=val(child(pr,'highlight')),fill=val(child(pr,'shd'),'fill');if(colors[h])out.bg=colors[h];else if(/^[a-f0-9]{6}$/i.test(fill))out.bg='#'+fill;return out;};const inherited=(id,seen=new Set())=>{if(!id||seen.has(id))return {};seen.add(id);const st=styles.get(id);return {...inherited(val(child(st,'basedOn')),seen),...properties(child(st,'rPr'))};};return [...xml.getElementsByTagNameNS(ns,'p')].map(p=>{let text='',formats=[];const base=inherited(val(child(child(p,'pPr'),'pStyle')));for(const r of p.getElementsByTagNameNS(ns,'r')){let t='';for(const e of r.children){if(e.namespaceURI!==ns)continue;if(e.localName==='t')t+=e.textContent;else if(e.localName==='tab')t+='\t';else if(['br','cr'].includes(e.localName))t+='\n';}const pr=child(r,'rPr'),f={...base,...inherited(val(child(pr,'rStyle'))),...properties(pr)};if(t&&Object.values(f).some(Boolean))formats.push({start:text.length,end:text.length+t.length,...f});text+=t;}return {text,formats};});}
        function txAttachFormats(chapters,paragraphs){const lookup=new Map();for(const p of paragraphs){const t=p.text.trim();if(!t)continue;let arr=lookup.get(t);if(!arr)lookup.set(t,arr=[]);arr.push(p);}for(const c of chapters){const formats=[];let pos=0;for(const raw of c.content.split(/\n[ \t]*\n/)){const t=raw.trim(),at=c.content.indexOf(t,pos);if(!t||at<0)continue;pos=at+t.length;const p=lookup.get(t)?.shift();if(!p)continue;const lead=p.text.length-p.text.trimStart().length;for(const f of p.formats){const a=Math.max(0,f.start-lead),b=Math.min(t.length,f.end-lead);if(b>a)formats.push({...f,start:at+a,end:at+b});}}c.formats=txValidFormats(formats,c.content);}}
        function txSyncEditor(){const value=byId('chap-content').value;txEditorFormats=txRebaseFormats(txEditorText,value,txEditorFormats);txEditorText=value;}
        function txLoadChapterEditor(chapter) {
            closeStudioMusicPreviews();
            studioAudioReads.forEach(controller => controller.abort());
            studioAudioReads.clear();
            txEditorText = byId('chap-content').value;
            if (byId('tx-format-preview')) byId('tx-format-preview').hidden = true;
            txEditorFormats = txValidFormats(chapter?.formats,txEditorText);
            txUploadedAudio = txAudioData(chapter?.uploadedAudio) ? chapter.uploadedAudio : '';
            txCueDraft = Array.isArray(chapter?.musicCues) ? structuredClone(chapter.musicCues) : [];
            if (byId('tx-chapter-kind')) byId('tx-chapter-kind').value = chapter?.chapterKind || 'normal';
            updateChapterAudioStatus();
            txRenderCueEditor();
        }
        function txFormat(kind){txSyncEditor();const t=byId('chap-content'),a=t.selectionStart,b=t.selectionEnd;if(a===b){showToast('Bôi đen đoạn văn trước khi định dạng.','warning');return;}if(kind==='clear')txEditorFormats=txEditorFormats.flatMap(f=>f.end<=a||f.start>=b?[f]:[{...f,end:a},{...f,start:b}]).filter(f=>f.end>f.start);else txEditorFormats.push({start:a,end:b,...(kind==='color'?{color:byId('tx-text-color').value}:kind==='bg'?{bg:byId('tx-bg-color').value}:{[kind]:true})});txPreview();t.focus();t.setSelectionRange(a,b);}
        function txPreview(){
            txSyncEditor();
            const box = byId('tx-format-preview');
            if (!box) return;
            box.classList.add('literary-preview-sheet');
            box.innerHTML = renderLiteraryProseHTML(txEditorText, { formats: txEditorFormats, dropCap: true });
            finalizeLiteraryProseDOM(box);
            box.hidden = false;
            if (typeof syncStudioLivePreview === 'function') syncStudioLivePreview();
        }
        function txSaveDraft(){txSyncEditor();const ids=['chap-story-select','editing-chapter-id','chap-title','chap-number','chap-date','chap-part','chap-note','chap-content','chap-soundtrack-url','chap-soundtrack-title','tx-chapter-kind'];idbSet('txk_chapter_draft_v5',{fields:Object.fromEntries(ids.map(id=>[id,byId(id).value])),formats:txEditorFormats,cues:txReadCues(),audio:txUploadedAudio,snapshot:editingChapterSnapshot}).then(ok=>showToast(ok?'Đã lưu nháp trên thiết bị.':'Không lưu được nháp.',ok?'success':'warning'));}
        async function txRestoreDraft(){const d=await idbGet('txk_chapter_draft_v5');if(!d){showToast('Chưa có bản nháp.','warning');return;}if(!await showConfirm('Mở bản nháp?','Nội dung đang soạn sẽ được thay thế.'))return;const story=storyById(d.fields['chap-story-select']);if(!story){showToast('Tác phẩm trong bản nháp không còn tồn tại.','warning');return;}const id=d.fields['editing-chapter-id'];if(id){const ix=chapterIndexById(story,id);if(ix<0||JSON.stringify(story.chapters[ix])!==d.snapshot){showToast('Chương đã thay đổi; không ghi đè bản mới.','warning');return;}editChapter(story.id,ix);}else{cancelEditChapterMode();byId('chap-story-select').value=story.id;}for(const [k,v] of Object.entries(d.fields))if(byId(k))byId(k).value=v;txLoadChapterEditor({formats:d.formats,musicCues:d.cues,uploadedAudio:d.audio,chapterKind:d.fields['tx-chapter-kind']});updateWordCount();identifyStudioTrack('chap',false);}
        const studioAudioReads = new Map();

        function updateChapterAudioStatus(name) {
            const attached = Boolean(txUploadedAudio);
            byId('tx-chap-audio-info').textContent = name || (attached ? 'Tệp âm thanh đã gắn' : 'Chưa gắn tệp âm thanh');
            byId('chapter-audio-listen').hidden = !attached;
            byId('chapter-audio-remove').hidden = !attached;
            updateChapterAudioPayload();
        }

        function txClearChapterAudio() {
            studioAudioReads.get('chap')?.abort();
            studioAudioReads.delete('chap');
            closeStudioMusicPreviews();
            txUploadedAudio = '';
            byId('tx-chap-audio').value = '';
            updateChapterAudioStatus();
            byId('chapter-audio-import').focus({ preventScroll:true });
            byId('tx-chap-audio').dispatchEvent(new Event('change',{ bubbles:true }));
        }

        function txPreviewUpload(button) {
            if (!isAdminUser() || !txAudioData(txUploadedAudio)) return;
            const wasOpen = button.getAttribute('aria-expanded') === 'true';
            closeStudioMusicPreviews();
            if (wasOpen) return;
            const track = {
                url:new URL(txUploadedAudio), source:{ provider:'audio' },
                title:byId('chap-soundtrack-title').value.trim() || 'Tệp âm thanh của chương',
            };
            if (toggleSoundtrackPlayer(button,byId('chapter-audio-preview'),track)) button.textContent = 'Dừng nghe';
        }
        function txReadCues(){
            const list = byId('tx-cue-list');
            if (!list) return txCueDraft;
            return [...list.querySelectorAll('.tx-cue')].map((el, i) => {
                const get = k => el.querySelector('[data-field="' + k + '"]')?.value || '';
                return {
                    id: txCueDraft[i]?.id || newId('cue'),
                    anchor: get('anchor').trim(),
                    title: get('title').trim(),
                    url: get('url').trim(),
                    upload: txCueDraft[i]?.upload || '',
                    mode: get('mode'),
                    volume: Math.max(0, Math.min(1, Number(get('volume')) / 100)),
                    start: Math.max(0, Number(get('start')) || 0),
                    duration: Math.max(0, Number(get('duration')) || 0),
                    fadeIn: Math.max(0, Math.min(15, Number(get('fadeIn') || 0.4))),
                    fadeOut: Math.max(0, Math.min(15, Number(get('fadeOut') || 0.6)))
                };
            });
        }
        function txRenderCueTimeline() {
            const box = byId('tx-cue-timeline');
            if (!box) return;
            const manuscript = byId('chap-content')?.value || '';
            const len = Math.max(1, manuscript.length);
            if (!txCueDraft.length) {
                box.innerHTML = '<p class="tx-cue-timeline-empty">Chưa có mốc nhạc phân đoạn. Bôi đen một câu trong bản thảo và bấm “+ Thêm mốc nhạc” để gắn nhạc trên trục chương.</p>';
                return;
            }
            const pins = txCueDraft.map((c, i) => {
                const idx = c.anchor ? manuscript.indexOf(c.anchor) : -1;
                const pct = idx >= 0 ? Math.max(3, Math.min(97, Math.round((idx / len) * 100))) : Math.min(95, 10 + i * 18);
                const matched = idx >= 0;
                const trimText = c.duration > 0 ? `${Number(c.start)||0}s → ${(Number(c.start)||0) + Number(c.duration)}s` : (c.start ? `từ ${c.start}s` : 'trọn bài');
                return `<button type="button" class="tx-cue-pin${matched ? '' : ' is-unanchored'}" style="--cue-pos:${pct}%" onclick="byId('tx-cue-card-${i}')?.scrollIntoView({block:'nearest',behavior:'smooth'})" title="${escapeHTML((c.title || 'Mốc ' + (i + 1)) + ' · ' + trimText)}">
                    <span class="tx-cue-pin-dot">${i + 1}</span>
                    <span class="tx-cue-pin-label">${escapeHTML(c.title || 'Mốc ' + (i + 1))} <small>(${pct}% · ${escapeHTML(trimText)})</small></span>
                </button>`;
            }).join('');
            box.innerHTML = `<div class="tx-cue-timeline-head"><span>Trục âm thanh bản thảo (0% → 100%)</span><span>${txCueDraft.length} mốc</span></div><div class="tx-cue-track"><span class="tx-cue-rail"></span>${pins}</div>`;
        }
        globalThis.txRenderCueTimeline = txRenderCueTimeline;
        function txRenderCueEditor(){
            const list = byId('tx-cue-list');
            if (!list) return;
            let timeline = byId('tx-cue-timeline');
            if (!timeline && list.parentElement) {
                timeline = document.createElement('div');
                timeline.id = 'tx-cue-timeline';
                timeline.className = 'tx-cue-timeline';
                list.before(timeline);
            }
            list.innerHTML = txCueDraft.map((c, i) => `<div class="tx-cue" id="tx-cue-card-${i}"><div class="tx-row"><strong>Mốc ${i+1} · ${c.mode === 'manual' ? 'Thủ công' : 'Tự động theo đoạn'}</strong><button type="button" class="studio-quiet" onclick="txRemoveCue(${i})">Xóa</button></div><label>Câu neo (nguyên văn trong chương)<textarea rows="2" data-field="anchor" oninput="txCueDraft=txReadCues();txRenderCueTimeline()">${escapeHTML(c.anchor||'')}</textarea></label><div class="tx-cue-grid"><label>Tên nhạc<input data-field="title" value="${escapeHTML(c.title||'')}"></label><label>URL nhạc trực tiếp<input data-field="url" value="${escapeHTML(c.url||'')}" placeholder="HTTPS MP3 hoặc YouTube"></label></div><label>Tệp nhạc đính kèm<input id="tx-cue-file-${i}" type="file" accept="audio/*,.mp3,.m4a,.mp4,.wav,.ogg,.oga,.flac,.opus,.aac,.webm" onchange="txUploadAudio(this,${i})"><small>${c.upload?`Đã đính kèm âm thanh (${formatAudioMB(Math.round(c.upload.length*0.75))})`:'Chưa đính kèm tệp cục bộ'}</small></label>
            <div class="tx-cue-file-actions"><button type="button" class="studio-quiet" onclick="openStudioMedia('audio','tx-cue-file-${i}')">Chọn nhạc từ kho</button>${c.upload?`<button type="button" class="studio-quiet" data-music-preview="cue-${i}" data-preview-label="Nghe tệp" aria-expanded="false" aria-controls="tx-cue-preview-${i}" onclick="txPreviewCueUpload(this,${i})">Nghe tệp</button><button type="button" class="studio-quiet" onclick="txClearCueAudio(${i})">Bỏ tệp</button>`:''}</div><div id="tx-cue-preview-${i}" class="studio-music-preview hidden"></div><div class="tx-cue-grid tx-cue-grid--6"><label>Chế độ<select data-field="mode"><option value="auto" ${c.mode==='auto'?'selected':''}>Tự động</option><option value="manual" ${c.mode!=='auto'?'selected':''}>Bấm để phát</option></select></label><label>Âm lượng %<input data-field="volume" type="number" min="0" max="100" value="${Math.round((c.volume??.65)*100)}"></label><label>Bắt đầu (giây)<input data-field="start" type="number" min="0" step="0.5" value="${Number(c.start)||0}"></label><label>Thời lượng (0=hết)<input data-field="duration" type="number" min="0" step="0.5" value="${Number(c.duration)||0}"></label><label>Fade-in (giây)<input data-field="fadeIn" type="number" min="0" max="15" step="0.1" value="${Number(c.fadeIn ?? 0.4)}"></label><label>Fade-out (giây)<input data-field="fadeOut" type="number" min="0" max="15" step="0.1" value="${Number(c.fadeOut ?? 0.6)}"></label></div></div>`).join('');
            txRenderCueTimeline();
            updateChapterAudioPayload();
        }
        function txClearCueAudio(i){closeStudioMusicPreviews();txCueDraft=txReadCues();if(!txCueDraft[i])return;txCueDraft[i].upload='';txRenderCueEditor();byId('form-add-chapter').dispatchEvent(new Event('change',{bubbles:true}));}
        function txPreviewCueUpload(button,i){const cue=txCueDraft[i];if(!isAdminUser()||!txAudioData(cue?.upload))return;const wasOpen=button.getAttribute('aria-expanded')==='true';closeStudioMusicPreviews();if(wasOpen)return;const track={url:new URL(cue.upload),source:{provider:'audio'},title:cue.title||`Mốc nhạc ${i+1}`};if(toggleSoundtrackPlayer(button,byId(`tx-cue-preview-${i}`),track))button.textContent='Dừng nghe';}
        function txAddCue(){txCueDraft=txReadCues();const t=byId('chap-content');txCueDraft.push({id:newId('cue'),anchor:t.value.slice(t.selectionStart,t.selectionEnd).trim(),mode:'auto',volume:.65,start:0,duration:0});txRenderCueEditor();}
        function txRemoveCue(i){txCueDraft=txReadCues();txCueDraft.splice(i,1);txRenderCueEditor();}
        async function txUploadAudio(input,target) {
            const file = input.files?.[0];
            if (!file || !isAdminUser()) return;
            input.value = '';
            if (!file.size || file.size > STUDIO_AUDIO_LIMIT) {
                showToast(file.size ? 'Tệp vượt 6 MB. Hãy dùng đường dẫn trực tiếp tới âm thanh.' : 'Tệp âm thanh trống.', 'warning');
                return;
            }
            const resolved = typeof resolveAudioFile === 'function' ? await resolveAudioFile(file) : null;
            const mime = resolved?.mime || '';
            if (!mime) { showToast(resolved?.error || 'Định dạng âm thanh chưa hỗ trợ.', 'warning'); return; }
            const cueId = target === 'chap' ? '' : txCueDraft[target]?.id;
            if (target !== 'chap' && !cueId) return;
            const key = cueId || 'chap';
            studioAudioReads.get(key)?.abort();
            const controller = new AbortController();
            studioAudioReads.set(key,controller);
            const { signal } = controller;
            const audio = new Blob([file],{ type:mime });
            try {
                if (key === 'chap') updateChapterAudioStatus('Đang kiểm tra và đọc tệp âm thanh…');
                await readMediaDetails(audio,'audio',signal,{ allowUnknownDuration: true });
                const data = await new Promise((resolve,reject) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(reader.result);
                    reader.onerror = () => reject(reader.error);
                    reader.readAsDataURL(audio);
                });
                if (signal.aborted) return;
                if (!txAudioData(data)) throw new Error('Định dạng âm thanh này chưa được hỗ trợ khi xuất bản.');
                if (key === 'chap') {
                    closeStudioMusicPreviews();
                    txUploadedAudio = data;
                    updateChapterAudioStatus(file.name);
                    byId('chap-soundtrack-title').value ||= file.name.replace(/\.[^.]+$/,'');
                } else {
                    txCueDraft = txReadCues();
                    const cue = txCueDraft.find(item => item.id === cueId);
                    if (!cue) return;
                    cue.upload = data;
                    cue.title ||= file.name;
                    txRenderCueEditor();
                }
                byId('form-add-chapter').dispatchEvent(new Event('change',{ bubbles:true }));
                showToast('Đã nạp nhạc. Lưu chương để xuất bản.', 'success');
            } catch (error) {
                if (signal.aborted) return;
                if (key === 'chap') updateChapterAudioStatus();
                showToast(error.message || 'Không đọc được tệp âm thanh.', 'warning');
            } finally {
                if (studioAudioReads.get(key) === controller) studioAudioReads.delete(key);
            }
        }
        function txStopCue(){
            clearTimeout(txCueTimer);
            if (txCueAudio) {
                const stopping = txCueAudio;
                txCueAudio = null;
                globalThis.txCueAudio = null;
                fadeSoundtrack(stopping, 0, 180, () => {
                    stopping.pause();
                    stopping.removeAttribute('src');
                    stopping.load();
                });
            }
            byId('tx-cue-stop')?.setAttribute('hidden','');
            if (typeof globalThis.txkSyncMiniPlayer === 'function') globalThis.txkSyncMiniPlayer();
        }
        function txCueTrack(c){const url=txAudioData(c.upload)?new URL(c.upload):soundtrackURL(c.url);return url?{url,source:txAudioData(c.upload)?{provider:'audio'}:describeSoundtrack(url),title:c.title||'Nhạc phân đoạn'}:null;}
        function txPlayCue(i,automatic=false){
            const c = readerChapter?.musicCues?.[i];
            if (!c) return;
            const track = txCueTrack(c);
            if (!track?.source) return;
            if (track.source.provider !== 'audio') {
                if (automatic) return;
                txStopCue();
                closeSoundtrack();
                const player = createSoundtrackPlayer(track, false);
                if (track.source.provider === 'youtube') {
                    const frame = player.querySelector('iframe');
                    if (frame && (c.start || c.duration)) frame.src += '&start=' + Math.floor(c.start || 0) + (c.duration ? '&end=' + Math.floor((c.start || 0) + c.duration) : '');
                }
                const box = byId('reader-soundtrack-embed');
                box.replaceChildren(player);
                box.classList.remove('hidden');
                box.scrollIntoView({ block: 'nearest' });
                byId('tx-cue-stop')?.removeAttribute('hidden');
                return;
            }
            closeSoundtrack();
            txStopCue();
            const a = new Audio(track.url.protocol === 'data:' ? txAudioPlaybackURL(track.url.href) : track.url.href);
            a.setAttribute('aria-label', track.title || `Mốc nhạc ${i + 1}`);
            txCueAudio = a;
            globalThis.txCueAudio = a;
            const targetVol = Number.isFinite(c.volume) ? Math.max(0, Math.min(1, c.volume)) : 0.65;
            const fadeInMs = Math.max(0, Math.min(15000, Number(c.fadeIn ?? 0.4) * 1000));
            const fadeOutMs = Math.max(120, Math.min(15000, Number(c.fadeOut ?? 0.6) * 1000));
            a.volume = fadeInMs > 0 ? 0 : targetVol;
            if (typeof globalThis.txkConnectAudioElement === 'function') globalThis.txkConnectAudioElement(a);
            a.addEventListener('loadedmetadata', () => {
                if (c.start) a.currentTime = Math.min(c.start, Math.max(0, a.duration - 0.1));
            }, { once: true });
            a.addEventListener('ended', () => { if (txCueAudio === a) txStopCue(); }, { once: true });
            a.play().then(() => {
                if (txCueAudio !== a) return;
                if (fadeInMs > 0) fadeSoundtrack(a, targetVol, fadeInMs);
                byId('tx-cue-stop')?.removeAttribute('hidden');
                if (c.duration > 0) {
                    const totalMs = c.duration * 1000;
                    const fadeStart = Math.max(0, totalMs - fadeOutMs);
                    txCueTimer = setTimeout(() => {
                        if (txCueAudio !== a) return;
                        fadeSoundtrack(a, 0, Math.min(fadeOutMs, totalMs), () => {
                            if (txCueAudio === a) txStopCue();
                        });
                    }, fadeStart);
                }
                if (typeof globalThis.txkSyncMiniPlayer === 'function') globalThis.txkSyncMiniPlayer();
            }).catch(() => {
                if (txCueAudio !== a) return;
                txStopCue();
                showToast('Chạm nút phát nhạc để cho phép âm thanh.', 'warning');
            });
        }
        let readerCueTargets = [];
        function txCheckCues() {
            if (!txAutoMusic || !readerCueTargets.length) return;
            const area = byId('reader-scroll-area');
            const top = area.getBoundingClientRect().top;
            const line = top + area.clientHeight * .65;
            const pos = area.scrollTop;
            const movingForward = pos >= txCueLast;
            txCueLast = pos;
            if (!movingForward) return;
            let chosen = -1;
            for (const { index, block } of readerCueTargets) {
                if (txPlayed.has(index)) continue;
                const rect = block.getBoundingClientRect();
                if (rect.top <= line && rect.bottom >= top) {
                    txPlayed.add(index);
                    chosen = index;
                }
            }
            if (chosen >= 0) txPlayCue(chosen, true);
        }

        function txRenderReaderExtras() {
            if (!readerChapter) return;
            if (txCueChapter !== readerChapter.id) {
                txCueChapter = readerChapter.id;
                txPlayed = new Set();
                txCueLast = -1;
            }
            const cues = readerChapter.musicCues || [];
            const controls = byId('tx-reader-cue-controls');
            controls.hidden = !cues.length;
            controls.innerHTML = cues.length ? `<div class="tx-row">
                <label><input type="checkbox" ${txAutoMusic ? 'checked' : ''} onchange="txAutoMusic=this.checked;if(this.checked)txCheckCues();else txStopCue()"> Tự phát nhạc theo đoạn</label>
                <button id="tx-cue-stop" class="text-action" onclick="txStopCue();closeSoundtrack()" ${txCueAudio ? '' : 'hidden'}>Dừng nhạc</button>
                </div><small>Nhạc tự phát với tệp âm thanh trực tiếp. YouTube phát trong trang.</small>` : '';
            readerCueTargets = [];
            if (cues.length) {
                const paragraphs = [...byId('reader-body').querySelectorAll('[data-start]')];
                for (const [index, cue] of cues.entries()) {
                    if (!cue.anchor) continue;
                    const block = paragraphs.find(paragraph => paragraph.textContent.includes(cue.anchor));
                    if (!block) continue;
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.className = 'tx-cue-trigger';
                    button.textContent = cue.title || 'Nghe nhạc đoạn này';
                    button.onclick = () => txPlayCue(index);
                    block.before(button);
                    if (cue.mode === 'auto' && (cue.upload || describeSoundtrack(soundtrackURL(cue.url))?.provider === 'audio')) {
                        readerCueTargets.push({ index, block });
                    }
                }
            }
            const panel = byId('tx-related');
            panel.hidden = false;
            panel.innerHTML = '<button type="button" class="text-action" onclick="txkToggleCompanion()"><svg class="icon" aria-hidden="true"><use href="#i-search"/></svg> Tra cứu văn bản</button>';
        }
        function txRenderEditorial(story){const c=story.chapters.at(-1);byId('tx-editorial-meta').textContent=`${story.chapters.length} chương & bài · ${story.author||''}`;byId('tx-editorial-links').innerHTML=c?`<p class="tx-kicker">TRANG VIẾT MỚI NHẤT</p><button type="button" class="tx-related-link" ${actionAttrs('read',story.id,story.chapters.length-1)}><span>${escapeHTML(chapterLabel(c))}</span><strong>${escapeHTML(c.title)}</strong></button>`:'';}
        function syncPublicationReading() {
            const button = byId('publication-feature-read');
            if (!button) return;
            const story = storyById(button.dataset.story);
            const progress = readLocal('txk_progress_by_work_v1',{})[story?.id];
            const index = resumeChapterIndex(story,progress);
            button.dataset.action = index >= 0 ? 'resume' : 'read';
            button.dataset.index = String(Math.max(0,index));
            button.firstElementChild.textContent = index >= 0 ? 'Đọc tiếp' : 'Đọc từ đầu';
        }

        let activePublicationRealmId = '';
        function publicationWorldFor(story) {
            const hint = foldText(`${story?.id || ''} ${story?.title || ''} ${story?.genre || ''}`);
            if (story?.id === 'story-bde820b5-fc37-4c73-9f1e-39499f1bf26a' || hint.includes('tu tru khai hoan')) {
                return {
                    world: 'tu-tru',
                    stage: 'assets/art/v2-stage-tu-tru.jpg',
                    seal: 'assets/art/txk-celestial-seal.png',
                    sealSize: [320, 320],
                    tag: 'Thế giới Thiên cầu · Tứ Trụ',
                    eyebrow: 'Ấn bản tâm điểm · Thiên cầu Phục hưng'
                };
            }
            if (hint.includes('ngan nga') || hint.includes('am nhac') || hint.includes('tan van')) {
                return {
                    world: 'ngan-nga',
                    stage: 'assets/art/v2-stage-ngan-nga.jpg',
                    seal: 'assets/art/v2-atlas-timepiece.png',
                    sealSize: [512, 512],
                    tag: 'Dạ khúc Ngũ sắc · Tản văn & Âm nhạc',
                    eyebrow: 'Không gian ấn phẩm · Giai điệu ký ức'
                };
            }
            if (hint.includes('thanh xuan') || story?.id === 'ngay-do-chung-ta-cua-thanh-xuan') {
                return {
                    world: 'thanh-xuan',
                    stage: 'assets/art/v2-stage-thanh-xuan.jpg',
                    seal: 'assets/art/chronicle-memory-crest.png',
                    sealSize: [440, 440],
                    tag: 'Hoài niệm Ánh vàng · Mùa hạ biển',
                    eyebrow: 'Không gian ấn phẩm · Ký ức mùa phượng'
                };
            }
            return {
                world: 'sanctuary',
                stage: 'assets/art/v2-stage-sanctuary.jpg',
                seal: 'assets/art/v2-atlas-timepiece.png',
                sealSize: [512, 512],
                tag: 'Thánh địa Ngọc bích · Ấn bản tuyển chọn',
                eyebrow: 'Không gian ấn phẩm · Lưu trữ đặc biệt'
            };
        }

        function txSelectPublicationRealm(storyId) {
            if (!storyById(storyId) || activePublicationRealmId === storyId) return;
            const section = byId('tx-new-works');
            const restoreFocus = section.contains(document.activeElement);
            const previous = section.querySelector('.publication-stage')?.dataset.publicationWorld;
            activePublicationRealmId = storyId;
            txRenderNewWorks(primaryStory());
            const stage = section.querySelector('.publication-stage');
            if (restoreFocus) stage?.querySelector('.publication-realm-btn[aria-pressed="true"]')?.focus({ preventScroll: true });
            if (stage) {
                playEditorialAccent(stage.querySelector('.publication-feature-spread'), 'reveal', previous === stage.dataset.publicationWorld ? 0 : 1);
            }
        }
        globalThis.txSelectPublicationRealm = txSelectPublicationRealm;

        function txRenderNewWorks(primary) {
            const section = byId('tx-new-works');
            const other = stories.filter(story => story !== primary);
            const pinned = other.find(story => story.isFeaturedRelease === true);
            const cycle = storyById('story-bde820b5-fc37-4c73-9f1e-39499f1bf26a', other)
                || other.find(story => foldText(story.title).includes('tu tru khai hoan'));
            const dated = other.map(story => ({ story, date: story.chapters.reduce((date,chapter) => chapter.date > date ? chapter.date : date,'') }));
            const newest = dated.reduceRight((best,entry) => !best || entry.date > best.date ? entry : best, null);
            const defaultChosen = cycle || pinned || newest?.story || primary;
            // Build curated list of up to 4 distinct realm candidates so readers can explore each work's own world
            const realmCandidates = [];
            for (const candidate of [cycle, pinned, ...other, primary].filter(Boolean)) {
                if (!realmCandidates.includes(candidate) && candidate.chapters?.length) realmCandidates.push(candidate);
                if (realmCandidates.length >= 4) break;
            }
            const chosen = realmCandidates.find(s => s.id === activePublicationRealmId) || defaultChosen;
            section.hidden = !chosen;
            section.parentElement.hidden = !chosen;
            if (!chosen) {
                section.replaceChildren();
                return;
            }

            const profile = publicationWorldFor(chosen);
            const [title,...subtitle] = chosen.title.split(/\s+[—–]\s+/u);
            const description = plainExcerpt(chosen.synopsis, 240);
            const meta = [chosen.author, chosen.genre, `${wholeNumber.format(chosen.chapters.length)} chương & bài`].filter(Boolean).map(escapeHTML).join(' · ');
            const chapters = chosen.chapters.slice(0,4).map((chapter,index) => {
                const label = chapterLabel(chapter), quote = plainExcerpt(chapter.content || '', 116);
                return `<li class="publication-leaf"><button type="button" ${actionAttrs('read',chosen.id,index)}>
                    <span class="publication-leaf-no" aria-hidden="true">${String(index+1).padStart(2,'0')}</span>
                    <span class="publication-chapter-copy">${foldText(label) !== foldText(chapter.title) ? `<small>${escapeHTML(label)}</small>` : ''}<strong>${escapeHTML(chapter.title)}</strong>${quote ? `<span class="publication-excerpt">${escapeHTML(quote)}</span>` : ''}</span>
                    <span class="publication-leaf-action"><span>Đọc</span><svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></span>
                </button></li>`;
            }).join('');
            const realmSwitcher = realmCandidates.length > 1 ? `<div class="publication-realms" role="group" aria-label="Khám phá thế giới ấn phẩm">${realmCandidates.map(item => {
                const shortName = displayExcerpt(item.title.split(/\s+[—–]\s+/u)[0].normalize('NFC'), 24);
                return `<button type="button" class="publication-realm-btn" aria-pressed="${item.id === chosen.id}" ${actionAttrs('publication', item.id)}>${escapeHTML(shortName)}</button>`;
            }).join('')}</div>` : `<span class="publication-edition-tag">${escapeHTML(profile.tag)}</span>`;

            section.innerHTML = `<div class="publication-stage" data-publication-world="${profile.world}" data-publication-theme="${profile.world === 'tu-tru' ? 'signature' : 'featured'}" data-editorial-motion="publication">
                <img class="publication-backdrop" src="${txAsset(profile.stage)}" width="1344" height="756" alt="" aria-hidden="true" decoding="async">
                <div class="publication-inner page-width">
                    <div class="publication-gallery-label">
                        <span class="publication-brand-seal"><img src="${txAsset(profile.seal)}" width="${profile.sealSize[0]}" height="${profile.sealSize[1]}" alt="" aria-hidden="true" decoding="async"><span>${escapeHTML(profile.tag)}</span></span>
                        ${realmSwitcher}
                    </div>
                    <div class="publication-feature-spread">
                        <div class="publication-copy">
                            <p class="publication-eyebrow">${escapeHTML(profile.eyebrow)}</p>
                            <h2 id="publication-feature-title">${escapeHTML(title)}${subtitle.length ? `<em>${escapeHTML(subtitle.join(' — '))}</em>` : ''}</h2>
                            ${description ? `<p class="publication-description">${escapeHTML(description)}</p>` : ''}
                            <p class="publication-meta">${meta}</p>
                            <div class="publication-actions">
                                ${chapters ? `<button id="publication-feature-read" class="primary-button" type="button" ${actionAttrs('read',chosen.id,0)}><span>Đọc từ đầu</span><svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></button>` : ''}
                                <button class="secondary-button" type="button" ${actionAttrs('detail',chosen.id)}>Mục lục</button>
                            </div>
                        </div>
                        <figure class="publication-book-display">
                            <span class="publication-plinth" aria-hidden="true"></span>
                            <span class="publication-book-float">
                                <button type="button" class="publication-book" ${actionAttrs('detail',chosen.id)} aria-label="Mục lục: ${escapeHTML(chosen.title)}">${physicalBookMarkup(chosen)}</button>
                            </span>
                            <figcaption class="publication-plate">${escapeHTML(chosen.author || 'Thanh Xuân Ký')}</figcaption>
                        </figure>
                    </div>
                    ${chapters ? `<div class="publication-edition-index"><div class="publication-index-head"><h3>Những trang mở đầu</h3><button type="button" class="publication-all" ${actionAttrs('detail',chosen.id)}><span>Toàn bộ mục lục</span><svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></button></div><ol class="publication-contents" aria-label="Các chương mở đầu">${chapters}</ol></div>` : ''}
                </div>
            </div>
            ${pinned && pinned !== chosen ? `<div class="page-width"><button type="button" class="publication-pinned" ${actionAttrs('detail',pinned.id)}><span>Ấn bản giới thiệu</span><strong>${escapeHTML(pinned.title)}</strong><svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></button></div>` : ''}
            ${isAdminUser() && other.length ? `<div class="page-width"><label class="publication-pin-control">Tác phẩm giới thiệu công khai <select class="paper-select" onchange="tx6PinWork(this.value)">${other.map(story => `<option value="${escapeHTML(story.id)}" ${story.id === (pinned || chosen).id ? 'selected' : ''}>${escapeHTML(story.title)}</option>`).join('')}</select></label></div>` : ''}`;
            syncPublicationReading();
            setupCoverFallbacks(section);
        }
        async function tx6PinWork(id){if(!isAdminUser())return;const target=storyById(id);if(!target||target===primaryStory())return;if(!await showConfirm('Đổi tác phẩm nổi bật?',`Giới thiệu “${target.title}” trong khu vực Tâm điểm xuất bản cho mọi độc giả.`)){renderStoriesGrid();return;}const ok=await changeLibrary(library=>library.map(x=>({...x,isFeaturedRelease:x.id===id})));if(ok)showToast('Đã cập nhật tác phẩm nổi bật.','success');else renderStoriesGrid();}
        async function tx6RestoreWord(input){const file=input.files?.[0],id=byId('manage-story-select').value;input.value='';if(!file||!isAdminUser()||!id)return;try{const story=storyById(id);if(!story)return;const parsed=await txDocxFormats(await file.arrayBuffer());const draft=structuredClone(story.chapters);txAttachFormats(draft,parsed);const map=new Map(draft.filter(c=>c.formats?.length).map(c=>[c.id,c]));const n=[...map.values()].reduce((a,c)=>a+c.formats.length,0);if(!n){showToast('Không tìm được đoạn văn trùng khớp có định dạng.','warning');return;}if(!await showConfirm('Phục hồi định dạng Word?',`Tìm được ${n} vùng định dạng trên ${map.size} chương. Giữ nguyên nội dung, mã chương, ảnh bìa và nhạc. Chỉ bổ sung định dạng cho chương chưa có định dạng riêng.`))return;let applied=0;const ok=await changeLibrary(library=>{const work=storyById(id,library);if(!work)throw Error('Tác phẩm không còn tồn tại.');for(const c of work.chapters){const found=map.get(c.id);if(found&&c.content===found.content&&!Array.isArray(c.formats)){c.formats=found.formats;applied++;}}return library;});if(ok)showToast(`Đã bổ sung định dạng cho ${applied} chương; nội dung không thay đổi.`,'success');}catch(e){showToast('Không đọc được định dạng Word: '+(e.message||''),'warning');}}
        function txWorkResumeButton(story){const p=readLocal('txk_progress_by_work_v1',{})[story.id];const ix=resumeChapterIndex(story,p);return ix>=0?`<button type="button" class="text-action" ${actionAttrs('resume',story.id,ix)}>Đọc tiếp</button>`:'';}
        function txProgressExport(){const data={resume,works:readLocal('txk_progress_by_work_v1',{})};const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));a.download='thanh-xuan-ky-tien-do.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
        async function txProgressImport(input){try{const d=JSON.parse(await input.files[0].text());if(!d||typeof d.works!=='object'||Array.isArray(d.works))throw Error();const local=readLocal('txk_progress_by_work_v1',{});for(const [k,v] of Object.entries(d.works)){if(!storyById(k)||!v||v.storyId!==k||resumeChapterIndex(storyById(k),v)<0)continue;if((v.updatedAt||0)>(local[k]?.updatedAt||0))local[k]=v;}writeLocal('txk_progress_by_work_v1',local);const best=Object.values(local).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0))[0];if(best&&(best.updatedAt||0)>=(resume?.updatedAt||0)){resume=best;writeLocal(RESUME_KEY,resume);renderResumeBar();}showToast('Đã hợp nhất tiến độ đọc.','success');}catch{showToast('Tệp tiến độ không hợp lệ.','warning');}input.value='';}
        function txWordPreview(){
            const d = parsedWordChapters[manuscriptDraftIndex];
            if (!d) return;
            const box = byId('tx-word-preview');
            box.classList.add('literary-preview-sheet');
            box.innerHTML = renderLiteraryProseHTML(d.content, { formats: d.formats, dropCap: true });
            finalizeLiteraryProseDOM(box);
            box.hidden = !box.hidden;
        }
        function toggleWriteAudioDrawer(force) {
            const drawer = byId('studio-write-audio-drawer');
            const btn = byId('tx-toggle-audio-drawer');
            if (!drawer) return;
            const next = typeof force === 'boolean' ? force : drawer.hidden;
            drawer.hidden = !next;
            if (btn) btn.setAttribute('aria-expanded', String(next));
            if (next && typeof txRenderCueTimeline === 'function') txRenderCueTimeline();
        }
        globalThis.toggleWriteAudioDrawer = toggleWriteAudioDrawer;

        function openWriteAudioDrawerAndAddCue() {
            toggleWriteAudioDrawer(true);
            txAddCue();
            byId('tx-cue-list')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
        globalThis.openWriteAudioDrawerAndAddCue = openWriteAudioDrawerAndAddCue;

        function txInit(){byId('word-edit-body').insertAdjacentHTML('afterend','<button type="button" class="studio-quiet" onclick="txWordPreview()">Xem trước định dạng Word</button><div class="tx-format-preview" id="tx-word-preview" hidden></div>');const tools=byId('tx-format-tools');tools.innerHTML=`<div class="tx-row tx-format tx-single-toolbar" role="toolbar" aria-label="Công cụ định dạng và bản thảo"><button type="button" title="In đậm (Ctrl+B)" onclick="txFormat('b')"><b>B</b></button><button type="button" title="In nghiêng (Ctrl+I)" onclick="txFormat('i')"><i>I</i></button><button type="button" title="Gạch chân (Ctrl+U)" onclick="txFormat('u')"><u>U</u></button><button type="button" title="Gạch ngang" onclick="txFormat('s')"><s>S</s></button><label class="tx-color-chip" title="Chọn màu chữ"><input id="tx-text-color" type="color" value="#14566c"></label><button type="button" onclick="txFormat('color')">Màu chữ</button><label class="tx-color-chip" title="Chọn màu tô nền"><input id="tx-bg-color" type="color" value="#fff39b"></label><button type="button" onclick="txFormat('bg')">Tô nền</button><button type="button" onclick="txFormat('clear')">Xóa định dạng</button><span class="tx-toolbar-sep" aria-hidden="true"></span><button type="button" id="tx-toggle-audio-drawer" aria-expanded="false" aria-controls="studio-write-audio-drawer" onclick="toggleWriteAudioDrawer()">♫ Nhạc chương</button><button type="button" title="Chọn câu văn rồi bấm để tạo mốc nhạc" onclick="openWriteAudioDrawerAndAddCue()">+ Mốc nhạc</button><span class="tx-toolbar-sep" aria-hidden="true"></span><button type="button" onclick="tx8ManualDraft()">Lưu nháp</button><button type="button" onclick="tx8Recover()">Phục hồi</button><button type="button" onclick="tx8History()">Lịch sử</button><select id="tx8-history" aria-label="Chọn phiên làm việc" hidden></select><span id="tx8-draft-state" class="tx8-inline-state" role="status">Tự lưu trên thiết bị</span></div><div id="tx-format-preview" hidden></div>`;byId('chap-number').parentElement.parentElement.insertAdjacentHTML('beforeend','<div class="studio-field"><label for="tx-chapter-kind">Loại chương</label><select id="tx-chapter-kind" onchange="suggestNextChapterNumber()"><option value="normal">Chương thường</option><option value="special">Chương đặc biệt</option><option value="extra">Ngoại truyện</option></select></div>');byId('tx-wave-volume').value=readSetting('tx_wave_volume')??.65;byId('resume-reading-bar').parentElement.insertAdjacentHTML('afterend','<div class="page-width tx-progress-tools"><details><summary>Tiến độ đọc · chuyển thiết bị</summary><p>Tự lưu theo tác phẩm trên trình duyệt và đồng bộ giữa các tab. Để chuyển máy, xuất và nhập tệp.</p><button class="text-action" onclick="txProgressExport()">Xuất tiến độ</button><label class="text-action">Nhập tiến độ<input type="file" accept=".json" onchange="txProgressImport(this)" class="sr-only"></label></details></div>');window.addEventListener('storage',e=>{if(e.key===RESUME_KEY&&!readerChapter){resume=readLocal(RESUME_KEY,null);renderResumeBar();}});window.addEventListener('pagehide',()=>{if(readerChapter)persistResume();});}
        
        function tx7RichPaste(e){
            const t=e.currentTarget, plain=e.clipboardData?.getData('text/plain'), html=e.clipboardData?.getData('text/html');
            if(!plain||!html||html.length>5000000)return;
            const doc=new DOMParser().parseFromString(html,'text/html');doc.querySelectorAll('script,style,head,iframe,object,svg').forEach(n=>n.remove());
            const color=v=>{if(/^#[0-9a-f]{6}$/i.test(v))return v;const m=v.match(/^rgb\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)\s*\)$/i);return m?'#'+m.slice(1).map(n=>Math.min(255,Number(n)).toString(16).padStart(2,'0')).join(''):'';};
            const walk=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT);let pos=0,node, ranges=[];
            while((node=walk.nextNode())){const val=node.nodeValue.trim();if(!val)continue;const at=plain.indexOf(val,pos);if(at<0)continue;pos=at+val.length;const f={};for(let el=node.parentElement;el&&el!==doc.body;el=el.parentElement){const st=el.style,tag=el.localName;if(['b','strong'].includes(tag)||st.fontWeight==='bold'||Number(st.fontWeight)>=600)f.b=true;if(['i','em'].includes(tag)||st.fontStyle==='italic')f.i=true;if(tag==='u'||st.textDecoration.includes('underline'))f.u=true;if(['s','strike','del'].includes(tag)||st.textDecoration.includes('line-through'))f.s=true;if(!f.color)f.color=color(st.color||el.getAttribute('color')||'');if(!f.bg)f.bg=color(st.backgroundColor||'');}if(Object.values(f).some(Boolean))ranges.push({start:at,end:at+val.length,...f});}
            if(!ranges.length)return; e.preventDefault();txSyncEditor();const a=t.selectionStart,b=t.selectionEnd;t.setRangeText(plain,a,b,'end');txSyncEditor();txEditorFormats.push(...ranges.map(f=>({...f,start:f.start+a,end:f.end+a})));txEditorFormats=txValidFormats(txEditorFormats,t.value);updateWordCount();txPreview();showToast('Đã dán văn bản và '+ranges.length+' vùng định dạng khớp.','success');
        }
        function tx7EditorUX(){const t=byId('chap-content');t.addEventListener('paste',tx7RichPaste);let timer=0;t.addEventListener('input',()=>{clearTimeout(timer);if(!byId('tx-format-preview').hidden)timer=setTimeout(txPreview,240);});t.addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||!['b','i','u'].includes(e.key.toLowerCase())||t.selectionStart===t.selectionEnd)return;e.preventDefault();txFormat(e.key.toLowerCase());});}

        txInit();
        tx7EditorUX();

        // TX8 — independent additive enhancements; existing data/API contracts remain unchanged.
        function tx8YouTube(track,repeat){
            const box=document.createElement('div');box.className='tx8-video-player';
            const status=document.createElement('p');status.setAttribute('role','status');
            const link=document.createElement('a');link.href='https://www.youtube.com/watch?v='+track.source.mediaId;link.target='_blank';link.rel='noopener';link.textContent='Mở trên YouTube ↗';
            const controls=document.createElement('div');controls.className='tx8-media-actions';controls.append(link);
            box.append(status,controls);
            if(!/^https?:$/.test(location.protocol)){status.textContent='YouTube cần trang chạy qua HTTP/HTTPS. Bạn vẫn có thể mở bản nhạc trực tiếp.';return box;}
            const frame=document.createElement('iframe');frame.title=track.title;frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.referrerPolicy='strict-origin-when-cross-origin';frame.allowFullscreen=true;
            const params=new URLSearchParams({autoplay:'1',playsinline:'1',enablejsapi:'1',origin:location.origin,rel:'0'});if(repeat){params.set('loop','1');params.set('playlist',track.source.mediaId);}
            const origin='https://www.youtube-nocookie.com';frame.src=origin+'/embed/'+track.source.mediaId+'?'+params;
            status.textContent='Đang kết nối trình phát YouTube…';box.prepend(frame);
            let heard=false, timer, hand;
            const post=(event,func,args)=>frame.contentWindow?.postMessage(JSON.stringify({event,func,args,id:'tx8'}),origin);
            const listen=()=>{post('listening');post('command','addEventListener',['onError']);post('command','addEventListener',['onStateChange']);};
            const dispose=()=>{clearInterval(hand);clearTimeout(timer);window.removeEventListener('message',message);observer.disconnect();};
            const fail=(msg)=>{dispose();frame.remove();status.textContent=msg;};
            const message=e=>{if(e.source!==frame.contentWindow||e.origin!==origin)return;let d;try{d=typeof e.data==='string'?JSON.parse(e.data):e.data;}catch{return;}if(!d)return;
                if(d.event==='onError'){fail('YouTube chưa phát được ('+String(d.info||'lỗi')+'). Mở bản nhạc trực tiếp hoặc dùng MP3.');return;}
                if(d.event==='onReady'||d.event==='onStateChange'||d.event==='infoDelivery'){heard=true;clearTimeout(timer);status.textContent='Nhạc qua YouTube · có thể có quảng cáo.';}
            };
            const observer=new MutationObserver(()=>{if(!box.isConnected)dispose();});
            box.tx8Dispose=dispose;window.addEventListener('message',message);frame.addEventListener('load',listen);hand=setInterval(()=>{if(!box.isConnected){dispose();return;}if(!heard)listen();else clearInterval(hand);},800);
            timer=setTimeout(()=>{if(!heard)fail('Không nhận được phản hồi từ YouTube. Kiểm tra mạng hoặc mở bản nhạc trực tiếp.');},10000);
            queueMicrotask(()=>{if(box.isConnected)observer.observe(box.parentNode,{childList:true});else dispose();});
            return box;
        }
        const TX8_DRAFT='txk_chapter_recovery_v8';
        const tx8DraftIds=['chap-story-select','editing-chapter-id','chap-title','chap-number','chap-date','chap-part','chap-note','chap-content','chap-soundtrack-url','chap-soundtrack-title','tx-chapter-kind'];
        let tx8DraftTimer=0,tx8Dirty=false,tx8DraftWrite=Promise.resolve();
        function tx8MarkDirty() {
            tx8Dirty = true;
            byId('tx8-draft-state').textContent = 'Đang lưu phiên…';
            clearTimeout(tx8DraftTimer);
            tx8DraftTimer = setTimeout(tx8SaveRecovery, 850);
        }
        function tx8Capture(){txSyncEditor();return {fields:Object.fromEntries(tx8DraftIds.map(id=>[id,byId(id).value])),formats:structuredClone(txEditorFormats),cues:txReadCues(),audio:txUploadedAudio,snapshot:editingChapterSnapshot,at:Date.now()};}
        function tx8SaveRecovery(){clearTimeout(tx8DraftTimer);if(!tx8Dirty||!isAdminUser())return Promise.resolve(false);const d=tx8Capture();tx8DraftWrite=tx8DraftWrite.catch(()=>{}).then(async()=>{const old=await idbGet(TX8_DRAFT);let history=await idbGet(TX8_DRAFT+'_history')||[];if(old&&((d.at-old.at)>120000||old.fields['editing-chapter-id']!==d.fields['editing-chapter-id']||old.fields['chap-story-select']!==d.fields['chap-story-select'])){history=[old,...history].slice(0,4);await idbSet(TX8_DRAFT+'_history',history);}const ok=await idbSet(TX8_DRAFT,d);byId('tx8-draft-state').textContent=ok?'Đã lưu phiên làm việc · '+new Date(d.at).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'}):'Không lưu được phiên làm việc';return ok;});return tx8DraftWrite;}
        async function tx8ManualDraft(){if(!isAdminUser()||studioTab!=='chapter')return;tx8Dirty=true;byId('tx8-draft-state').textContent='Đang lưu bản nháp…';if(!await tx8SaveRecovery())showToast('Chưa lưu được bản nháp trên thiết bị.','warning');}
        async function tx8History(){const items=[await idbGet(TX8_DRAFT),...(await idbGet(TX8_DRAFT+'_history')||[])].filter(Boolean);const select=byId('tx8-history');select.replaceChildren(new Option('Phiên gần nhất / lịch sử',''),...items.map((d,i)=>new Option(new Date(d.at).toLocaleString('vi-VN')+' · '+(d.fields['chap-title']||'Chương chưa đặt tên'),String(i))));select.hidden=false;select.onchange=()=>{if(select.value!=='')tx8Recover(items[Number(select.value)]);};}
        
        async function tx8Recover(chosen){const d=chosen||await idbGet(TX8_DRAFT);if(!d){showToast('Chưa có phiên làm việc tự lưu.','info');return;}if(!isAdminUser())return;if(!await showConfirm('Phục hồi phiên làm việc?', 'Bản nháp sẽ mở trong trình biên tập. Không xuất bản tự động.'))return;const story=storyById(d.fields['chap-story-select']);if(!story){showToast('Không còn tác phẩm tương ứng.','warning');return;}
            const id=d.fields['editing-chapter-id'];const ix=chapterIndexById(story,id);if(id&&(ix<0||JSON.stringify(story.chapters[ix])!==d.snapshot)){showToast('Chương trên thư viện đã thay đổi. Không ghi đè bản mới.','warning');return;}
            if(id)editChapter(story.id,ix);else{cancelEditChapterMode();byId('chap-story-select').value=story.id;}
            for(const [k,v] of Object.entries(d.fields))if(byId(k))byId(k).value=v;txLoadChapterEditor({formats:d.formats,musicCues:d.cues,uploadedAudio:d.audio,chapterKind:d.fields['tx-chapter-kind']});switchStudioTab('chapter');updateWordCount();txPreview();tx8Dirty=true;
        }
        function tx8Init(){
            const focus=byId('tx8-focus');focus.checked=!!readLocal('tx8_focus',false);const apply=()=>{byId('reader-modal').classList.toggle('tx8-focus',focus.checked);writeLocal('tx8_focus',focus.checked);};focus.addEventListener('change',apply);apply();
            const studio = byId('studio-modal');
            const queue = event => {
                if (!isAdminUser() || (studioTab !== 'chapter' && globalThis.getStudioOSSection?.() !== 'audio')) return;
                if (event.target.closest('#form-add-chapter, #studio-os-audio')) tx8MarkDirty();
            };
            studio.addEventListener('input', queue);
            studio.addEventListener('change', queue);
            studio.addEventListener('click', event => {
                if (event.target.closest('#tx-format-tools button, #tx-cue-list button')) queue(event);
            });
            window.addEventListener('beforeunload',e=>{if(tx8Dirty&&studio.classList.contains('open')&&(studioTab==='chapter'||globalThis.getStudioOSSection?.()!=='dashboard')){e.preventDefault();e.returnValue='';}});
            // Mobile TOC swipe from header only; ordinary scrolling remains native.
            const drawer=byId('reader-toc-drawer');let y=null;drawer.querySelector('.toc-header').addEventListener('touchstart',e=>{if(innerWidth<=640)y=e.touches[0].clientY;},{passive:true});drawer.querySelector('.toc-header').addEventListener('touchend',e=>{if(y!==null&&e.changedTouches[0].clientY-y>65)toggleReaderTOC(false);y=null;},{passive:true});
        }

        tx8Init();

// V9 enhancement: use existing state, handlers, validation and storage.
let v9TimelineLimit=14,v9TimelineQuery='';
const timelineDatePattern = /^\d{4}-\d{2}-\d{2}$/;
function timelinePeriod(chapter) {
    return timelineDatePattern.test(chapter.date) ? chapter.date.slice(0, 7) : 'undated';
}

function renderTimeline() {
    const filter = byId('timeline-story-filter').value, query = foldText(v9TimelineQuery.trim());
    const periodFilter = byId('timeline-period-filter');
    const period = periodFilter.value;
    const readingFilter = byId('timeline-reading-filter').value;
    const completed = readLocal('tx8_completed',{});
    const opened = new Set(readingStats.chaptersRead);
    const chapters = stories
        .filter(story => filter === 'all' || filter === story.id)
        .flatMap(story => story.chapters.map((chapter,index) => ({ story, chapter, index })));
    chapters.sort((a,b) => (b.chapter.date || '').localeCompare(a.chapter.date || '') || b.chapter.number - a.chapter.number);
    const periods = [...new Set(chapters.map(({ chapter }) => timelinePeriod(chapter)))];
    periodFilter.replaceChildren(new Option('Mọi thời điểm','all'), ...periods.map(key => new Option(
        key === 'undated' ? 'Chưa ghi ngày' : `Tháng ${Number(key.slice(5))}/${key.slice(0,4)}`, key
    )));
    periodFilter.hidden = periods.length < 2;
    periodFilter.value = !periodFilter.hidden && periods.includes(period) ? period : 'all';
    const entries = chapters
        .filter(({ chapter }) => periodFilter.value === 'all' || periodFilter.value === timelinePeriod(chapter))
        .filter(({ chapter }) => readingFilter === 'all' || readingFilter === (
            completed[chapter.id] ? 'finished' : opened.has(chapter.id) ? 'opened' : 'unopened'
        ))
        .filter(({ story, chapter }) => !query || foldText(
            `${story.title} ${chapter.title} ${chapterLabel(chapter)} ${chapter.part || ''} ${chapter.date || ''}`
        ).includes(query));
    byId('timeline-result-count').textContent = `${wholeNumber.format(entries.length)} chương`;
    const groups = new Map();
    for (const entry of entries.slice(0,v9TimelineLimit)) {
        const date = entry.chapter.date || '';
        if (!groups.has(date)) groups.set(date, []);
        groups.get(date).push(entry);
    }
    const timeline = byId('updates-timeline');
    const reading = readLocal('txk_progress_by_work_v1',{});
    const expanded = new Set([...timeline.querySelectorAll('details[open][data-entry]')].map(detail => detail.dataset.entry));
    timeline.innerHTML = [...groups].map(([date,items]) => {
        const valid = timelineDatePattern.test(date);
        const dateLabel = valid
            ? `<time class="v9-date" datetime="${escapeHTML(date)}"><strong>${date.slice(8)}</strong><small>Tháng ${date.slice(5,7)} · ${date.slice(0,4)}</small></time>`
            : `<div class="v9-date"><small>${escapeHTML(date || 'Chưa ghi ngày')}</small></div>`;
        const cards = items.map((entry) => {
            const { story, chapter, index } = entry, metric = chapterDuration(chapter);
            const newest = entry === entries[0];
            const visited = reading[story.id];
            const percent = visited?.chapterId === chapter.id && Number.isFinite(visited.fraction)
                ? Math.max(0,Math.min(100,Math.round(visited.fraction * 100))) : 0;
            const finished = Boolean(completed[chapter.id]);
            const status = finished ? 'Đã đọc xong' : percent > 0 ? 'Đã đọc ' + percent + '%'
                : opened.has(chapter.id) ? 'Đã mở' : '';
            const resuming = percent > 0 && !finished;
            const subtitle = [story.title,chapterLabel(chapter),chapter.part].filter(Boolean).map(escapeHTML).join(' · ');
            const key = escapeHTML(chapter.id), preview = plainExcerpt(chapter.content.trimStart().slice(0,1200),215);
            const cover = newest ? `<span class="timeline-cover">${physicalBookMarkup(story, { compact: true })}</span>` : '';
            return `<article class="timeline-entry${newest ? ' timeline-entry--featured' : ''}" data-kind="${escapeHTML(chapter.chapterKind || 'normal')}">
                <button type="button" class="timeline-item" data-chapter-id="${key}" ${actionAttrs(resuming ? 'resume' : 'read',story.id,index)}>
                ${cover || `<span aria-hidden="true" class="v9-chapter-icon">${escapeHTML(chapterShortLabel(chapter))}</span>`}
                <span class="timeline-copy">${newest ? `<span class="timeline-work-kicker">${escapeHTML(story.genre || 'Tác phẩm')}</span><span class="timeline-newest">Mới nhất trong kết quả</span>` : ''}<strong class="timeline-title${newest && chapter.title.length > 92 ? ' timeline-title--long' : ''}">${escapeHTML(chapter.title)}</strong>
                <span class="timeline-story">${subtitle}</span>${newest && preview ? `<span class="timeline-feature-excerpt">${escapeHTML(preview)}</span>` : ''}</span>
                <span class="timeline-meta"><span class="timeline-count reading-meta">${wholeNumber.format(metric.words)} từ · ${metric.minutes} phút</span>
                ${status ? `<span class="timeline-reading-state" data-finished="${finished}">${status}</span>` : ''}
                ${newest ? `<span class="timeline-cta">${resuming ? 'Đọc tiếp' : 'Mở chương'}${icon('arrow')}</span>` : ''}</span>
                ${newest ? '' : `<span class="timeline-open" aria-hidden="true">${icon('arrow')}</span>`}
                </button>
                ${preview ? `<details class="timeline-preview" data-entry="${key}" ${expanded.has(chapter.id) ? 'open' : ''}>
                    <summary><svg class="icon" aria-hidden="true"><use href="#i-quote"/></svg>Trích mở đầu</summary><blockquote>${escapeHTML(preview)}</blockquote>
                </details>` : ''}
            </article>`;
        }).join('');
        return `<section class="v9-timeline-group">${dateLabel}<div class="v9-tiles">${cards}</div></section>`;
    }).join('') || '<p class="empty-message">Không có chương phù hợp.</p>';
    setupCoverFallbacks(timeline);
    if (entries.length > v9TimelineLimit) {
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'text-action v9-more';
        more.textContent = `Xem thêm (${entries.length - v9TimelineLimit} chương)`;
        more.onclick = () => {
            const last = v9TimelineLimit;
            v9TimelineLimit += 14;
            renderTimeline();
            timeline.querySelectorAll('.timeline-item')[last]?.focus();
        };
        timeline.append(more);
    }
}

function initEditorialControls() {
    const form = byId('form-add-chapter'), audio = form?.querySelector('.story-soundtrack-fields');
    const paper = form ? [...form.children].find(node => node.contains(byId('chap-content'))) : null;
    if (audio && paper) {
        paper.classList.add('tx-writing-paper');
        let drawer = byId('studio-write-audio-drawer');
        if (!drawer) {
            drawer = document.createElement('div');
            drawer.id = 'studio-write-audio-drawer';
            drawer.className = 'studio-write-audio-drawer';
            drawer.hidden = true;
            drawer.innerHTML = `<div class="studio-audio-drawer-head"><span><strong>Ngăn Nhạc chương &amp; Mốc phân đoạn</strong> <small>· Hoặc mở toàn màn hình tại <button type="button" class="text-action" onclick="navigateStudioOS('audio')">Phòng âm thanh</button></small></span><button type="button" class="studio-quiet" onclick="toggleWriteAudioDrawer(false)">Thu gọn</button></div>`;
            paper.before(drawer);
            drawer.append(audio);
        }
    }
    const search = document.querySelector('.v9-timeline-search');
    search.addEventListener('input', () => {
        v9TimelineQuery = search.value;
        v9TimelineLimit = 14;
        renderTimeline();
    });
    for (const id of ['timeline-period-filter','timeline-reading-filter']) {
        byId(id).addEventListener('change', () => {
            v9TimelineLimit = 14;
            renderTimeline();
        });
    }

    const password = byId('login-password');
    const show = byId('password-visibility');
    password.after(show);
    show.addEventListener('click', () => {
        const visible = password.type === 'password';
        password.type = visible ? 'text' : 'password';
        show.textContent = visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu';
        show.setAttribute('aria-pressed', String(visible));
    });
    initCommandPalette();
    initPrivateLibrary();
}

        startApplication().catch(error => { console.error('Khởi động Thanh Xuân Ký:', error); showToast('Không khởi động được thư viện. Hãy tải lại trang.', 'warning'); });

        // =========================================================================
        // TXK V3 ENHANCEMENT BRIDGE (Reader Inline Edit, Highlight Popover, Companion, Smart Cues)
        // =========================================================================
        globalThis.txkIsAdmin = () => isAdminUser();
        globalThis.txkGetStoryById = id => storyById(id) || null;
        globalThis.txkNavigateReaderChapter = delta => navigateReaderChapter(delta);
        globalThis.txkGetReaderState = () => ({
            story: readerStory || null,
            chapter: readerChapter || null,
            index: typeof readerIndex === 'number' ? readerIndex : -1,
            isAdmin: isAdminUser(),
            highlights: Array.isArray(highlights) ? highlights : [],
            cast: readerStory ? castForStory(readerStory) : null,
            track: readerStory && readerChapter ? getSoundtrack(readerStory, readerChapter) : null
        });

        globalThis.txkRemoveHighlightRange = function txkRemoveHighlightRange(start, end) {
            if (!readerStory || !readerChapter) return false;
            const s = Number(start), e = Number(end);
            const next = highlights.filter(entry => !(isChapterEntry(entry, readerStory, readerChapter, readerIndex) && Number(entry.start) === s && Number(entry.end) === e));
            if (next.length === highlights.length) return false;
            if (!saveReaderList(HIGHLIGHTS_KEY, next)) return false;
            highlights = next;
            const area = byId('reader-scroll-area');
            const y = area ? area.scrollTop : 0;
            renderReaderBody();
            if (area) area.scrollTop = y;
            updateBookmarkBadges();
            showToast('Đã bỏ tô vàng đoạn trích.');
            return true;
        };

        globalThis.txkOpenQuoteCardText = function txkOpenQuoteCardText(text) {
            if (!text || !readerStory || !readerChapter) return;
            currentSelection = { text: String(text).trim(), start: 0, end: 0 };
            createQuoteCardFromSelection();
        };

        globalThis.txkSaveInlineReaderEdit = async function txkSaveInlineReaderEdit(newContent, newTitle, original, edits = []) {
            if (!isAdminUser()) {
                showToast('Cần đăng nhập Quản trị để lưu chỉnh sửa trực tiếp.', 'warning');
                return false;
            }
            if (!readerStory || !readerChapter || original?.id !== readerChapter.id) return false;
            const cleanContent = String(newContent || '');
            const cleanTitle = String(newTitle || readerChapter.title || '').trim();
            if (!cleanContent.trim() || !cleanTitle) {
                showToast('Tiêu đề và nội dung chương không được để trống.', 'warning');
                return false;
            }
            const targetStoryId = readerStory.id;
            const targetChapterId = readerChapter.id;
            const saved = await changeLibrary(library => {
                const st = storyById(targetStoryId, library);
                if (!st) throw new Error('Không tìm thấy tác phẩm.');
                const idx = chapterIndexById(st, targetChapterId);
                if (idx < 0) throw new Error('Không tìm thấy chương đang đọc.');
                const current = st.chapters[idx];
                if (current.content !== original.content || current.title !== original.title ||
                    JSON.stringify(current.formats || []) !== JSON.stringify(original.formats || [])) {
                    throw new Error('Chương đã thay đổi trên máy chủ. Bản sửa tại chỗ vẫn đang mở.');
                }
                let content = current.content, formats = current.formats || [];
                for (const { start, end, text } of [...edits].sort((a,b) => b.start-a.start)) {
                    const next = content.slice(0,start) + text + content.slice(end);
                    formats = txRebaseFormats(content, next, formats);
                    content = next;
                }
                if (content !== cleanContent) throw new Error('Các vị trí đã sửa không còn khớp với chương gốc.');
                st.chapters[idx] = { ...current, title: cleanTitle, content, formats };
                return library;
            });
            if (!saved) return false;
            readerStory = storyById(targetStoryId) || readerStory;
            const updatedIdx = chapterIndexById(readerStory, targetChapterId);
            if (updatedIdx >= 0) {
                readerIndex = updatedIdx;
                readerChapter = readerStory.chapters[updatedIdx];
            }
            const area = byId('reader-scroll-area');
            const y = area ? area.scrollTop : 0;
            const heading = byId('reader-chapter-heading');
            if (heading) heading.textContent = readerChapter.title;
            const titleEl = byId('reader-main-title');
            if (titleEl) titleEl.textContent = readerChapter.title;
            renderReaderBody();
            if (area) area.scrollTop = y;
            showToast('Đã lưu chỉnh sửa trực tiếp trên trình đọc!', 'success');
            return true;
        };

        globalThis.txkClearStoryDefaultSoundtrack = async function txkClearStoryDefaultSoundtrack(storyId) {
            if (!isAdminUser()) return false;
            const stId = storyId || byId('chap-story-select')?.value || readerStory?.id;
            if (!stId) return false;
            const saved = await changeLibrary(library => {
                const st = storyById(stId, library);
                if (!st) throw new Error('Không tìm thấy tác phẩm.');
                st.soundtrackUrl = '';
                st.soundtrackTitle = '';
                st.soundtrack = null;
                return library;
            });
            if (saved) showToast('Đã gỡ nhạc nền mặc định của tác phẩm — các chương sẽ chỉ phát nhạc riêng.', 'success');
            return Boolean(saved);
        };

        globalThis.txkAddSuggestedCue = function txkAddSuggestedCue({ anchor, title, volume = 0.65 }) {
            if (!anchor) return false;
            txCueDraft = txReadCues();
            if (txCueDraft.some(c => c.anchor === anchor)) {
                showToast('Đoạn này đã được gắn mốc nhạc rồi.', 'info');
                return false;
            }
            txCueDraft.push({
                id: newId('cue'),
                title: title || `Mốc ${txCueDraft.length + 1}`,
                anchor,
                url: '',
                mode: 'auto',
                volume,
                start: 0,
                duration: 0
            });
            txRenderCueEditor();
            showToast(`Đã gắn mốc "${title || 'Mốc mới'}" vào câu neo!`, 'success');
            return true;
        };

