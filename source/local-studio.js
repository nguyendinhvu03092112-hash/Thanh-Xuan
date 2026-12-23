const ATELIER_KEY = 'thanhxuanky_atelier_v1';
const ATELIER_FORMAT = 'thanh-xuan-ky-atelier';
const ATELIER_IMAGE = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;
const ATELIER_PANES = { manage:'atelier-manage', draft:'atelier-draft', chapter:'atelier-chapter-tools',
    work:'atelier-work', sync:'atelier-sync', backup:'atelier-backup-tools' };
let atelierDraft, atelierTimer, atelierPending = false, atelierSaving = false;
let atelierQueue = Promise.resolve(true);
let atelierRecords = [];
let atelierManuscriptReview = null;
let atelierManuscriptRead = 0;

function atelierMetadata(value = {}) {
    const limits = { workTitle:180,author:120,genre:120,status:120,parent:160,part:150,note:12000,
        soundtrackTitle:180,soundtrackUrl:4000 };
    const entries = Object.entries(limits).map(([key,limit]) => [key,String(value[key] ?? '').slice(0,limit)]);
    return { ...Object.fromEntries(entries),
        kind: ['normal','special','extra'].includes(value.kind) ? value.kind : 'normal',
        date: /^\d{4}-\d{2}-\d{2}$/.test(value.date || '') ? value.date : '',
        number: /^\d{1,7}$/.test(value.number ?? '') ? String(value.number) : '',
        cues: Array.isArray(value.cues) ? value.cues.filter(cue => cue && typeof cue === 'object').map(cue => ({
            id: String(cue.id || newId('cue')).slice(0,120), title: String(cue.title || '').slice(0,180),
            anchor: String(cue.anchor || '').slice(0,600), url: String(cue.url || '').slice(0,4000),
            mode: cue.mode === 'manual' ? 'manual' : 'auto',
            volume: Math.max(0,Math.min(1,Number(cue.volume ?? .65) || 0)),
            start: Math.max(0,Number(cue.start) || 0), duration: Math.max(0,Number(cue.duration) || 0),
            ...(txAudioData(cue.upload) ? { upload:cue.upload } : {})
        })) : [],
        ...(txAudioData(value.uploadedAudio) ? { uploadedAudio:value.uploadedAudio } : {})
    };
}

function setAtelierPane(pane) {
    if (!Object.hasOwn(ATELIER_PANES,pane)) return;
    const order = Object.keys(ATELIER_PANES);
    const old = order.find(key => !byId(ATELIER_PANES[key]).hidden);
    for (const [key,id] of Object.entries(ATELIER_PANES)) {
        if (key !== pane && typeof cancelEditorialAccent === 'function') cancelEditorialAccent(byId(id));
        byId(id).hidden = key !== pane;
    }
    if (old !== pane && typeof playEditorialAccent === 'function') {
        playEditorialAccent(byId(ATELIER_PANES[pane]), 'reveal', order.indexOf(pane) >= order.indexOf(old) ? 1 : -1);
    }
    for (const tab of document.querySelectorAll('[data-atelier-tab]')) {
        tab.setAttribute('aria-pressed',String(tab.dataset.atelierTab === pane));
    }
    if (pane !== 'chapter') stopAtelierAudio();
}

function stopAtelierAudio() {
    const box = byId('atelier-audio');
    stopSoundtrackPlayer(box);
    for (const button of document.querySelectorAll('#atelier-preview-track,[data-atelier-play-cue]')) {
        button.setAttribute('aria-expanded','false');
    }
}

function previewAtelierAudio(title,url,upload,button,range) {
    const expanded = button.getAttribute('aria-expanded') === 'true';
    stopAtelierAudio();
    if (expanded) return;
    const input = txAudioData(upload) ? new URL(upload) : soundtrackURL(url);
    const source = input && (txAudioData(upload) ? { provider:'audio' } : describeSoundtrack(input));
    if (!source) { showToast('Chọn một nguồn nhạc có thể phát.','warning'); return; }
    const box = byId('atelier-audio');
    if (!toggleSoundtrackPlayer(button,box,{ title:title || 'Nghe thử',url:input,source,previewGain:range?.volume })) return;
    const audio = box.querySelector('audio');
    if (!audio || !range) return;
    audio.addEventListener('loadedmetadata',() => {
        if (range.start) audio.currentTime = Math.min(range.start,audio.duration || range.start);
    },{ once:true });
    if (range.duration > 0) audio.addEventListener('timeupdate',() => {
        if (audio.currentTime >= range.start + range.duration) stopAtelierAudio();
    });
}

