// Approved sculpture supplies the silhouette. V4 Live Icons add tactile spring motion & live status badges.
(function initTXKLiveIcons() {
    const LIVE_BADGES = {
        audio: '<svg class="live-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14v-4M10 17V7M14 16V8M18 14v-4"/></svg>',
        sync: '<svg class="live-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 9a7.5 7.5 0 0 0-13-3L4 8m0-4v4h4m-3 7a7.5 7.5 0 0 0 13 3l2-2m0 4v-4h-4"/></svg>',
        studio: '<span class="live-status-dot live-status-dot--studio" aria-hidden="true"></span>'
    };

    function semanticKindFromImg(img) {
        const src = img.getAttribute('src') || '';
        if (/\/home\.webp/.test(src)) return 'home';
        if (/\/(shelf|open-book|folio|draft)\.webp/.test(src)) return 'library';
        if (/\/hourglass\.webp/.test(src)) return 'chronicle';
        if (/\/(journal|heart|ribbon)\.webp/.test(src)) return 'journal';
        if (/\/(nib|write|ink)\.webp/.test(src)) return 'studio';
        if (/\/(wave|dawn|world|photo)\.webp/.test(src)) return 'ocean';
        if (/\/search\.webp/.test(src)) return 'search';
        if (/\/music\.webp/.test(src)) return 'audio';
        if (/\/(saved|pearl)\.webp/.test(src)) return 'backup';
        if (/\/(moon|portrait)\.webp/.test(src)) return 'profile';
        return '';
    }

    function enhanceSculpturalIcons(root = document) {
        const imgs = root.querySelectorAll(':is(button, a) img:is(.sculpture, .action-illustration)');
        for (const img of imgs) {
            if (img.closest('.live-icon')) continue;
            const host = img.closest('a, button');
            const kind = host.dataset.liveIcon || semanticKindFromImg(img);
            if (!kind) continue;
            host.dataset.liveIcon = kind;
            const wrap = document.createElement('span');
            wrap.className = 'live-icon';
            img.before(wrap);
            wrap.append(img);
            if (!img.alt) wrap.setAttribute('aria-hidden', 'true');
            if (LIVE_BADGES[kind]) wrap.insertAdjacentHTML('beforeend', LIVE_BADGES[kind]);
        }
    }

    let _lastLive = null;
    function setLiveAudioActive(playing, energy = 0) {
        const active = Boolean(playing);
        if (_lastLive !== active) {
            _lastLive = active;
            document.documentElement.toggleAttribute('data-audio-live', active);
            document.documentElement.style.removeProperty('--audio-live-energy');
        }
        if (typeof globalThis.txkOnAudioEnergyFrame === 'function') {
            globalThis.txkOnAudioEnergyFrame(active, energy);
        }
    }

    function setLiveSyncActive(syncing) {
        document.documentElement.toggleAttribute('data-sync-live', Boolean(syncing));
        if (typeof globalThis.txkOnSyncLiveState === 'function') {
            globalThis.txkOnSyncLiveState(Boolean(syncing));
        }
    }


    function initMagneticDock() {
        if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const MAX_PULL = 3.5;
        let rafId = 0, target = null, tx = 0, ty = 0;
        const isDisabled = () => {
            const de = document.documentElement;
            return de.classList.contains('txk-is-scrolling') || de.getAttribute('data-txk-perf') === 'eco';
        };
        function flush() {
            rafId = 0;
            if (!target || isDisabled()) return;
            target.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0)`;
        }
        /* V10.1 zero-lag magnetic */ if (false) document.addEventListener('pointermove', e => {
            const el = e.target.closest?.('.mast-nav :is(a, button), .spatial-rail :is(a, button)');
            if (el !== target) {
                if (target) { target.classList.remove('is-magnetic'); target.style.transform = ''; }
                target = el;
                if (target && !isDisabled()) target.classList.add('is-magnetic');
            }
            if (!target || isDisabled()) return;
            const r = target.getBoundingClientRect();
            const dx = (e.clientX - (r.left + r.width / 2)) / Math.max(1, r.width / 2);
            const dy = (e.clientY - (r.top + r.height / 2)) / Math.max(1, r.height / 2);
            tx = Math.max(-MAX_PULL, Math.min(MAX_PULL, dx * MAX_PULL));
            ty = Math.max(-MAX_PULL, Math.min(MAX_PULL, dy * MAX_PULL));
            if (!rafId) rafId = requestAnimationFrame(flush);
        }, { passive: true });
        document.addEventListener('pointerleave', () => {
            if (!target) return;
            target.classList.remove('is-magnetic');
            target.style.transform = '';
            target = null;
        }, { passive: true });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => { enhanceSculpturalIcons(document); initMagneticDock(); }, { once: true });
    } else {
        enhanceSculpturalIcons(document); initMagneticDock();
    }

    globalThis.txkEnhanceLiveIcons = enhanceSculpturalIcons;
    globalThis.txkSetLiveAudioState = setLiveAudioActive;
    globalThis.txkSetLiveSyncState = setLiveSyncActive;
    globalThis.TXK_LIVE_GLYPHS = LIVE_BADGES;
})();
