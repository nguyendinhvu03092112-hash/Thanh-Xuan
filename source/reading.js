let readerJourney;
let readerMotion = [];
let readerThemeMotion;

function readerCoverFrame(image) {
    if (!image?.src || !image.getClientRects().length) return null;
    const box = image.getBoundingClientRect();
    if (!box.width || !box.height || box.top >= innerHeight || box.bottom <= 0) return null;
    return { image,box };
}

function prepareReadingJourney(story,chapter,direction,options) {
    cancelReadingMotion();
    const readerRoot = byId('reader-modal');
    const entering = !readerRoot.classList.contains('open');
    const image = byId('reader-edition-cover');
    const cover = typeof story.coverImage === 'string' ? story.coverImage : '';
    const root = (document.activeElement?.closest('.story-surface,.detail-lead,.timeline-entry--featured,.publication-stage') ||
        (story === primaryStory() && document.activeElement?.closest('#hero')) || byId('story-detail-content'));
    const covers = cover && root ? [...root.querySelectorAll('.book-face img,.book-cover img')] : [];
    const source = covers.find(candidate => candidate.getAttribute('src') === cover);
    const from = entering ? readerCoverFrame(source) : null;
    if (entering) readerJourney = { source, scroll:scrollY };
    if (cover && image.getAttribute('src') !== cover) image.src = cover;
    image.hidden = !cover;
    byId('reader-edition-title').textContent = story.title;
    byId('reader-edition-author').textContent = story.author || '';
    byId('reader-edition-mark').classList.toggle('reader-edition-with-cover', Boolean(cover));
    image.closest('.reader-frontispiece').classList.toggle('no-edition-cover', !cover);
    readerRoot.dataset.arrival = options.resume ? 'return' : options.highlight ? 'passage' : direction ? 'chapter' : 'opening';
    readerRoot.dataset.chapterType = chapter.chapterKind || 'normal';
    return { entering,from,direction };
}

function cancelReadingMotion() {
    for (const animation of readerMotion) animation.cancel();
    readerMotion = [];
    readerThemeMotion?.cancel();
    readerThemeMotion = null;
    byId('reader-journey-cover')?.remove();
}

function animateReadingCover(from,to) {
    if (!from || !to || motionPreference.matches) return;
    const { box:a,image } = from;
    const { box:b } = to;
    const ghost = image.cloneNode(false);
    ghost.id = 'reader-journey-cover';
    ghost.alt = '';
    ghost.setAttribute('aria-hidden','true');
    Object.assign(ghost.style,{ left:a.left+'px',top:a.top+'px',width:a.width+'px',height:a.height+'px' });
    document.body.append(ghost);
    const animation = ghost.animate([
        { transform:'none',opacity:.94 },
        { transform:'translate('+(b.left-a.left)+'px,'+(b.top-a.top)+'px) scale('+(b.width/a.width)+','+(b.height/a.height)+')',
          opacity:0 }
    ],{ duration:395,easing:'cubic-bezier(.23,.74,.25,1)' });
    readerMotion.push(animation);
    animation.finished.catch(() => {}).finally(() => ghost.remove());
}

function animateReadingArrival(entry,options,heading) {
    if (motionPreference.matches) return;
    const returning = options.resume || options.highlight || options.search;
    if (returning) {
        if (entry.entering) {
            const tool = byId('reader-chapter-heading');
            readerMotion.push(tool.animate([{ opacity:.78,transform:'translateY(3px)' },{ opacity:1,transform:'none' }],{
                duration:210,easing:'ease-out'
            }));
        }
        return;
    }
    const easing = 'cubic-bezier(.23,.81,.21,1)';
    if (entry.entering) {
        animateReadingCover(entry.from,readerCoverFrame(byId('reader-edition-cover')));
        const edition = byId('reader-edition-title');
        readerMotion.push(edition.animate([{ opacity:.7,transform:'translateX(-10px)' },{ opacity:1,transform:'none' }],{
            duration:380,easing
        }));
    }
    const opening = heading.closest('.reader-opening-copy');
    const shift = entry.direction ? `translateX(${entry.direction * 15}px)` : 'translateY(9px)';
    readerMotion.push(opening.animate([{ opacity:.48,transform:shift },{ opacity:1,transform:'none' }],{
        duration:entry.direction ? 350 : 460,easing
    }));
    const firstPassage = byId('reader-body').firstElementChild;
    if (firstPassage) {
        readerMotion.push(firstPassage.animate([{ opacity:.73,transform:'translateY(5px)' },{ opacity:1,transform:'none' }],{
            delay:80,duration:340,easing,fill:'backwards'
        }));
    }
}

function returnFromReading() {
    const from = readerCoverFrame(byId('reader-edition-cover'));
    const entry = readerJourney;
    readerJourney = null;
    cancelReadingMotion();
    closeModal('reader-modal');
    if (!entry) return;
    if (Math.abs(scrollY-entry.scroll)>2) scrollTo({ top:entry.scroll,behavior:'instant' });
    animateReadingCover(from,readerCoverFrame(entry.source));
}

function acknowledgeReaderBookmark(saved) {
    const art = byId('reader-bookmark-btn').querySelector('.sculpture');
    if (!art || motionPreference.matches) return;
    art.getAnimations().forEach(animation => animation.cancel());
    art.animate(saved ? [
        { transform:'translateY(-8px) rotate(-9deg)',opacity:.48 },
        { transform:'translateY(2px) rotate(3deg)',opacity:1,offset:.62 },
        { transform:'none',opacity:1 }
    ] : [{ transform:'rotate(-8deg)' },{ transform:'none' }],{ duration:320,easing:'ease-out' });
}

