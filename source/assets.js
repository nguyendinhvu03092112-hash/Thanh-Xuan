// The standalone build provides the same original assets via a local data map.
function txAsset(path) {
    return globalThis.TXK_INLINE_ASSETS?.[path] ?? path;
}

let wordParserLoad;
function loadWordParser() {
    if (window.mammoth) return Promise.resolve(window.mammoth);
    if (wordParserLoad) return wordParserLoad;
    wordParserLoad = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = txAsset('assets/vendor/mammoth.min.js');
        script.onload = () => window.mammoth ? resolve(window.mammoth) : reject(new Error('Trình đọc Word không khởi động.'));
        script.onerror = () => reject(new Error('Chưa tải được trình đọc Word.'));
        document.head.append(script);
    }).catch(error => {
        wordParserLoad = undefined;
        throw error;
    });
    return wordParserLoad;
}
