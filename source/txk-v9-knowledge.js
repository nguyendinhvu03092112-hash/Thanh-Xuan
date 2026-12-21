/* Search only chapters available to the reader and return verbatim passages. */
(() => {
    'use strict';
    const fold = text => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '')
        .replace(/đ/gi, 'd').toLowerCase();
    const words = text => fold(text).match(/[a-z0-9]+/g) || [];
    const stop = new Set(('anh em toi minh co la duoc chuong ngay nam nguoi trong khong cung ' +
        'chung nhung nhieu cua voi ve den va cua khi sau truoc the roi nay kia do dang mot cac').split(' '));
    const terms = sequence => [...new Set(sequence.filter(word => word.length > 1 && !stop.has(word)))];
    const cache = new WeakMap();

    function indexed(chapter) {
        const previous = cache.get(chapter);
        if (previous?.source === chapter.content) return previous.rows;
        const rows = String(chapter.content ?? '').split(/\r?\n(?:[ \t]*\r?\n)+/u).filter(text => text.trim()).map(text => {
            const sequence = words(text);
            return { text, phrase: ' ' + sequence.join(' ') + ' ', terms: new Set(sequence) };
        });
        cache.set(chapter, { source: chapter.content, rows });
        return rows;
    }

    function history() {
        return new Set([
            ...(typeof readingStats === 'undefined' ? [] : readingStats.chaptersRead),
            ...Object.keys(typeof readLocal === 'function' ? readLocal('tx8_completed', {}) || {} : {})
        ]);
    }

    function scope(story, index, library = []) {
        if (!story?.chapters[index] || !Number.isInteger(index)) return [];
        const opened = history();
        return [story, ...library.filter(work => work.id !== story.id)].flatMap(work =>
            work.chapters.flatMap((chapter, position) => {
                const visible = work.id === story.id
                    ? position <= index && (position === index || opened.has(chapter.id))
                    : opened.has(chapter.id);
                return visible ? [{ work, chapter, index: position }] : [];
            })
        );
    }

    function passages(entries, query) {
        const sequence = words(query);
        const keys = terms(sequence);
        if (!keys.length) return [];
        const phrase = ' ' + sequence.join(' ') + ' ';
        return entries.flatMap((entry, position) => indexed(entry.chapter).flatMap(row => {
            const exact = row.phrase.includes(phrase);
            if (!(exact || (keys.length >= 2 && keys.every(key => row.terms.has(key))))) return [];
            return [{ ...entry, text: row.text, score: (exact ? 4 : 1) - position / Math.max(entries.length, 1) }];
        })).sort((a, b) => b.score - a.score).slice(0, 6);
    }

    function names(text) {
        return [...new Set((String(text ?? '').normalize('NFC').match(/(?<![\p{L}\p{M}])\p{Lu}\p{Ll}+(?:[ \t]+\p{Lu}\p{Ll}+){1,3}/gu) || [])
            .map(name => words(name).join(' ')).filter(name => terms(name.split(' ')).length >= 2))];
    }

    function links(work, chapter, library) {
        if (!history().has(chapter?.id)) return [];
        const keys = names(chapter.content);
        if (keys.length < 2) return [];
        return scope(work, work.chapters.indexOf(chapter), library)
            .filter(entry => entry.work.id !== work.id)
            .flatMap(entry => {
                for (const row of indexed(entry.chapter)) {
                    const sharedNames = keys.filter(key => row.phrase.includes(' ' + key + ' '));
                    if (sharedNames.length >= 2) return [{ ...entry, text: row.text, sharedNames }];
                }
                return [];
            }).slice(0, 4);
    }

    globalThis.TXKV9Knowledge = { scope, passages, links };
})();