function drawAtelierCues() {
    const list = byId('atelier-cues');
    list.innerHTML = atelierDraft.meta.cues.map((cue,index) => `<details class="atelier-cue" data-cue-index="${index}">
      <summary>${escapeHTML(cue.title || 'Mốc ' + (index+1))}</summary>
      <label>Câu neo nguyên văn<textarea data-cue-field="anchor" rows="2" maxlength="600">${escapeHTML(cue.anchor)}</textarea></label>
      <label>Tên nhạc<input data-cue-field="title" maxlength="180" value="${escapeHTML(cue.title)}"></label>
      <label>Liên kết nhạc<input data-cue-field="url" type="url" value="${escapeHTML(cue.url)}"></label>
      <div class="atelier-pair"><label>Bắt đầu (giây)<input data-cue-field="start" type="number" min="0" step=".1" value="${cue.start}"></label>
      <label>Phát (giây)<input data-cue-field="duration" type="number" min="0" step=".1" value="${cue.duration}"></label></div>
      <label>Cách phát khi đọc<select data-cue-field="mode"><option value="auto"${cue.mode === 'auto' ? ' selected' : ''}>Theo đoạn văn</option><option value="manual"${cue.mode === 'manual' ? ' selected' : ''}>Bấm để phát</option></select></label>
      <label>Âm lượng<input data-cue-field="volume" type="range" min="0" max="1" step=".05" value="${cue.volume}"></label>
      <div class="atelier-cue-actions"><button type="button" data-atelier-play-cue aria-expanded="false" class="text-action">Nghe thử</button>
      <button type="button" data-atelier-remove-cue class="text-action">Bỏ mốc</button></div>
      <p class="atelier-info" data-cue-status>${cue.anchor && !atelierDraft.body.includes(cue.anchor) ? 'Câu neo chưa có trong bản nháp.' : ''}</p>
      </details>`).join('');
}

function atelierSnapshot(record) {
    return { title: record.title, body: record.body, formats: txValidFormats(record.formats,record.body), image: record.image,
        storyId: record.storyId, chapterId: record.chapterId, type: record.type === 'work' ? 'work' : 'chapter',
        archived: Boolean(record.archived), meta: atelierMetadata(record.meta || {}) };
}

function newAtelierDraft(fields = {}) {
    return { id: newId('draft'), title: '', body: '', formats: [], image: '', storyId: '', chapterId: '',
        type:'chapter', archived:false, meta:atelierMetadata(), revision: 0, updated: Date.now(), versions: [], ...fields };
}

function validateAtelierBackup(value) {
    if (value?.format !== ATELIER_FORMAT || ![1,2].includes(value.version) || !Array.isArray(value.drafts))
        throw Error('Tệp sao lưu Studio không hợp lệ.');
    const ids = new Set();
    function clean(record) {
        if (!record || typeof record.title !== 'string' || record.title.length > 180 ||
            typeof record.body !== 'string' || record.body.length > 300000 ||
            (record.image && (typeof record.image !== 'string' || record.image.length > 2800000 ||
             !ATELIER_IMAGE.test(record.image)))) throw Error('Bản nháp hoặc ảnh tham chiếu không hợp lệ.');
        return atelierSnapshot({ ...record, image:record.image || '', storyId:String(record.storyId || '').slice(0,160),
            chapterId:String(record.chapterId || '').slice(0,160) });
    }
    return value.drafts.map(record => {
        if (typeof record?.id !== 'string' || !/^[\w-]{1,120}$/.test(record.id) || ids.has(record.id) ||
            !Array.isArray(record.versions) || record.versions.length > 8) throw Error('Lịch sử bản nháp không hợp lệ.');
        ids.add(record.id);
        return newAtelierDraft({ ...clean(record), id: record.id, updated: Number(record.updated) || Date.now(),
            versions: record.versions.map(version => ({ ...clean(version), at: Number(version.at) || Date.now() })) });
    });
}

async function updateAtelierWorkspace(update) {
    let db;
    try { db = await openStorageDB(); }
    catch {
        const records = readLocal(ATELIER_KEY, []);
        const next = update(records);
        if (!writeLocal(ATELIER_KEY, next)) throw Error('Không thể lưu trên trình duyệt này.');
        return next;
    }
    try {
        return await new Promise((resolve,reject) => {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            const store = tx.objectStore(IDB_STORE), read = store.get(ATELIER_KEY);
            let next, failure;
            read.onsuccess = () => {
                try {
                    next = update(read.result ?? readLocal(ATELIER_KEY, []));
                    store.put(next, ATELIER_KEY);
                } catch (error) { failure = error; tx.abort(); }
            };
            tx.oncomplete = () => resolve(next);
            tx.onabort = () => reject(failure || tx.error || Error('Không thể lưu bản nháp.'));
        });
    } finally { db.close(); }
}

