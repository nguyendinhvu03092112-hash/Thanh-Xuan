const MEDIA_MIME = {
    image: ['image/jpeg','image/png','image/webp','image/gif','image/avif'],
    audio: ['audio/mpeg','audio/mp4','audio/wav','audio/ogg','audio/opus','audio/flac','audio/aac','audio/webm'],
    video: ['video/mp4','video/webm','video/quicktime','video/ogg']
};
const AUDIO_MIME_ALIASES = {
    'audio/mpeg': 'audio/mpeg', 'audio/mp3': 'audio/mpeg', 'audio/x-mpeg': 'audio/mpeg',
    'audio/x-mp3': 'audio/mpeg', 'audio/mpeg3': 'audio/mpeg', 'audio/x-mpeg-3': 'audio/mpeg',
    'audio/x-mpg': 'audio/mpeg', 'audio/mpg': 'audio/mpeg',
    'audio/mp4': 'audio/mp4', 'audio/m4a': 'audio/mp4', 'audio/x-m4a': 'audio/mp4', 'audio/mp4a-latm': 'audio/mp4',
    'audio/wav': 'audio/wav', 'audio/x-wav': 'audio/wav', 'audio/wave': 'audio/wav', 'audio/vnd.wave': 'audio/wav',
    'audio/ogg': 'audio/ogg', 'audio/oga': 'audio/ogg', 'application/ogg': 'audio/ogg',
    'audio/opus': 'audio/opus',
    'audio/flac': 'audio/flac', 'audio/x-flac': 'audio/flac',
    'audio/aac': 'audio/aac', 'audio/x-aac': 'audio/aac', 'audio/aacp': 'audio/aac',
    'audio/webm': 'audio/webm'
};
const AUDIO_EXT_MIME = {
    mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', wav: 'audio/wav',
    ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/opus', flac: 'audio/flac',
    aac: 'audio/aac', webm: 'audio/webm'
};
const IMAGE_EXT_MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' };
const VIDEO_EXT_MIME = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', ogv: 'video/ogg' };

function normalizeAudioMime(rawType) {
    if (typeof rawType !== 'string') return '';
    const base = rawType.split(';')[0].trim().toLowerCase();
    return AUDIO_MIME_ALIASES[base] || '';
}

function sniffAudioMagic(bytes) {
    if (!bytes || bytes.length < 4) return '';
    // ID3v2 tag (MP3)
    if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return 'audio/mpeg';
    // RIFF....WAVE
    if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
        && bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45) return 'audio/wav';
    // OggS
    if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) return 'audio/ogg';
    // fLaC
    if (bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43) return 'audio/flac';
    // EBML (WebM/Matroska)
    if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'audio/webm';
    // ISO BMFF (M4A/MP4)
    if (bytes.length >= 8 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return 'audio/mp4';
    // ADTS AAC sync (0xFFF1 or 0xFFF9)
    if (bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0) return 'audio/aac';
    // Raw MPEG audio frame sync (check valid version != 01 and layer != 00)
    if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0 && (bytes[1] & 0x18) !== 0x08 && (bytes[1] & 0x06) !== 0x00) return 'audio/mpeg';
    return '';
}

function sniffNonAudioMagic(bytes) {
    if (!bytes || bytes.length < 4) return false;
    // PNG, JPEG, GIF, PDF, ZIP, HTML/XML
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return true;
    if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return true;
    if (bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05)) return true;
    // Leading whitespace followed by '<' (HTML/SVG/XML)
    let i = 0;
    while (i < Math.min(bytes.length, 16) && (bytes[i] === 0x20 || bytes[i] === 0x09 || bytes[i] === 0x0a || bytes[i] === 0x0d)) i++;
    if (i < bytes.length && bytes[i] === 0x3c) return true;
    return false;
}