function pulseReaderTheme(reader) {
    const ornament = reader.querySelector('.reader-ornament');
    if (!ornament) return;
    readerThemeMotion?.cancel();
    readerThemeMotion = ornament.animate([
        { opacity: .58, transform: 'scaleX(.90)', transformOrigin: 'left center' },
        { opacity: 1, transform: 'scaleX(1)', transformOrigin: 'left center' }
    ], { duration: 220, easing: 'ease-out' });
}

function initReadingArchive() {
    const progressKey = 'txk_progress_by_work_v1', format = 'thanh-xuan-ky-reading';
    const input = byId('reading-import');
    byId('reading-export').onclick = () => {
        if (readerChapter) persistResume();
        const data = { format,version:1,bookmarks,highlights,notes:chapterNotes,progress:readLocal(progressKey,{}) };
        downloadBlob(new Blob([JSON.stringify(data)],{ type:'application/json' }),'thanh-xuan-ky-so-doc.json');
    };
    byId('reading-import-trigger').onclick = () => input.click();
    input.onchange = async () => {
        const file = input.files[0];
        input.value = '';
        if (!file) return;
        try {
            const incoming = JSON.parse((await file.text()).replace(/^\uFEFF/,''));
            const object = value => value && typeof value === 'object' && !Array.isArray(value);
            if (incoming?.format !== format || incoming.version !== 1 || !Array.isArray(incoming.bookmarks) ||
                !Array.isArray(incoming.highlights) || !object(incoming.notes) || !object(incoming.progress))
                throw Error('Tệp Sổ đọc không hợp lệ.');
            const list = (key,backup,validate) => {
                const stored = readLocal(key,[]);
                const rows = Array.isArray(stored) ? stored : [];
                const ids = new Set(rows.map(entry => entry.id));
                return [...rows,...backup.filter(entry => {
                    if (!object(entry) || typeof entry.id !== 'string' || !entry.id || ids.has(entry.id)
                        || !validate(entry)) return false;
                    ids.add(entry.id);
                    return true;
                })];
            };
            const known = new Set(stories.flatMap(story => story.chapters.map(chapter => chapter.id)));
            const validChapter = entry => typeof entry?.storyId === 'string' && typeof entry.chapterId === 'string'
                && Boolean(storyById(entry.storyId)?.chapters.some(chapter => chapter.id === entry.chapterId));
            const storedNotes = readLocal(NOTES_KEY,{});
            const notes = { ...(object(storedNotes) ? storedNotes : {}) };
            for (const [id,rows] of Object.entries(incoming.notes)) {
                if (!known.has(id) || !Array.isArray(rows)) continue;
                const entries = Array.isArray(notes[id]) ? notes[id] : [];
                const ids = new Set(entries.map(note => note.id));
                notes[id] = [...entries,...rows.filter(note => {
                    if (!object(note) || typeof note.id !== 'string' || ids.has(note.id)
                        || typeof (note.text || note.note || note.content) !== 'string') return false;
                    ids.add(note.id);
                    return true;
                })];
            }
            if (readerChapter) persistResume();
            const progress = { ...readLocal(progressKey,{}) };
            for (const [id,entry] of Object.entries(incoming.progress)) {
                if (!object(entry) || id !== entry.storyId || !validChapter(entry) ||
                    !Number.isFinite(entry.updatedAt) || entry.updatedAt <= (progress[id]?.updatedAt || 0)) continue;
                progress[id] = entry;
            }
            const latest = Object.values(progress).filter(validChapter).sort((a,b) => (b.updatedAt||0)-(a.updatedAt||0))[0]
                || readLocal(RESUME_KEY,null);
            const saved = new Map([
                [BOOKMARK_KEY,list(BOOKMARK_KEY,incoming.bookmarks,validChapter)],
                [HIGHLIGHTS_KEY,list(HIGHLIGHTS_KEY,incoming.highlights,entry => validChapter(entry) && typeof (entry.text || entry.quote) === 'string')],
                [NOTES_KEY,notes],[progressKey,progress],[RESUME_KEY,latest]
            ]);
            const prior = new Map([...saved.keys()].map(key => [key,localStorage.getItem(key)]));
            try { for (const [key,value] of saved) localStorage.setItem(key,JSON.stringify(value)); }
            catch (error) {
                for (const [key,value] of prior) {
                    if (value === null) localStorage.removeItem(key);
                    else localStorage.setItem(key,value);
                }
                throw error;
            }
            bookmarks = saved.get(BOOKMARK_KEY);
            highlights = saved.get(HIGHLIGHTS_KEY);
            chapterNotes = notes;
            resume = latest;
            if (readerChapter) { updateReaderBookmark(); renderReaderBody(); renderChapterNotes(); }
            updateBookmarkBadges();
            renderResumeBar();
            switchShelfTab(activeShelfTab);
            showToast('Đã hợp nhất Sổ đọc trên thiết bị.','success');
        } catch { showToast('Chưa nhập được Sổ đọc. Hãy kiểm tra tệp và dung lượng trình duyệt.','warning'); }
    };
}