function drawAtelierIndex(records) {
    atelierRecords = records;
    const query = foldText(byId('atelier-search').value.trim()), includeArchive = byId('atelier-show-archive').checked;
    const items = records.filter(row => (includeArchive || !row.archived) && (!query ||
        foldText([row.title,row.meta?.author,row.meta?.workTitle].filter(Boolean).join(' ')).includes(query)))
        .sort((a,b) => b.updated - a.updated);
    byId('atelier-drafts').replaceChildren(...items.map(record => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.draftId = record.id;
        button.setAttribute('aria-pressed', String(record.id === atelierDraft?.id));
        button.textContent = (record.title || 'Bản nháp chưa đặt tên') + (record.archived ? ' · Đã lưu trữ' : '');
        return button;
    }));
    const works = records.filter(row => row.type === 'work');
    const parent = byId('atelier-local-work'), id = atelierDraft?.meta?.parent || '';
    parent.replaceChildren(new Option('Chưa gắn tác phẩm nháp',''),...works.map(row =>
        new Option(row.title || 'Tác phẩm chưa đặt tên',row.id)));
    if (id && !works.some(row => row.id === id)) parent.add(new Option('Tác phẩm chưa có trên thiết bị',id));
    parent.value = id;
}

function drawAtelierDetail() {
    const source = storyById(atelierDraft.storyId);
    const image = byId('atelier-image-preview'), url = atelierDraft.image || source?.coverImage;
    image.hidden = !url;
    if (url) image.src = url;
    else image.removeAttribute('src');
    byId('atelier-image-clear').hidden = !atelierDraft.image;
    byId('atelier-track-clear').hidden = !atelierDraft.meta.uploadedAudio;
    byId('atelier-linked-work').textContent = source ? 'Tác phẩm nguồn · ' + source.title : '';
    const work = atelierDraft.type === 'work';
    byId('atelier-title-label').textContent = work ? 'Nhan đề tác phẩm' : 'Tên bản nháp';
    byId('atelier-body-label').textContent = work ? 'Giới thiệu tác phẩm' : 'Nội dung bản nháp';
    byId('atelier-body').placeholder = work ? 'Viết giới thiệu tác phẩm…' : 'Bắt đầu viết…';
    byId('atelier-archive').textContent = atelierDraft.archived ? 'Đưa bản nháp về danh sách' : 'Lưu trữ bản nháp';
    byId('atelier-chapter-fields').hidden = work;
    byId('atelier-chapter-source').textContent = work ? 'Đang biên tập hồ sơ tác phẩm.'
        : source ? 'Chương nguồn · ' + source.title : 'Chương mới';
    for (const field of document.querySelectorAll('[data-atelier-meta]')) field.value = atelierDraft.meta[field.dataset.atelierMeta];
    drawAtelierCues();
    byId('atelier-history').replaceChildren(...atelierDraft.versions.map((version,index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'text-action';
        button.dataset.restoreVersion = index;
        button.textContent = new Date(version.at).toLocaleString('vi-VN');
        return button;
    }));
}

function setAtelierDraft(record) {
    stopAtelierAudio();
    atelierDraft = { ...structuredClone(record), ...atelierSnapshot(record) };
    atelierPending = false;
    byId('atelier-name').value = record.title;
    byId('atelier-body').value = record.body;
    drawAtelierDetail();
    setAtelierPreview(false);
    byId('atelier-status').textContent = record.revision ? 'Đã lưu trên thiết bị' : 'Bản nháp mới';
}

function setAtelierPreview(preview) {
    const panel = byId('atelier-proof'), control = byId('atelier-preview');
    panel.hidden = !preview;
    byId('atelier-body').hidden = preview;
    control.setAttribute('aria-pressed', String(preview));
    control.textContent = preview ? 'Tiếp tục viết' : 'Xem trước';
    if (!preview) return;
    const text = atelierDraft.body;
    const meta = atelierDraft.meta, work = atelierDraft.type === 'work';
    const caption = work ? [meta.author,meta.genre,meta.status] :
        [meta.workTitle || storyById(atelierDraft.storyId)?.title,
            meta.kind === 'special' ? 'Chương đặc biệt' : meta.kind === 'extra' ? 'Ngoại truyện' : null,meta.part];
    const proseHTML = typeof globalThis.renderLiteraryProseHTML === 'function'
        ? globalThis.renderLiteraryProseHTML(text, { formats: atelierDraft.formats, dropCap: !work })
        : escapeHTML(text);
    panel.innerHTML = '<header class="atelier-proof-head"><p class="atelier-info">' + escapeHTML(caption.filter(Boolean).join(' · ')) +
        '</p><h3>' + escapeHTML(atelierDraft.title || 'Bản nháp') + '</h3></header><div class="atelier-proof-prose reader-body">' +
        proseHTML + '</div>' + (work || !meta.note ? '' : '<p class="atelier-proof-note">' + escapeHTML(meta.note) + '</p>');
    if (typeof globalThis.finalizeLiteraryProseDOM === 'function') {
        globalThis.finalizeLiteraryProseDOM(panel.querySelector('.atelier-proof-prose'));
    }
}

function markAtelier() {
    atelierPending = true;
    byId('atelier-status').textContent = 'Đang chờ lưu…';
    clearTimeout(atelierTimer);
    atelierTimer = setTimeout(flushAtelier,420);
}