async function resolveAudioFile(file) {
    if (!file || typeof file.size !== 'number' || !file.size) {
        return { mime: '', error: 'Tệp âm thanh trống.' };
    }
    const name = String(file.name || '');
    const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
    const declared = normalizeAudioMime(file.type);
    const byExt = AUDIO_EXT_MIME[ext] || '';
    let head = null;
    try {
        const buf = await file.slice(0, 32).arrayBuffer();
        head = new Uint8Array(buf);
    } catch {}
    if (head && sniffNonAudioMagic(head)) {
        return { mime: '', error: 'Tệp không phải âm thanh hợp lệ (phát hiện định dạng ảnh, tài liệu hoặc HTML).' };
    }
    const sniffed = head ? sniffAudioMagic(head) : '';
    // Prefer magic-byte detection when available (fixes MP3s with empty/wrong OS MIME), else declared, else extension.
    let mime = sniffed || declared || byExt;
    if (sniffed === 'audio/aac' && (declared === 'audio/mpeg' || byExt === 'audio/mpeg')) mime = 'audio/mpeg';
    if (sniffed === 'audio/ogg' && (declared === 'audio/opus' || byExt === 'audio/opus')) mime = 'audio/opus';
    if (!mime) {
        return { mime: '', error: 'Định dạng âm thanh chưa được hỗ trợ. Hỗ trợ MP3, M4A, WAV, OGG, FLAC, OPUS, AAC, WebM.' };
    }
    if (!sniffed && head && head.length >= 16) {
        // Check if file is plain ASCII text renamed to .mp3
        let printable = 0;
        for (let i = 0; i < head.length; i++) if ((head[i] >= 0x20 && head[i] <= 0x7e) || head[i] === 0x09 || head[i] === 0x0a || head[i] === 0x0d) printable++;
        if (printable === head.length) {
            return { mime: '', error: 'Tệp có vẻ là văn bản thuần, không phải dữ liệu âm thanh.' };
        }
    }
    return { mime, sniffed: Boolean(sniffed), ext, declared };
}
const MEDIA_RECORD_LIMIT = 40 * 1024 ** 2;
const MEDIA_LIBRARY_LIMIT = 160 * 1024 ** 2;
const STUDIO_AUDIO_LIMIT = 6 * 1024 ** 2;
const mediaTypeLabels = { image:'Ảnh', audio:'Âm thanh', video:'Video' };
let mediaPicker = null;
let mediaPreviewURL = '';
let mediaPreviewId = '';
let mediaSelection = '';
let mediaFilePending = null;
let mediaRefresh = 0;
let mediaInlineHost = null;

function isMediaSurfaceActive() {
    return Boolean((mediaInlineHost && mediaInlineHost.isConnected && !mediaInlineHost.closest('.hidden,[hidden]'))
        || topModalId() === 'studio-media-modal');
}

function openMediaDB() {
    return new Promise((resolve,reject) => {
        const request = indexedDB.open('thanhxuanky_media_v1',1);
        request.onupgradeneeded = () => request.result.createObjectStore('files',{ keyPath:'id' });
        request.onsuccess = () => { request.result.onversionchange = () => request.result.close(); resolve(request.result); };
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('Kho tệp đang mở trong một tab khác.'));
    });
}

async function readMediaRecords() {
    const db = await openMediaDB();
    try {
        return await new Promise((resolve,reject) => {
            const request = db.transaction('files').objectStore('files').getAll();
            request.onsuccess = () => resolve(request.result.sort((a,b) => b.added - a.added));
            request.onerror = () => reject(request.error);
        });
    } finally { db.close(); }
}

async function changeMediaRecords(record,remove,signal) {
    const db = await openMediaDB();
    try {
        await new Promise((resolve,reject) => {
            signal?.throwIfAborted();
            const tx = db.transaction('files','readwrite');
            const store = tx.objectStore('files');
            const abort = () => { try { tx.abort(); } catch {} };
            let failure;
            signal?.addEventListener('abort',abort,{ once:true });
            tx.oncomplete = () => { signal?.removeEventListener('abort',abort); resolve(); };
            tx.onabort = () => { signal?.removeEventListener('abort',abort); reject(failure || signal?.reason || tx.error); };
            if (remove) { store.delete(remove); return; }
            const request = store.getAll();
            request.onsuccess = () => {
                const used = request.result.reduce((n,item) => n + item.file.size,0);
                if (used + record.file.size > MEDIA_LIBRARY_LIMIT) {
                    failure = new Error('Kho tệp đã đạt 160 MB. Hãy tải bản sao rồi xóa bớt tệp.');
                    tx.abort();
                    return;
                }
                store.add(record);
            };
        });
    } finally { db.close(); }
}

