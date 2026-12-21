(() => {
    'use strict';
    const byId = id => document.getElementById(id);
    globalThis.txkPlayReaderMusic = () => {
        if (currentMiniPlayerAudio() || ambienceEnabled) globalThis.txkMiniPlayerToggle?.();
        else if (globalThis.txkGetReaderState?.().track) globalThis.toggleChapterSoundtrack?.();
        else showToast('Chương này chưa gắn nhạc nền.');
    };

    function setup() {
        const front = document.querySelector('.reader-frontispiece');
        if (!front) return;
        const actions = document.createElement('div');
        actions.className = 'v9-front-actions';
        actions.innerHTML = `
            <button type="button" id="v9-front-music"><svg class="icon" aria-hidden="true"><use href="#i-music"/></svg>Nhạc nền</button>
            <button type="button" id="v9-front-mood"><svg class="icon" aria-hidden="true"><use href="#i-quote"/></svg>Dư âm chương</button>
            <button type="button" id="v9-front-stars"><svg class="icon" aria-hidden="true"><use href="#i-calendar"/></svg>Chòm sao ký ức</button>`;
        front.append(actions);
        byId('v9-front-music').onclick = globalThis.txkPlayReaderMusic;
        byId('v9-front-mood').onclick = () => byId('txk-afterglow-card')?.scrollIntoView({
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
            block: 'center'
        });
        byId('v9-front-stars').onclick = () => {
            const state = globalThis.txkGetReaderState?.();
            globalThis.txkV9Constellation?.(state?.story, state?.index);
        };
        document.addEventListener('visibilitychange', () => {
            document.documentElement.classList.toggle('v9-document-hidden', document.hidden);
        });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup, { once: true });
    else setup();
})();