function flushAtelier() {
    clearTimeout(atelierTimer);
    atelierQueue = atelierQueue.then(async () => {
        if (!atelierPending || !atelierDraft) return true;
        atelierPending = false;
        atelierSaving = true;
        const draft = atelierDraft, save = structuredClone(draft);
        let written;
        try {
            const records = await updateAtelierWorkspace(existing => {
                const current = existing.find(record => record.id === save.id);
                const conflict = (current?.revision || 0) !== save.revision;
                written = { ...save, id: conflict ? newId('draft') : save.id,
                    revision: conflict ? 1 : save.revision + 1, updated: Date.now(),
                    title: conflict ? (save.title || 'Bản nháp').slice(0,155) + ' (bản khôi phục)' : save.title };
                return [...existing.filter(record => record.id !== written.id),written];
            });
            Object.assign(draft,{ id: written.id, revision: written.revision });
            if (save.title !== written.title && draft.title === save.title) {
                draft.title = byId('atelier-name').value = written.title;
            }
            drawAtelierIndex(records);
            if (!atelierPending) byId('atelier-status').textContent = 'Đã lưu trên thiết bị';
            return true;
        } catch {
            atelierPending = true;
            byId('atelier-status').textContent = 'Chưa lưu được. Hãy thử lưu lại hoặc tải bản sao lưu.';
            return false;
        } finally { atelierSaving = false; }
    });
    return atelierQueue;
}

function atelierChapters() {
    const story = storyById(byId('atelier-story').value);
    byId('atelier-chapter').replaceChildren(...(story?.chapters || []).map(chapter => new Option(chapter.title,chapter.id)));
    byId('atelier-source-notice').textContent = story ? story.chapters.length + ' chương và bài · Thư viện nguồn' : 'Chưa có tác phẩm nguồn.';
}

async function openLocalStudio(storyId) {
    /* TXK_ADMIN_GUARD: Strict Admin-Only Studio Lock */
    if (typeof globalThis.isAdminUser === "function" && !globalThis.isAdminUser()) {
      if (typeof globalThis.showToast === "function") globalThis.showToast("Studio chỉ dành cho Quản trị viên đã đăng nhập.", "warning");
      return;
    }
    const opening = topModalId() !== 'local-studio-modal';
    if (opening) openModal('local-studio-modal');
    byId('atelier-connected').hidden = !SITE_LIBRARY_API || Boolean(privateLibrary) || !navigator.onLine;
    byId('atelier-sync-info').textContent = byId('atelier-connected').hidden
        ? 'Bản nháp lưu tại thiết bị. Xuất bản cần bản Web có kết nối và quyền quản trị.'
        : 'Studio xuất bản dùng tài khoản quản trị. Bản nháp trên thiết bị được lưu riêng.';
    const select = byId('atelier-story');
    select.replaceChildren(...stories.map(story => new Option(story.title,story.id)));
    if (storyById(storyId)) select.value = storyId;
    atelierChapters();
    if (atelierDraft) {
        drawAtelierIndex(await idbGet(ATELIER_KEY) || []);
        return;
    }
    const controls = byId('local-studio-modal').querySelector('.atelier-grid');
    controls.inert = true;
    try {
        const rows = await idbGet(ATELIER_KEY) || [];
        if (atelierDraft) return;
        setAtelierDraft([...rows].sort((a,b) => b.updated-a.updated)[0] || newAtelierDraft());
        drawAtelierIndex(rows);
    } finally { controls.inert = false; }
}

async function importAtelier(file) {
    if (!file || !await flushAtelier()) return;
    try {
        if (file.size > 30*1024*1024) throw Error('Tệp vượt giới hạn 30 MB.');
        if (/\.json$/i.test(file.name)) {
            const incoming = validateAtelierBackup(JSON.parse((await file.text()).replace(/^\uFEFF/, '')));
            let restored;
            const rows = await updateAtelierWorkspace(existing => {
                const byId = new Map(existing.map(draft => [draft.id,draft]));
                restored = incoming.map(draft => {
                    const match = byId.get(draft.id);
                    if (!match) return draft;
                    if (JSON.stringify(atelierSnapshot(draft)) === JSON.stringify(atelierSnapshot(match)) &&
                        JSON.stringify(draft.versions) === JSON.stringify(match.versions)) return match;
                    return { ...draft, id: newId('draft'), title: (draft.title || 'Bản nháp').slice(0,155) + ' (bản nhập)' };
                });
                const remapped = new Map(incoming.map((draft,index) => [draft.id,restored[index].id]));
                restored = restored.map(draft => {
                    if (byId.get(draft.id) === draft) return draft;
                    const parent = remapped.get(draft.meta.parent) || draft.meta.parent;
                    const versions = draft.versions.map(version => ({ ...version,
                        meta:{ ...version.meta,parent:remapped.get(version.meta.parent) || version.meta.parent } }));
                    return { ...draft,meta:{ ...draft.meta,parent },versions };
                });
                for (const draft of restored) byId.set(draft.id,draft);
                return [...byId.values()];
            });
            if (restored.length) setAtelierDraft(restored[0]);
            drawAtelierIndex(rows);
            byId('atelier-status').textContent = 'Đã nhập bản sao lưu';
            return;
        }
        let body = '', formats = [];
        if (/\.docx$/i.test(file.name)) {
            for (const paragraph of await txDocxFormats(await file.arrayBuffer())) {
                const start = body.length;
                formats.push(...paragraph.formats.map(range => ({ ...range,start:range.start+start,end:range.end+start })));
                body += paragraph.text + '\n';
            }
        } else if (/\.txt$/i.test(file.name)) body = (await file.text()).replace(/^\uFEFF/, '').replace(/\r\n?/g,'\n');
        else throw Error('Chọn tệp Word .docx, văn bản .txt hoặc sao lưu .json.');
        if (body.length > 300000) throw Error('Văn bản vượt 300.000 ký tự.');
        setAtelierDraft(newAtelierDraft({ title: file.name.replace(/\.[^.]+$/,'').slice(0,180),body,formats }));
        markAtelier();
        await flushAtelier();
    } catch (error) { showToast(error.message || 'Không thể đọc tài liệu.', 'warning'); }
}