async function readMediaDetails(file,kind,signal,options = {}) {
    const url = URL.createObjectURL(file);
    const element = document.createElement(kind === 'image' ? 'img' : kind);
    try {
        if (kind !== 'image') element.preload = 'metadata';
        return await new Promise((resolve,reject) => {
            signal?.throwIfAborted();
            let settled = false;
            const finish = (fn, value) => {
                if (settled) return;
                settled = true;
                clearTimeout(timeout);
                signal?.removeEventListener('abort', abort);
                fn(value);
            };
            const fail = () => finish(reject, new Error('Không đọc được tệp bằng trình duyệt này.'));
            const abort = () => finish(reject, signal.reason);
            const timeout = setTimeout(fail, 12000);
            signal?.addEventListener('abort', abort, { once:true });
            element.onerror = fail;
            const loaded = () => {
                if (kind === 'image') { finish(resolve, { duration: null }); return; }
                const duration = element.duration;
                if (Number.isFinite(duration) && duration > 0) { finish(resolve, { duration }); return; }
                // Some VBR MP3 files report Infinity initially before buffering; accept when explicitly permitted & headers loaded.
                if (options.allowUnknownDuration && duration === Infinity && element.readyState >= 1) {
                    finish(resolve, { duration: null });
                    return;
                }
                fail();
            };
            if (kind === 'image') element.onload = loaded;
            else {
                element.onloadedmetadata = loaded;
                element.ondurationchange = () => {
                    if (Number.isFinite(element.duration) && element.duration > 0) finish(resolve, { duration: element.duration });
                };
            }
            element.src = url;
        });
    } finally { element.removeAttribute('src'); URL.revokeObjectURL(url); }
}

function disposeMediaPreview() {
    const preview = byId('studio-media-preview');
    preview.querySelector('audio,video')?.pause();
    preview.replaceChildren();
    if (mediaPreviewURL) URL.revokeObjectURL(mediaPreviewURL);
    mediaPreviewURL = '';
    mediaPreviewId = '';
}

function mediaRecordSummary(record) {
    const bytes = record.file.size;
    const unit = bytes < 1024 ? ['B',1] : bytes < 1024 ** 2 ? ['KB',1024] : ['MB',1024 ** 2];
    const size = new Intl.NumberFormat('vi',{ maximumFractionDigits:1 }).format(bytes / unit[1]) + ' ' + unit[0];
    const seconds = Math.floor(record.duration || 0);
    return record.duration ? size + ' · ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2,'0') : size;
}

