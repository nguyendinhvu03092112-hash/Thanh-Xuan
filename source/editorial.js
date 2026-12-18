let privateLibrary = null;
const PRIVATE_LIBRARY_KEY = 'thanhxuanky_private_library_v1';

function showPrivateLibrary(library, message) {
    privateLibrary ||= { previous: stories };
    stories = library;
    byId('local-library-status').textContent = message;
    byId('exit-local-library').hidden = false;
    renderSharedSyncState();
    syncPermissionUI();
}

async function openEmbeddedLibrary() {
    const snapshot = byId('embedded-library');
    const saved = await idbGet(PRIVATE_LIBRARY_KEY);
    try {
        if (Array.isArray(saved)) {
            showPrivateLibrary(validateLibraryBackup(saved), 'Đang đọc bản sao đã lưu trên thiết bị');
            return;
        }
        if (saved === false || !snapshot) return;
        const bytes = Uint8Array.from(atob(snapshot.textContent), character => character.charCodeAt(0));
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        const data = JSON.parse(await new Response(stream).text());
        showPrivateLibrary(validateLibraryBackup(data), 'Thư viện cá nhân · Bản đọc tại chỗ');
    } catch {
        byId('local-library-status').textContent = 'Chưa mở được thư viện cá nhân. Hãy chọn tệp sao lưu JSON.';
    }
}

function initPrivateLibrary() {
    const input = byId('local-library-file'), reset = byId('exit-local-library');
    const status = byId('local-library-status');
    const open = byId('reopen-embedded-library');
    function refresh() {
        open.hidden = !byId('embedded-library') || !!privateLibrary;
        syncPermissionUI();
        renderAll();
    }
    input.addEventListener('change', async () => {
        const file = input.files?.[0];
        input.value = '';
        if (!file) return;
        try {
            if (file.size > 100 * 1024 * 1024) throw new Error('Tệp sao lưu vượt quá 100 MB.');
            const data = await file.text();
            const library = validateLibraryBackup(JSON.parse(data.replace(/^\uFEFF/, '')));
            const saved = await idbSet(PRIVATE_LIBRARY_KEY, library);
            showPrivateLibrary(library, saved ? 'Bản sao đã lưu trên thiết bị' : 'Bản sao chỉ mở trong phiên này');
            refresh();
            showToast(status.textContent);
        } catch (error) {
            showToast(error instanceof SyntaxError ? 'Tệp chọn chưa đúng định dạng JSON.' : error.message, 'warning');
        }
    });
    reset.addEventListener('click', async () => {
        if (!privateLibrary) return;
        const saved = await idbSet(PRIVATE_LIBRARY_KEY, false);
        stories = sharedCatalog?.stories || privateLibrary.previous;
        privateLibrary = null;
        reset.hidden = true;
        status.textContent = saved ? 'Danh mục cơ sở' : 'Danh mục cơ sở · Tùy chọn chỉ áp dụng trong phiên này';
        renderSharedSyncState();
        refresh();
        refreshSharedLibrary();
    });
    open.addEventListener('click', async () => {
        await idbSet(PRIVATE_LIBRARY_KEY, null);
        await openEmbeddedLibrary();
        refresh();
    });
    open.hidden = !byId('embedded-library') || !!privateLibrary;
}

function openCommandPalette() {
    openModal('command-modal');
    const field = byId('command-search');
    field.value = '';
    renderCommands();
    field.focus({ preventScroll: true });
}