async function restoreAtelierFormats(file) {
    const draft = atelierDraft;
    if (!file || !draft || !/\.docx$/i.test(file.name)) return;
    try {
        const paragraphs = await txDocxFormats(await file.arrayBuffer());
        if (draft !== atelierDraft) return;
        const probe = { content:draft.body };
        txAttachFormats([probe],paragraphs);
        let offset = 0;
        if (!probe.formats.length && paragraphs.map(row => row.text).join('\n') === draft.body.trimEnd()) {
            probe.formats = paragraphs.flatMap(row => {
                const start = offset;
                offset += row.text.length + 1;
                return row.formats.map(range => ({ ...range,start:start+range.start,end:start+range.end }));
            });
        }
        const current = txValidFormats(draft.formats,draft.body), known = new Set(current.map(range => JSON.stringify(range)));
        const restored = txValidFormats(probe.formats,draft.body).filter(range => !known.has(JSON.stringify(range)));
        if (!restored.length) { showToast('Chưa tìm thấy định dạng mới ở đoạn trùng nguyên văn.'); return; }
        draft.formats = [...current,...restored];
        if (!byId('atelier-proof').hidden) setAtelierPreview(true);
        markAtelier();
        showToast('Đã khôi phục ' + restored.length + ' vùng định dạng.','success');
    } catch { showToast('Không đọc được định dạng trong tệp Word.','warning'); }
}

async function reviewAtelierManuscript(file) {
    if (!file) return;
    const sequence = ++atelierManuscriptRead;
    const panel = byId('atelier-split-review'), status = byId('atelier-split-status');
    const title = byId('atelier-split-title'), list = byId('atelier-split-list'), save = byId('atelier-split-save');
    atelierManuscriptReview = null;
    panel.hidden = false;
    title.textContent = file.name;
    status.textContent = 'Đang đọc bố cục và định dạng Word…';
    list.replaceChildren();
    save.disabled = true;
    try {
        if (!/\.docx$/iu.test(file.name) || file.size > 30 * 1024 * 1024) throw Error('Chọn tệp Word .docx không vượt 30 MB.');
        const source = await readManuscriptFile(file);
        if (sequence !== atelierManuscriptRead) return;
        if (!source.text.trim()) throw Error('Không tìm thấy văn bản trong tệp Word.');
        const result = analyzeManuscript(source.text,file.name,source.hints);
        const chapters = result.chapters.filter(chapter => chapter.selected && chapter.content.trim());
        if (!chapters.length) throw Error('Không nhận diện được chương có nội dung.');
        if (chapters.some(chapter => chapter.title.length > 180 || chapter.content.length > 300000)) {
            throw Error('Có chương vượt giới hạn nhan đề hoặc nội dung của bản nháp.');
        }
        const name = (result.title || file.name.replace(/\.docx$/iu,'')).slice(0,180);
        atelierManuscriptReview = { name, author:result.author, chapters };
        title.textContent = name;
        status.textContent = `${wholeNumber.format(chapters.length)} chương có nội dung` +
            (source.hints.txFormatWarning ? ' · Đọc được định dạng Word cơ bản.' : '.');
        list.replaceChildren(...chapters.map(chapter => {
            const row = document.createElement('li');
            const heading = document.createElement('strong');
            heading.textContent = chapter.title;
            const details = document.createElement('span');
            details.textContent = [chapterLabel(chapter),chapter.part,
                `${wholeNumber.format(chapter.formats?.length || 0)} vùng định dạng`].filter(Boolean).join(' · ');
            row.append(heading,details);
            return row;
        }));
        save.disabled = false;
    } catch (error) {
        if (sequence === atelierManuscriptRead) status.textContent = error.message || 'Chưa đọc được bản thảo Word.';
    }
}