async function renderMediaLibrary() {
    const version = ++mediaRefresh;
    const list = byId('studio-media-list');
    list.setAttribute('aria-busy','true');
    try {
        const kind = mediaPicker?.kind || byId('studio-media-kind').value;
        const query = foldText(byId('studio-media-search').value.trim());
        const allRecords = await readMediaRecords();
        const totalBytes = allRecords.reduce((sum, item) => sum + (item.file?.size || 0), 0);
        const usedMB = new Intl.NumberFormat('vi', { maximumFractionDigits: 1 }).format(totalBytes / (1024 ** 2));
        const files = allRecords.filter(item => (!kind || item.kind === kind) && foldText(item.name).includes(query));
        if (version !== mediaRefresh) return;
        const selected = files.find(item => item.id === mediaSelection) || files[0];
        const focused = list.contains(document.activeElement);
        mediaSelection = selected?.id || '';
        const rows = files.map(item => {
            const button = document.createElement('button');
            button.type = 'button';
            button.setAttribute('aria-pressed',String(item.id === mediaSelection));
            const name = document.createElement('strong');
            name.textContent = item.name;
            const detail = document.createElement('small');
            detail.textContent = mediaTypeLabels[item.kind] + ' · ' + mediaRecordSummary(item);
            button.append(name,detail);
            button.onclick = () => { mediaSelection = item.id; renderMediaLibrary(); };
            return button;
        });
        list.replaceChildren(...rows);
        if (!rows.length) {
            const empty = document.createElement('div');
            empty.className = 'studio-empty-state';
            const title = document.createElement('strong');
            title.textContent = allRecords.length ? 'Không tìm thấy tệp phù hợp' : 'Kho tệp đang trống';
            const text = document.createElement('p');
            text.textContent = allRecords.length ? 'Xóa bộ lọc để xem lại tệp đã lưu.'
                : 'Thêm ảnh bìa, âm thanh hoặc video. Tệp được lưu trên thiết bị này để bạn dùng lại trong Studio.';
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'secondary-button';
            button.textContent = allRecords.length ? 'Xóa bộ lọc' : 'Thêm tệp đầu tiên';
            button.onclick = () => {
                if (!allRecords.length) return byId('studio-media-import').click();
                byId('studio-media-search').value = '';
                if (!mediaPicker) byId('studio-media-kind').value = '';
                renderMediaLibrary();
            };
            button.hidden = Boolean(allRecords.length && mediaPicker && !query);
            empty.append(title, text, button);
            list.append(empty);
        }
        byId('studio-media-meter').value = totalBytes;
        byId('studio-media-count').textContent = `${wholeNumber.format(files.length)} tệp · Đã dùng ${usedMB} / 160 MB trên thiết bị`;
        if (focused) (rows[files.indexOf(selected)] || byId('studio-media-search')).focus({ preventScroll:true });

        const use = byId('studio-media-use'), save = byId('studio-media-download'), remove = byId('studio-media-remove');
        const useNote = byId('studio-media-use-note');
        use.hidden = !selected || !mediaPicker;
        use.disabled = Boolean(mediaPicker?.kind === 'audio' && selected?.file.size > STUDIO_AUDIO_LIMIT);
        useNote.hidden = !use.disabled;
        useNote.textContent = use.disabled ? 'Tệp vượt 6 MB. Dùng liên kết tới tệp âm thanh để xuất bản.' : '';
        use.onclick = () => {
            if (!selected || !mediaPicker || use.disabled) return;
            const input = mediaPicker.input;
            const safeType = selected.mime || (selected.kind === 'audio' ? normalizeAudioMime(selected.file.type) || AUDIO_EXT_MIME[selected.name.split('.').pop().toLowerCase()] || 'audio/mpeg' : selected.file.type || '');
            const wrapped = new File([selected.file], selected.name || 'media', { type: safeType });
            const transfer = new DataTransfer();
            transfer.items.add(wrapped);
            closeModal('studio-media-modal');
            input.files = transfer.files;
            input.dispatchEvent(new Event('change',{ bubbles:true }));
        };
        save.hidden = remove.hidden = !selected;
        save.onclick = () => { if (selected) downloadBlob(selected.file,selected.name); };
        remove.onclick = async () => {
            if (!selected || !await showConfirm('Xóa tệp khỏi kho trên thiết bị?',selected.name)) return;
            try { await changeMediaRecords(null,selected.id); await renderMediaLibrary(); }
            catch { byId('studio-media-status').textContent = 'Chưa xóa được tệp.'; }
        };
        const title = byId('studio-media-selection-title'), meta = byId('studio-media-selection-meta');
        title.textContent = selected?.name || 'Nghe và xem trước';
        meta.hidden = !selected;
        meta.textContent = selected ? mediaTypeLabels[selected.kind] + ' · ' + mediaRecordSummary(selected) : '';
        if (selected?.id === mediaPreviewId) return;
        disposeMediaPreview();
        const preview = byId('studio-media-preview');
        if (selected) {
            mediaPreviewId = selected.id;
            mediaPreviewURL = URL.createObjectURL(selected.file);
            const player = document.createElement(selected.kind === 'image' ? 'img' : selected.kind);
            player.src = mediaPreviewURL;
            if (selected.kind === 'image') player.alt = selected.name;
            else { player.preload = 'metadata'; player.controls = true; player.title = selected.name; }
            preview.append(player);
        } else preview.textContent = query ? 'Không có tệp khớp tên đã nhập.' : 'Chọn một tệp để xem trước.';
    } catch {
        if (version === mediaRefresh) byId('studio-media-status').textContent = 'Chưa mở được kho tệp trên thiết bị.';
    } finally { if (version === mediaRefresh) list.removeAttribute('aria-busy'); }
}

