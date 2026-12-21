(() => {
    'use strict';
    const byId = id => document.getElementById(id);
    const origins = [];
    const esc = text => escapeHTML(String(text ?? ''));

    globalThis.txkPushCrossWorkOrigin = (id, index) => {
        origins.push({ id, index });
        if (origins.length > 10) origins.shift();
    };

    globalThis.txkRenderTextLookup = (selected = '') => {
        const state = globalThis.txkGetReaderState?.();
        const body = byId('txk-companion-body');
        if (!state?.chapter || !body) return;
        const library = typeof stories === 'undefined' ? [] : stories;
        const scope = TXKV9Knowledge.scope(state.story, state.index, library);
        body.innerHTML = `<p>Trích nguyên văn từ chương đang mở và những chương đã mở trước đó.</p>
            <form class="txk-companion-qa-form" id="v9-ask">
                <label class="sr-only" for="v9-query">Từ hoặc cụm từ cần tìm</label>
                <input id="v9-query" type="search" placeholder="Tên riêng hoặc cụm từ" maxlength="400" required>
                <button type="submit">Tìm</button>
            </form>
            <div class="v9-lookup-actions">
                <button type="button" id="v9-links">Đối chiếu tác phẩm</button>
                ${globalThis.txkAIAvailable?.() ? '<button type="button" id="v9-ask-ai">Trợ lý AI</button>' : ''}
                ${origins.length ? '<button type="button" id="v9-return">Quay lại chương trước</button>' : ''}
            </div>
            <div id="v9-answer" aria-live="polite"></div>`;

        const query = byId('v9-query');
        const out = byId('v9-answer');
        const renderResults = hits => {
            out.innerHTML = hits.length ? hits.map(hit => `
                <article class="v9-result">
                    <cite>${esc(hit.work.title)} · ${esc(chapterLabel(hit.chapter))} · ${esc(hit.chapter.title)}</cite>
                    <blockquote>${esc(hit.text)}</blockquote>
                    <button type="button" ${actionAttrs('read', hit.work.id, hit.index)}>Mở chương</button>
                </article>`).join('')
                : '<p>Chưa đủ dẫn chứng trong các chương đã mở. Thử một tên riêng hoặc cụm từ ngắn hơn.</p>';
        };
        const lookup = () => renderResults(TXKV9Knowledge.passages(scope, query.value));
        byId('v9-ask').onsubmit = event => { event.preventDefault(); lookup(); };
        byId('v9-links').onclick = () => renderResults(TXKV9Knowledge.links(state.story, state.chapter, library));
        const ai = byId('v9-ask-ai');
        if (ai) ai.onclick = async () => {
            if (!query.reportValidity()) return;
            lookup();
            await globalThis.txkAskConfiguredAI?.({ ...state, query: query.value }, out);
        };
        const back = byId('v9-return');
        if (back) back.onclick = () => {
            const { id, index } = origins.pop();
            globalThis.txkCloseCompanion?.(false);
            openReader(id, index);
        };
        if (selected) {
            query.value = selected.trim().slice(0, query.maxLength);
            lookup();
        }
    };

    function boot() {
        const find = byId('selection-find-text');
        find?.addEventListener('click', () => {
            const text = currentSelection?.text || String(getSelection());
            if (!text.trim()) return;
            clearReaderSelection();
            globalThis.txkToggleCompanion?.(text);
        });
        window.addEventListener('txk:reader-chapter', () => {
            if (byId('txk-companion-drawer')?.hidden === false) globalThis.txkCloseCompanion?.(false);
        });
        const pill = byId('txk-live-action-pill');
        if (pill && !byId('v9-dock-play')) {
            const button = document.createElement('button');
            button.id = 'v9-dock-play';
            button.type = 'button';
            button.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-music"/></svg><span>Nhạc nền</span>';
            button.onclick = () => globalThis.txkPlayReaderMusic?.();
            pill.querySelector('.txk-lap-actions')?.prepend(button);
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else boot();
})();