async function saveAtelierManuscript() {
    const review = atelierManuscriptReview;
    const save = byId('atelier-split-save'), cancel = byId('atelier-split-cancel'), chooser = byId('atelier-split-trigger');
    if (!review || save.disabled) return;
    save.disabled = cancel.disabled = chooser.disabled = true;
    try {
        if (!await flushAtelier()) throw Error('Chưa lưu được bản nháp hiện tại. Hãy thử lại.');
        byId('atelier-split-status').textContent = 'Đang lưu các chương trên thiết bị…';
        const now = Date.now();
        const work = newAtelierDraft({ type:'work',title:review.name,updated:now,
            meta:atelierMetadata({ author:review.author }) });
        const chapters = review.chapters.map((chapter,index) => newAtelierDraft({
            title:chapter.title,body:chapter.content,formats:txValidFormats(chapter.formats,chapter.content),updated:now-index-1,
            meta:atelierMetadata({ parent:work.id,workTitle:work.title,author:review.author,
                part:chapter.part,kind:chapter.chapterKind,number:chapter.sourceNumber ?? chapter.number })
        }));
        const rows = await updateAtelierWorkspace(existing => [...existing,work,...chapters]);
        if (review !== atelierManuscriptReview) return;
        atelierManuscriptReview = null;
        byId('atelier-split-review').hidden = true;
        setAtelierDraft(chapters[0]);
        drawAtelierIndex(rows);
        byId('atelier-status').textContent = `Đã lưu ${wholeNumber.format(chapters.length)} chương trên thiết bị`;
    } catch (error) {
        if (review === atelierManuscriptReview) byId('atelier-split-status').textContent = error.message || 'Chưa lưu được các chương.';
    } finally {
        cancel.disabled = chooser.disabled = false;
        if (review === atelierManuscriptReview) save.disabled = false;
    }
}