function unmountStudioMediaInline() {
    const modal = byId('studio-media-modal');
    const win = document.querySelector('.studio-media-window');
    if (modal && win && win.parentElement !== modal) {
        win.classList.remove('is-inline-pane');
        modal.append(win);
    }
    mediaInlineHost = null;
}

function mountStudioMediaInline(hostEl) {
    if (!hostEl) return;
    if (byId('studio-media-modal')?.classList.contains('open')) {
        closeModal('studio-media-modal');
    }
    closeStudioMusicPreviews();
    mediaPicker = null;
    mediaInlineHost = hostEl;
    const win = document.querySelector('.studio-media-window');
    if (!win) return;
    win.classList.add('is-inline-pane');
    if (win.parentElement !== hostEl) hostEl.append(win);
    byId('studio-media-kind').disabled = false;
    byId('studio-media-destination').hidden = true;
    byId('studio-media-scope').textContent = 'Kho lưu trữ phương tiện trên thiết bị này (IndexedDB · tối đa 160 MB). Kéo thả ảnh bìa, bản thu MP3/WAV/OGG hoặc video để nghe thử, kiểm tra dung lượng và tái sử dụng trong các chương.';
    const audioAccept = [...MEDIA_MIME.audio, '.mp3','.m4a','.mp4','.wav','.ogg','.oga','.flac','.opus','.aac','.webm'];
    byId('studio-media-file').accept = [...MEDIA_MIME.image, ...audioAccept, ...MEDIA_MIME.video].join(',');
    renderMediaLibrary();
}
globalThis.mountStudioMediaInline = mountStudioMediaInline;
globalThis.unmountStudioMediaInline = unmountStudioMediaInline;

function openStudioMedia(kind = '',inputId = '') {
    if (!inputId && typeof globalThis.isStudioOSActive === 'function' && globalThis.isStudioOSActive()) {
        const mode = typeof globalThis.getStudioOSMode === 'function' ? globalThis.getStudioOSMode() : 'local';
        globalThis.navigateStudioOS('media', { forceLocal: mode === 'local' });
        if (kind) {
            byId('studio-media-kind').value = kind;
            renderMediaLibrary();
        }
        return;
    }
    unmountStudioMediaInline();
    closeStudioMusicPreviews();
    mediaPicker = inputId ? { kind,input:byId(inputId) } : null;
    mediaSelection = '';
    byId('studio-media-kind').value = kind;
    byId('studio-media-kind').disabled = Boolean(mediaPicker);
    byId('studio-media-search').value = '';
    byId('studio-media-status').textContent = '';
    byId('studio-media-scope').textContent = mediaPicker?.kind === 'audio'
        ? 'Kho lưu tệp trên thiết bị. Bạn có thể nghe và gắn âm thanh tối đa 6 MB.'
        : 'Tệp lưu trên thiết bị này. Thêm tệp, xem trước hoặc tải bản sao.';
    const chapter = inputId === 'tx-chap-audio';
    const cue = inputId.startsWith('tx-cue-file-');
    const destination = byId('studio-media-destination');
    const target = chapter ? 'chương' : cue ? 'phân đoạn' : kind === 'image' ? 'ảnh bìa' : 'mục đang chọn';
    const chapterTitle = byId('chap-title').value.trim();
    destination.hidden = !mediaPicker;
    destination.textContent = (chapter || cue) && chapterTitle ? `Chương đích · “${chapterTitle}”` : `Đang chọn tệp cho ${target}`;
    byId('studio-media-use').textContent = chapter ? 'Gắn vào chương' : cue ? 'Gắn vào phân đoạn' : kind === 'image' ? 'Dùng làm ảnh bìa' : 'Dùng tệp';
    const audioAccept = [...MEDIA_MIME.audio, '.mp3','.m4a','.mp4','.wav','.ogg','.oga','.flac','.opus','.aac','.webm'];
    byId('studio-media-file').accept = (mediaPicker ? (kind === 'audio' ? audioAccept : MEDIA_MIME[kind]) : [...MEDIA_MIME.image, ...audioAccept, ...MEDIA_MIME.video]).join(',');
    openModal('studio-media-modal');
    renderMediaLibrary();
}