function commandOptions() {
    const section = (id, label) => ({
        label, category: 'Điều hướng', run: () => byId(id).scrollIntoView({ block: 'start' })
    });
    if (modalStack.at(-2)?.id === 'studio-modal') {
        return Object.entries({ manage:'Quản lý', word:'Bản thảo', chapter:'Chương', story:'Tác phẩm', sync:'Đồng bộ', backup:'Sao lưu' })
            .map(([id,label]) => ({ label, category: 'Studio', run: () => switchStudioTab(id) }));
    }
    const options = [
        section('hero', 'Dòng chính'),
        section('library', 'Tủ truyện'),
        section('timeline', 'Biên niên'),
        { label: 'Sổ đọc', category: 'Cá nhân', run: () => openBookmarksModal('bookmarks') },
        { label: 'Tiếp tục đọc', category: 'Đọc', run: resumeMainChronicle },
        { label: 'Không gian biển', category: 'Phong cảnh', run: () => toggleOceanDock(true) },
        { label: 'Mở thư viện từ tệp sao lưu', category: 'Chỉ đọc', run: () => byId('local-library-file').click() }
    ];
    for (const story of stories) {
        options.push({ label: story.title, category: 'Tác phẩm', run: () => openStoryDetail(story.id) });
    }
    return options;
}
function renderCommands() {
    const query = foldText(byId('command-search').value.trim());
    const list = byId('command-list');
    list.replaceChildren();
    for (const item of commandOptions().filter(item => foldText(item.label + ' ' + item.category).includes(query)).slice(0,16)) {
        const button = document.createElement('button'), category = document.createElement('small');
        button.type = 'button';
        category.textContent = item.category;
        button.append(document.createTextNode(item.label),category);
        button.addEventListener('click', () => { closeModal('command-modal'); item.run(); });
        list.append(button);
    }
    if (!list.childElementCount) list.textContent = 'Không có kết quả.';
}
function initCommandPalette() {
    const input = byId('command-search'), list = byId('command-list');
    input.addEventListener('input', renderCommands);
    byId('command-modal').addEventListener('keydown', event => {
        const buttons = [...list.querySelectorAll('button')];
        const index = buttons.indexOf(document.activeElement);
        if (event.key === 'ArrowDown' && buttons.length) {
            event.preventDefault();
            buttons[(index + 1) % buttons.length].focus();
        } else if (event.key === 'ArrowUp' && index >= 0) {
            event.preventDefault();
            (buttons[index - 1] || input).focus();
        } else if (event.key === 'Enter' && event.target === input && buttons.length) {
            event.preventDefault();
            buttons[0].click();
        }
    });
}

// Sample the original pixels of uploaded covers without modifying the image or the catalogue.
const publicationColors = new WeakMap();
function applyPublicationColors(grid) {
    for (const surface of grid.querySelectorAll('.story-surface')) {
        const story = storyById(surface.dataset.tx8Story);
        if (!story?.coverImage?.startsWith('data:image/')) continue;
        const image = surface.querySelector('.book-sea');
        if (!image) continue;
        function color() {
            if (!surface.isConnected || !image.naturalWidth) return;
            let tone = publicationColors.get(story);
            if (!tone) {
                const canvas = document.createElement('canvas');
                canvas.width = canvas.height = 14;
                const context = canvas.getContext('2d', { willReadFrequently: true });
                context.drawImage(image,0,0,14,14);
                const pixels = context.getImageData(0,0,14,14).data;
                const sums = [0,0,0];
                let weight = 0;
                for (let i=0;i<pixels.length;i+=4) {
                    const r=pixels[i], g=pixels[i+1], b=pixels[i+2];
                    const vividness = (Math.max(r,g,b) - Math.min(r,g,b)) / 255;
                    const lightness = (r + g + b) / 765;
                    const influence = vividness * (1 - Math.abs(lightness - .55)) * pixels[i+3] / 255;
                    if (influence < .08) continue;
                    sums[0] += r * influence;
                    sums[1] += g * influence;
                    sums[2] += b * influence;
                    weight += influence;
                }
                if (weight < 1) return;
                tone = `rgb(${sums.map(value=>Math.round(159 + value / weight * .36)).join(' ')})`;
                publicationColors.set(story,tone);
            }
            surface.style.setProperty('--story-accent',tone);
        }
        if (image.complete) color();
        else image.addEventListener('load',color,{ once:true });
    }
}