function initLocalStudio() {
    const body = byId('atelier-body'), title = byId('atelier-name');
    const size = byId('atelier-size');
    function updateEditorSize(value) {
        size.value = Math.max(16,Math.min(28,Number(value) || 20));
        byId('local-studio-modal').style.setProperty('--atelier-type',size.value+'px');
        byId('atelier-size-value').textContent = size.value+' px';
    }
    updateEditorSize(readLocal('txk_atelier_font',20));
    size.oninput = () => {
        updateEditorSize(size.value);
        writeLocal('txk_atelier_font',Number(size.value));
    };
    for (const tab of document.querySelectorAll('[data-atelier-tab]')) tab.onclick = () => {
        setAtelierPane(tab.dataset.atelierTab);
        if (innerWidth <= 850 && tab.dataset.atelierTab !== 'draft') {
            byId(ATELIER_PANES[tab.dataset.atelierTab]).scrollIntoView({ block:'nearest',behavior:motionPreference.matches?'instant':'smooth' });
        }
    };
    byId('atelier-search').oninput = byId('atelier-show-archive').onchange = () => drawAtelierIndex(atelierRecords);
    byId('atelier-archive').onclick = () => {
        atelierDraft.archived = !atelierDraft.archived;
        byId('atelier-archive').textContent = atelierDraft.archived ? 'Đưa bản nháp về danh sách' : 'Lưu trữ bản nháp';
        markAtelier();
    };
    byId('atelier-new').onclick = async () => {
        if (!await flushAtelier()) return;
        setAtelierDraft(newAtelierDraft());
        setAtelierPane('draft');
        title.focus();
        markAtelier();
    };
    byId('atelier-new-work').onclick = async () => {
        if (!await flushAtelier()) return;
        setAtelierDraft(newAtelierDraft({ type:'work' }));
        title.focus({ preventScroll:true });
        markAtelier();
    };
    byId('atelier-save').onclick = () => { if (atelierDraft) { markAtelier(); flushAtelier(); } };
    byId('atelier-drafts').onclick = async event => {
        const id = event.target.closest('[data-draft-id]')?.dataset.draftId;
        if (!id || id === atelierDraft?.id || !await flushAtelier()) return;
        const rows = await idbGet(ATELIER_KEY) || [];
        const record = rows.find(item => item.id === id);
        if (record) { setAtelierDraft(record); drawAtelierIndex(rows); }
    };
    title.oninput = () => {
        atelierDraft.title = title.value;
        if (!byId('atelier-proof').hidden) setAtelierPreview(true);
        markAtelier();
    };
    body.oninput = () => {
        atelierDraft.formats = txRebaseFormats(atelierDraft.body,body.value,atelierDraft.formats);
        atelierDraft.body = body.value;
        markAtelier();
    };
    for (const field of document.querySelectorAll('[data-atelier-meta]')) field.oninput = () => {
        atelierDraft.meta[field.dataset.atelierMeta] = field.value;
        if (!byId('atelier-proof').hidden) setAtelierPreview(true);
        markAtelier();
    };
    byId('atelier-add-cue').onclick = () => {
        const anchor = body.value.slice(body.selectionStart,body.selectionEnd).trim().slice(0,600);
        if (!anchor) { showToast('Bôi chọn câu chữ để neo mốc. Bạn cũng có thể gõ câu neo sau.'); }
        atelierDraft.meta.cues.push({ id:newId('cue'),anchor,title:'',url:'',mode:'auto',volume:.65,start:0,duration:0 });
        drawAtelierCues();
        const added = byId('atelier-cues').lastElementChild;
        added.open = true;
        added.querySelector('textarea').focus();
        markAtelier();
    };
    byId('atelier-cues').oninput = event => {
        const group = event.target.closest('[data-cue-index]'), key = event.target.dataset.cueField;
        if (!group || !key) return;
        const cue = atelierDraft.meta.cues[Number(group.dataset.cueIndex)];
        cue[key] = ['start','duration','volume'].includes(key) ? Math.max(0,Number(event.target.value) || 0) : event.target.value;
        group.querySelector('[data-cue-status]').textContent = cue.anchor && !atelierDraft.body.includes(cue.anchor)
            ? 'Câu neo chưa có trong bản nháp.' : '';
        markAtelier();
    };
    byId('atelier-cues').onclick = event => {
        const button = event.target.closest('button'), group = button?.closest('[data-cue-index]');
        if (!group) return;
        const i = Number(group.dataset.cueIndex), cue = atelierDraft.meta.cues[i];
        if (button.hasAttribute('data-atelier-play-cue')) previewAtelierAudio(cue.title,cue.url,cue.upload,button,cue);
        if (button.hasAttribute('data-atelier-remove-cue')) {
            stopAtelierAudio();
            atelierDraft.meta.cues.splice(i,1);
            drawAtelierCues();
            markAtelier();
        }
    };
    byId('atelier-preview-track').onclick = event => previewAtelierAudio(atelierDraft.meta.soundtrackTitle,
        atelierDraft.meta.soundtrackUrl,atelierDraft.meta.uploadedAudio,event.currentTarget);
    byId('atelier-track-trigger').onclick = () => byId('atelier-track-file').click();
    byId('atelier-track-clear').onclick = () => {
        stopAtelierAudio();
        delete atelierDraft.meta.uploadedAudio;
        byId('atelier-track-clear').hidden = true;
        markAtelier();
    };
    byId('atelier-track-file').onchange = async event => {
        const file = event.target.files?.[0], row = atelierDraft;
        event.target.value = '';
        if (!file || !row) return;
        if (!file.size || file.size > STUDIO_AUDIO_LIMIT) {
            showToast(file.size ? 'Tệp vượt 6 MB. Hãy chọn tệp nhẹ hơn hoặc dùng liên kết.' : 'Tệp âm thanh trống.','warning');
            return;
        }
        const resolved = typeof resolveAudioFile === 'function' ? await resolveAudioFile(file) : null;
        if (!resolved?.mime) {
            showToast(resolved?.error || 'Định dạng âm thanh chưa hỗ trợ hoặc tệp không phải âm thanh hợp lệ.','warning');
            return;
        }
        const blob = new Blob([file], { type: resolved.mime });
        try {
            if (typeof readMediaDetails === 'function') {
                await readMediaDetails(blob, 'audio', new AbortController().signal, { allowUnknownDuration: true });
            }
            const dataUrl = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => reject(reader.error || new Error('Không đọc được tệp âm thanh.'));
                reader.readAsDataURL(blob);
            });
            if (row !== atelierDraft) return;
            if (!txAudioData(dataUrl)) {
                showToast('Không thể lưu định dạng âm thanh này vào bản nháp (vượt giới hạn base64 hoặc MIME không hợp lệ).','warning');
                return;
            }
            row.meta.uploadedAudio = dataUrl;
            byId('atelier-track-clear').hidden = false;
            markAtelier();
            showToast(`Đã gắn tệp nhạc cục bộ: ${file.name}`, 'success');
        } catch (error) {
            showToast(error?.message || 'Không đọc được tệp âm thanh này.','warning');
        }
    };
    byId('atelier-preview').onclick = () => { if (atelierDraft) setAtelierPreview(byId('atelier-proof').hidden); };
    for (const button of document.querySelectorAll('[data-atelier-format]')) {
        button.onclick = () => {
            if (!atelierDraft || body.hidden) return;
            const start = body.selectionStart, end = body.selectionEnd;
            if (end <= start) { body.focus(); return; }
            const mode = button.dataset.atelierFormat;
            if (mode === 'clear') {
                atelierDraft.formats = atelierDraft.formats.flatMap(range => {
                    if (range.end <= start || range.start >= end) return [range];
                    return [range.start < start && { ...range,end:start },range.end > end && { ...range,start:end }].filter(Boolean);
                });
            } else atelierDraft.formats.push({ start,end,[mode]:mode === 'color' ? byId('atelier-ink').value : true });
            body.focus();
            body.setSelectionRange(start,end);
            markAtelier();
        };
    }
    byId('atelier-story').onchange = atelierChapters;
    byId('atelier-copy').onclick = async () => {
        if (!await flushAtelier()) return;
        const story = storyById(byId('atelier-story').value), chapter = story?.chapters.find(item => item.id === byId('atelier-chapter').value);
        if (!chapter) return;
        setAtelierDraft(newAtelierDraft({ title: chapter.title, body: chapter.content, storyId: story.id,
            chapterId: chapter.id, formats: txValidFormats(chapter.formats,chapter.content),
            meta: atelierMetadata({ ...chapter,workTitle:story.title,author:story.author,genre:story.genre,status:story.status,
                kind:chapter.chapterKind,cues:chapter.musicCues })
        }));
        markAtelier();
        await flushAtelier();
        setAtelierPane('chapter');
    };
    byId('atelier-import-trigger').onclick = () => byId('atelier-import').click();
    byId('atelier-split-trigger').onclick = () => byId('atelier-split-file').click();
    byId('atelier-split-file').onchange = event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        reviewAtelierManuscript(file);
    };
    byId('atelier-split-save').onclick = saveAtelierManuscript;
    byId('atelier-split-cancel').onclick = () => {
        atelierManuscriptRead++;
        atelierManuscriptReview = null;
        byId('atelier-split-review').hidden = true;
        byId('atelier-split-trigger').focus({ preventScroll:true });
    };
    byId('atelier-restore-trigger').onclick = () => byId('atelier-import').click();
    byId('atelier-recover-formats').onclick = () => byId('atelier-format-file').click();
    byId('atelier-format-file').onchange = event => {
        const file = event.target.files[0];
        event.target.value = '';
        restoreAtelierFormats(file);
    };
    byId('atelier-import').onchange = async event => {
        const file = event.target.files[0];
        event.target.value = '';
        await importAtelier(file);
    };
    byId('atelier-backup').onclick = async () => {
        const saved = await flushAtelier();
        let drafts = await idbGet(ATELIER_KEY) || [];
        if (!saved && atelierDraft) drafts = [...drafts,newAtelierDraft(atelierSnapshot(atelierDraft))];
        const data = { format: ATELIER_FORMAT, version: 2, drafts };
        downloadBlob(new Blob([JSON.stringify(data)],{type:'application/json'}),'thanh-xuan-ky-studio.json');
    };
    byId('atelier-text').onclick = () => {
        if (atelierDraft) downloadBlob(new Blob([atelierDraft.body],{type:'text/plain;charset=utf-8'}),
            filenameFrom(atelierDraft.title || 'ban-nhap')+'.txt');
    };
    byId('atelier-version').onclick = () => {
        if (!atelierDraft) return;
        atelierDraft.versions = [{ ...atelierSnapshot(atelierDraft),at:Date.now() },...atelierDraft.versions].slice(0,8);
        drawAtelierDetail();
        markAtelier();
    };
    byId('atelier-history').onclick = async event => {
        const index = event.target.closest('[data-restore-version]')?.dataset.restoreVersion;
        const version = atelierDraft?.versions[index];
        if (!version) return;
        const current = atelierDraft;
        if (!await showConfirm('Mở phiên bản cũ?', 'Bản đang viết sẽ được giữ làm một mốc phiên bản.') || current !== atelierDraft) return;
        const versions = [{ ...atelierSnapshot(current),at:Date.now() },...current.versions].slice(0,8);
        setAtelierDraft({ ...current,...atelierSnapshot(version),versions });
        markAtelier();
    };
    byId('atelier-image-trigger').onclick = () => byId('atelier-image').click();
    byId('atelier-image-clear').onclick = () => {
        if (!atelierDraft) return;
        atelierDraft.image = '';
        drawAtelierDetail();
        markAtelier();
    };
    byId('atelier-image').onchange = event => {
        const file = event.target.files[0], draft = atelierDraft;
        event.target.value = '';
        if (!file || !draft) return;
        if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 2*1024*1024) {
            showToast('Chọn ảnh PNG, JPEG hoặc WebP tối đa 2 MB.','warning');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            if (draft !== atelierDraft || !ATELIER_IMAGE.test(reader.result)) return;
            draft.image = reader.result;
            drawAtelierDetail();
            markAtelier();
        };
        reader.readAsDataURL(file);
    };
    byId('atelier-connected').onclick = () => { closeModal('local-studio-modal'); handleStudioAccess(); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) flushAtelier(); });
    addEventListener('beforeunload', event => {
        if (!atelierPending && !atelierSaving) return;
        event.preventDefault();
        event.returnValue = '';
    });
    addEventListener('pagehide',flushAtelier);
}