function closeStudioMedia() {
    mediaFilePending?.abort();
    mediaPicker = null;
    mediaRefresh++;
    disposeMediaPreview();
    if (typeof globalThis.restoreInlineMediaIfNeeded === 'function') {
        setTimeout(() => globalThis.restoreInlineMediaIfNeeded(), 0);
    }
}

function initStudioMedia() {
    const input = byId('studio-media-file'), status = byId('studio-media-status');
    const drop = byId('studio-media-drop'), cancel = byId('studio-media-cancel');
    async function importFile(file) {
        if (!file || mediaFilePending) return;
        const ext = (file.name || '').includes('.') ? file.name.split('.').pop().toLowerCase() : '';
        const baseType = (file.type || '').split(';')[0].trim().toLowerCase();
        let kind = '';
        let resolvedMime = baseType;
        if (MEDIA_MIME.image.includes(baseType) || IMAGE_EXT_MIME[ext]) {
            kind = 'image'; resolvedMime = MEDIA_MIME.image.includes(baseType) ? baseType : IMAGE_EXT_MIME[ext];
        } else if (normalizeAudioMime(file.type) || AUDIO_EXT_MIME[ext]) {
            kind = 'audio';
            const checked = await resolveAudioFile(file);
            if (!checked.mime) { status.textContent = checked.error; return; }
            resolvedMime = checked.mime;
        } else if (MEDIA_MIME.video.includes(baseType) || VIDEO_EXT_MIME[ext]) {
            kind = 'video'; resolvedMime = MEDIA_MIME.video.includes(baseType) ? baseType : VIDEO_EXT_MIME[ext];
        } else {
            const probe = await resolveAudioFile(file);
            if (probe.sniffed && probe.mime) { kind = 'audio'; resolvedMime = probe.mime; }
        }
        if (!kind || !file.size || file.size > MEDIA_RECORD_LIMIT) {
            status.textContent = 'Chọn ảnh, âm thanh hoặc video được hỗ trợ, tối đa 40 MB.';
            return;
        }
        if (mediaPicker && kind !== mediaPicker.kind) { status.textContent = 'Tệp này không phù hợp với mục đang chọn.'; return; }
        const pending = mediaFilePending = new AbortController();
        cancel.hidden = false;
        status.textContent = 'Đang kiểm tra và lưu trên thiết bị…';
        try {
            const normalizedFile = file.type === resolvedMime ? file : new File([file], file.name, { type: resolvedMime });
            const details = await readMediaDetails(normalizedFile, kind, pending.signal, { allowUnknownDuration: kind === 'audio' });
            const record = { id:newId('media'), name:file.name, kind, mime:resolvedMime, file:normalizedFile, added:Date.now(), ...details };
            await changeMediaRecords(record,null,pending.signal);
            if (!isMediaSurfaceActive()) return;
            mediaSelection = record.id;
            byId('studio-media-kind').value = kind;
            byId('studio-media-search').value = '';
            status.textContent = 'Đã lưu tệp trên thiết bị.';
            await renderMediaLibrary();
        } catch (error) {
            if (isMediaSurfaceActive()) {
                status.textContent = pending.signal.aborted ? 'Đã hủy lưu tệp.' : error?.message || 'Chưa lưu được tệp. Hãy thử lại.';
            }
        } finally { if (mediaFilePending === pending) { mediaFilePending = null; cancel.hidden = true; } }
    }
    byId('studio-media-kind').addEventListener('change',renderMediaLibrary);
    byId('studio-media-search').addEventListener('input',renderMediaLibrary);
    byId('studio-media-import').addEventListener('click',() => input.click());
    cancel.addEventListener('click',() => mediaFilePending?.abort());
    input.addEventListener('change',() => { const file = input.files?.[0]; input.value = ''; importFile(file); });
    drop.addEventListener('dragover', event => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        drop.dataset.dragging = 'true';
    });
    drop.addEventListener('dragleave', event => { if (!drop.contains(event.relatedTarget)) delete drop.dataset.dragging; });
    drop.addEventListener('drop', event => {
        event.preventDefault();
        delete drop.dataset.dragging;
        importFile(event.dataTransfer.files?.[0]);
    });
}
