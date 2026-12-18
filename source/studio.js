const studioChapterPositionKey = 'txk_studio_chapter_position_v1';
const studioChapterPositions = new Map();
let studioScrollByTab = new Map();

function studioChapterHasAudio(chapter) {
    return Boolean(chapter.musicCues?.length || txAudioData(chapter.uploadedAudio) ||
        soundtrackURL(chapter.soundtrackUrl || chapter.soundtrack?.url));
}

function resetStudioChapterFilters() {
    byId('manage-chapter-search').value = '';
    byId('manage-chapter-filter').value = 'all';
}

function resumeStudioChapter() {
    if (!isAdminUser()) return;
    const position = readLocal(studioChapterPositionKey, null);
    const story = storyById(position?.storyId);
    if (chapterIndexById(story, position?.chapterId) < 0) return;
    byId('manage-story-select').value = story.id;
    studioChapterPositions.set(story.id, position.chapterId);
    resetStudioChapterFilters();
    renderStudioManagement();
    byId('manage-chapter-list').querySelector('[aria-pressed="true"]')?.focus();
}

function renderStudioChapterDetails(story, { chapter, index }) {
    const ownAudio = studioChapterHasAudio(chapter);
    const track = getSoundtrack(story, chapter);
    const metric = chapterDuration(chapter);
    const excerpt = displayExcerpt(chapter.content.slice(0, 1600), 360);
    const kind = escapeHTML(chapterLabel(chapter));
    const part = chapter.part ? ` · ${escapeHTML(chapter.part)}` : '';
    const date = chapter.date ? `<span>${escapeHTML(formatDateVN(chapter.date))}</span>` : '';
    return `
        <header class="studio-chapter-detail-heading">
            <p class="studio-chapter-detail-kicker"><span>${kind}</span>${date}</p>
            <div class="studio-inspector-edition"><div class="studio-inspector-cover">${bookCover(story)}</div><div class="studio-inspector-title"><p>${escapeHTML(story.title)}${part}</p><h3 id="manage-inspector-heading" tabindex="-1">${escapeHTML(chapter.title)}</h3></div></div>
        </header>
        <div class="manage-actions">
            <button type="button" class="primary-button" ${actionAttrs('edit',story.id,index)}><svg class="icon" aria-hidden="true"><use href="#i-studio"/></svg>Sửa chương</button>
        </div>
        <dl class="studio-chapter-facts">
            <div><dt>Bản thảo</dt><dd>${wholeNumber.format(metric.words)} từ</dd><dd>${metric.minutes} phút đọc</dd></div>
            <div><dt>Định dạng</dt><dd>${wholeNumber.format(chapter.formats?.length || 0)} vùng</dd></div>
            <div><dt>Âm thanh</dt><dd>${ownAudio ? 'Gắn riêng cho chương' : track ? 'Dùng nhạc có sẵn' : 'Chưa có'}</dd><dd>${wholeNumber.format(chapter.musicCues?.length || 0)} mốc</dd></div>
        </dl>
        ${excerpt ? `<blockquote class="studio-chapter-excerpt">${escapeHTML(excerpt)}</blockquote>` : ''}
        <div class="manage-actions">
            <button type="button" class="studio-quiet manage-delete" ${actionAttrs('delete-chapter',story.id,index)}>Xóa chương</button>
        </div>`;
}

