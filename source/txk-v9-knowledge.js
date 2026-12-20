/* Local evidence engine. Raw manuscript offsets and stored prose are never changed. */
(() => {
'use strict';
const normalize = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();
const stop = new Set((
  'nhung chung trong nhan chuong nay cua mot cac voi cho nguoi khong nhieu duoc dang nhu khi thi chi lai den roi cung minh that tren duoi the toi va la de co da em anh ' +
  'ngay dau nam bao gio se di ve qua con van lay can cai ma do sau truoc moi ca doi troi tay lan thay ngo chieu sang dem luc kia bay vay sao nao het'
).split(' '));
const tokens = s => [...new Set((normalize(s).match(/[a-z0-9]{2,}/g) || []).filter(w => !stop.has(w)))];
const cache = new WeakMap();
function indexed(chapter) {
  const previous = cache.get(chapter);
  if (previous?.source === chapter.content) return previous;
  const value = { source: chapter.content, text: normalize(chapter.content), terms: tokens(chapter.content) };
  cache.set(chapter, value);
  return value;
}
const paras = s => String(s || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
const entities = s => [...new Set((String(s || '').normalize('NFC').match(/\p{Lu}[\p{L}]+(?:[ \t]+\p{Lu}[\p{L}]+){1,5}/gu) || []))].filter(x => x.length >= 4 && x.length < 70);
const hasWord = (hay, needle) => {
  if (!needle || needle.length < 4) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`).test(hay);
};
function passages(chapters, query) {
  const keys = tokens(query), q = normalize(query).trim();
  if (!keys.length) return [];
  return chapters.flatMap((chapter, index) =>
    paras(chapter.content).map((text, p) => ({
      chapter, index, p, text,
      score: keys.reduce((n, k) => n + Number(new Set(normalize(text).match(/[a-z0-9]+/g) || []).has(k)), 0) + (q && normalize(text).includes(q) ? 4 : 0)
    }))
  )
    .filter(r => r.score >= Math.max(1, Math.ceil(keys.length / 2)))
    .sort((a, b) => b.score - a.score || a.index - b.index || a.p - b.p)
    .slice(0, 6);
}
function summary(chapters) {
  const start = Math.max(0, chapters.length - 12);
  return chapters.slice(start).map((chapter, offset) => {
    const index = start + offset;
    const list = paras(chapter.content).filter(t => t.length > 55);
    const score = t => tokens(t).length + (/\d{1,2}[\/.-]\d{1,2}|nhớ|nhận ra|quyết định|bỗng|sau đó|cuối cùng/iu.test(t) ? 15 : 0);
    const text = list.sort((a, b) => score(b) - score(a))[0] || chapter.title;
    return { chapter, index, text };
  });
}
function links(work, chapter, library) {
  if (!work || !chapter || !Array.isArray(library)) return [];
  const sourceTerms = new Set(tokens(chapter.content));
  const names = entities(chapter.content).map(normalize).filter(n => n.length >= 4);
  const rows = [];
  for (const other of library) {
    if (!other || other.id === work.id || !Array.isArray(other.chapters)) continue;
    for (let index = 0; index < other.chapters.length; index++) {
      const c = other.chapters[index];
      const data = indexed(c);
      const text = data.text;
      const common = data.terms.filter(t => sourceTerms.has(t));
      const sharedNames = names.filter(n => hasWord(text, n));
      if (!sharedNames.length && common.length < 12) continue;
      const score = sharedNames.length * 10 + common.length / Math.sqrt(Math.max(1, data.terms.length));
      rows.push({ work: other, chapter: c, index, common, sharedNames, score });
    }
  }
  return rows.sort((a, b) => b.score - a.score).slice(0, 4);
}
const glossary = {
  'cơ giáp': 'Trang bị hoặc cỗ máy có cấu trúc giáp cơ khí; vai trò cụ thể cần đối chiếu câu văn.',
  'thứ nguyên': 'Chiều hoặc không gian; trong truyện giả tưởng có thể chỉ một thế giới khác.',
  'phục bút': 'Chi tiết được đặt trước để chuẩn bị cho diễn biến sau. Chưa thể khẳng định dụng ý nếu thiếu bằng chứng.',
  'hồi quy': 'Sự trở về một trạng thái hoặc thời điểm trước; cơ chế trong tác phẩm cần dựa vào văn bản.',
  'dị giới': 'Thế giới khác với thế giới quen thuộc của nhân vật.',
  'phó bản': 'Thuật ngữ thường dùng cho một khu vực hoặc thử thách riêng trong bối cảnh trò chơi/giả tưởng.'
};
function definition(query) {
  const key = Object.keys(glossary).find(k => normalize(query).includes(normalize(k)));
  return key ? { term: key, text: glossary[key] } : null;
}
function allowed(story, index) {
  if (!Array.isArray(story?.chapters) || !Number.isInteger(index) || index < 0) return [];
  return story.chapters.slice(0, Math.min(index + 1, story.chapters.length));
}
globalThis.TXKV9Knowledge = { normalize, tokens, entities, passages, summary, links, definition, allowed };
})();