function renderStudioManagement() {
    if (!isAdminUser()) return;
    const story = storyById(byId('manage-story-select').value);
    const list = byId('manage-chapter-list');
    const inspector = byId('tx-manage-inspector');
    const resumeButton = byId('manage-resume-chapter');
    const position = readLocal(studioChapterPositionKey, null);
    const previousStory = storyById(position?.storyId);
    const previousIndex = chapterIndexById(previousStory, position?.chapterId);
    resumeButton.hidden = previousIndex < 0;
    if (previousIndex >= 0) {
        const previousTitle = previousStory.chapters[previousIndex].title;
        resumeButton.title = previousTitle;
        resumeButton.setAttribute('aria-label', `Về chương đã chọn: ${previousTitle}`);
    }
    byId('manage-work').hidden = !story;
    byId('manage-empty').hidden = Boolean(story);
    if (!story) return;

    const workAction = (action, title, extra = '') => `<button type="button" class="studio-quiet ${extra}" ${actionAttrs(action,story.id)}>${title}</button>`;
    byId('manage-actions').innerHTML = workAction('edit-story', 'Sửa tác phẩm') + workAction('add-chapter', 'Thêm chương', 'manage-add') +
        '<label class="studio-quiet tx6-restore-word">Khôi phục định dạng<input type="file" accept=".docx" class="sr-only" onchange="tx6RestoreWord(this)"></label>' + workAction('delete-story', 'Xóa tác phẩm', 'manage-delete');

    const query = foldText(byId('manage-chapter-search').value.trim());
    const filter = byId('manage-chapter-filter').value;
    const matches = story.chapters.map((chapter,index) => ({ chapter,index })).filter(({ chapter }) => {
        if (filter === 'special' && !['special', 'extra'].includes(chapter.chapterKind)) return false;
        if (filter === 'audio' && !studioChapterHasAudio(chapter)) return false;
        return !query || foldText(`${chapterLabel(chapter)} ${chapter.title} ${chapter.part || ''}`).includes(query);
    });
    const preferredChapter = studioChapterPositions.get(story.id) || (position?.storyId === story.id ? position.chapterId : null);
    const selected = matches.find(({ chapter }) => chapter.id === preferredChapter) || matches[0];
    const selectedIndex = selected?.index;
    byId('manage-chapter-count').textContent = `${wholeNumber.format(matches.length)} / ${wholeNumber.format(story.chapters.length)} chương & bài`;
    const empty = byId('manage-chapter-empty');
    empty.hidden = matches.length > 0;
    empty.textContent = story.chapters.length ? 'Không tìm thấy chương phù hợp.' : 'Tác phẩm chưa có chương.';
    list.hidden = !selected;
    inspector.hidden = !selected;
    byId('manage-inspector-jump').hidden = !selected;
    const scroll = list.scrollTop;
    list.innerHTML = matches.map(({ chapter, index }) => {
        const isSelected = index === selectedIndex;
        const part = chapter.part ? ` · ${escapeHTML(chapter.part)}` : '';
        return `<li class="manage-chapter"><button type="button" class="tx-manage-select" data-chapter-choice="${index}" aria-pressed="${isSelected}" tabindex="${isSelected ? 0 : -1}">
            <span class="manage-chapter-meta">${escapeHTML(chapterLabel(chapter))}${part}</span><strong>${escapeHTML(chapter.title)}</strong></button></li>`;
    }).join('');
    inspector.innerHTML = selected ? renderStudioChapterDetails(story, selected) : '';
    if (selected) setupCoverFallbacks(inspector);
    list.scrollTop = scroll;
    const active = list.querySelector('[aria-pressed="true"]');
    if (active && list.clientHeight) {
        const listBox = list.getBoundingClientRect();
        const activeBox = active.getBoundingClientRect();
        list.scrollTop += Math.min(0, activeBox.top - listBox.top) + Math.max(0, activeBox.bottom - listBox.bottom);
    }

    const selectChapter = (index, fromKeyboard = false) => {
        const chapter = story.chapters[index];
        if (!chapter) return;
        studioChapterPositions.set(story.id, chapter.id);
        writeLocal(studioChapterPositionKey, { storyId: story.id, chapterId: chapter.id });
        renderStudioManagement();
        list.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: !fromKeyboard });
    };
    list.onclick = event => {
        const button = event.target.closest('[data-chapter-choice]');
        if (button) selectChapter(Number(button.dataset.chapterChoice));
    };
    list.onkeydown = event => {
        const buttons = [...list.querySelectorAll('[data-chapter-choice]')];
        const index = buttons.indexOf(event.target);
        if (index < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
        const destination = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: buttons.length - 1 }[event.key];
        if (destination === undefined) return;
        event.preventDefault();
        const button = buttons[Math.max(0, Math.min(buttons.length - 1, destination))];
        if (button !== event.target) selectChapter(Number(button.dataset.chapterChoice), true);
    };
}

// Studio tab selection is owned by switchStudioTab. The lens interpolates its
// composited matrix and samples its current visual position if retargeted.
let studioLens, studioLensMotion, studioLensObserver, studioPanelTransition;
function studioHotbarSelect(tab, instant = false) {
    const dock = document.querySelector('.studio-tabs'), button = byId('tab-btn-' + tab);
    if (!dock || !button) return;
    if (!studioLens) {
        studioLens = document.createElement('span');
        studioLens.className = 'studio-tab-lens';
        studioLens.setAttribute('aria-hidden', 'true');
        dock.prepend(studioLens);
        studioLensObserver = new ResizeObserver(() => { if (studioTab) studioHotbarSelect(studioTab, true); });
        studioLensObserver.observe(dock);
        const reduce = () => { if (studioTab) studioHotbarSelect(studioTab, true); };
        motionPreference.addEventListener('change', reduce);
        addEventListener('pagehide', event => {
            if (event.persisted) return;
            studioLensObserver.disconnect();
            studioLensMotion?.cancel();
            studioPanelTransition?.cancel();
            motionPreference.removeEventListener('change', reduce);
        });
    }
    const width = studioLens.offsetWidth, height = studioLens.offsetHeight;
    if (!width || !height || !button.offsetWidth || !button.offsetHeight) return;
    const old = studioLens.getBoundingClientRect(), box = dock.getBoundingClientRect();
    // A modal entrance or a pressed tab may be transformed in screen space.
    // For the destination use the tab's stable local layout coordinates.
    const previous = studioLens.style.opacity === '1';
    const matrix = (x,y,w,h) => `translate(${x}px,${y}px) scale(${w / width},${h / height})`;
    const scaleX = box.width / dock.offsetWidth;
    const scaleY = box.height / dock.offsetHeight;
    const from = matrix((old.left-box.left)/scaleX-dock.clientLeft,(old.top-box.top)/scaleY-dock.clientTop,old.width/scaleX,old.height/scaleY);
    const to = matrix(button.offsetLeft,button.offsetTop,button.offsetWidth,button.offsetHeight);
    studioLensMotion?.cancel();
    studioLens.style.transform = to;
    studioLens.style.opacity = '1';
    if (previous && !instant && !motionPreference.matches) {
        studioLensMotion = studioLens.animate([
            { transform: from }, { transform: to }
        ], { duration: 285, easing: 'cubic-bezier(.22,.8,.23,1)' });
    }
}
