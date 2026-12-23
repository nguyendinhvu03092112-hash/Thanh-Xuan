/* V11.4 Zero-Key Gemini Backend Proxy + Optional Admin Session Transport.
 * NEVER stores or exposes any API key on client or GitHub Pages.
 */
(() => {
  'use strict';

  let config = null;
  let apiKey = '';
  let activeRequest = null;

  const esc = s => String(s || '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  function getApiBase() {
    const meta = document.querySelector('meta[name="txk-api-base"]');
    return String(meta?.getAttribute('content') || '').trim().replace(/\/+$/, '');
  }

  function extractCharacterDossiers(safeChapters) {
    const counts = new Map();
    const stop = new Set(['Chương', 'Quyển', 'Phần', 'Không', 'Nhưng', 'Trong', 'Ngoài', 'Giữa', 'Trước', 'Sau', 'Trên', 'Dưới', 'Người', 'Tiếng', 'Ánh', 'Mặt', 'Bàn', 'Cửa', 'Đêm', 'Sáng', 'Chiều', 'Trưa', 'Ngày', 'Tháng', 'Năm']);
    for (const ch of safeChapters) {
      const text = String(ch?.content || ch?.body || '');
      const matches = text.match(/\b[A-ZÀ-Ỹ][a-zà-ỹ]{1,14}(?:\s+[A-ZÀ-Ỹ][a-zà-ỹ]{1,14}){0,2}\b/gu) || [];
      for (const m of matches) {
        if (stop.has(m) || m.length < 3) continue;
        counts.set(m, (counts.get(m) || 0) + 1);
      }
    }
    return [...counts.entries()]
      .filter(([, n]) => n >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([name, mentions]) => ({ name, mentions }));
  }

  function buildGroundedPayload(input) {
    const safeChapters = globalThis.TXKV9Knowledge?.allowed?.(input?.story, input?.index) || [];
    const hits = globalThis.TXKV9Knowledge?.passages?.(safeChapters, input?.selected || input?.query || '') || [];
    const currentText = String(input?.chapter?.content || input?.chapter?.body || '');
    const chapterWindow = currentText.slice(0, 6000);
    const timelineAnchors = safeChapters.slice(-16).map((ch, idx) => ({
      chapter: ch?.sourceNumber ?? ch?.number ?? (idx + 1),
      part: ch?.part || '',
      title: ch?.title || '',
      epigraph: ch?.authorNote || ''
    }));

    return {
      storyMeta: {
        id: input?.story?.id || '',
        title: input?.story?.title || '',
        author: input?.story?.author || '',
        genre: input?.story?.genre || ''
      },
      currentChapter: {
        index: input?.index,
        number: input?.chapter?.sourceNumber ?? input?.chapter?.number ?? (input?.index + 1),
        part: input?.chapter?.part || '',
        title: input?.chapter?.title || '',
        authorNote: input?.chapter?.authorNote || '',
        selectedQuote: String(input?.selected || '').slice(0, 600),
        excerpt: chapterWindow
      },
      characterDossiers: extractCharacterDossiers(safeChapters),
      timelineAnchors,
      evidence: hits.slice(0, 6).map(h => ({
        chapter: h?.chapter?.sourceNumber ?? h?.chapter?.number ?? '',
        title: h?.chapter?.title || '',
        text: String(h?.text || '').slice(0, 900)
      })),
      readerQuestion: String(input?.query || '').slice(0, 400),
      guardrails: {
        antiSpoilerMaxChapterIndex: input?.index,
        noCannedFluff: true,
        requireTextEvidence: true
      }
    };
  }

  globalThis.txkBuildGroundedAIPayload = buildGroundedPayload;

  globalThis.txkRenderAISettings = box => {
    if (!globalThis.txkIsAdmin?.()) return;
    const apiBase = getApiBase();
    const section = document.createElement('section');
    section.className = 'v9-result';
    section.innerHTML = `<h3>Trợ lý AI Gemini · Bảo mật Zero-Key</h3>
      <p>Mặc định Reader tự gọi Backend Proxy an toàn (<code>${esc(apiBase ? apiBase + '/ai/companion' : '/ai/companion')}</code>) không lộ khóa phía trình duyệt, và tự rơi mượt về tra cứu nội bộ chống spoil nếu ngoại tuyến. Quản trị có thể gắn thêm endpoint dự phòng trong phiên:</p>
      <form class="v9-ai-config">
        <label>Endpoint HTTPS tùy chọn<input name="endpoint" type="url" required placeholder="https://…/chat/completions" value="${esc(config?.endpoint)}"></label>
        <label>Model<input name="model" required value="${esc(config?.model || 'gemini-2.5-flash')}"></label>
        <label>API key (chỉ giữ trong RAM phiên này, không lưu đĩa)<input name="key" type="password" autocomplete="off"></label>
        <label><input name="consent" type="checkbox" required> Cho phép gửi câu hỏi và dẫn chứng chương đang mở tới endpoint này</label>
        <button type="submit">Kết nối trong phiên</button>
        <button type="button" data-disconnect>Ngắt kết nối</button>
        <p role="status"></p>
      </form>`;
    const form = section.querySelector('form');
    const status = form.querySelector('[role="status"]');
    form.onsubmit = e => {
      e.preventDefault();
      if (!globalThis.txkIsAdmin?.()) return;
      try {
        const url = new URL(form.elements.endpoint.value);
        if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
          throw Error('Dùng URL HTTPS sạch, không chứa khóa trên đường dẫn.');
        }
        config = { endpoint: url.href, model: form.elements.model.value.trim() };
        apiKey = form.elements.key.value;
        form.elements.key.value = '';
        status.textContent = 'Đã gắn endpoint phiên hiện tại (RAM-only).';
      } catch (error) {
        status.textContent = error.message;
      }
    };
    form.querySelector('[data-disconnect]').onclick = () => {
      activeRequest?.abort();
      config = null;
      apiKey = '';
      status.textContent = 'Đã ngắt; trở về Backend Proxy mặc định & tra cứu ngoại tuyến.';
    };
    box.append(section);
  };

  async function tryBackendGeminiProxy(grounded, controller) {
    const apiBase = getApiBase();
    if (!apiBase || !navigator.onLine) return null;
    const response = await fetch(`${apiBase}/ai/companion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify(grounded),
      signal: controller.signal
    });
    if (!response.ok) return null;
    const data = await response.json();
    const answer = data?.answer || data?.text || data?.choices?.[0]?.message?.content;
    return typeof answer === 'string' && answer.trim() ? answer.trim() : null;
  }

  globalThis.txkAskConfiguredAI = async (input, out) => {
    if (!Number.isInteger(input?.index) || input.index < 0 || !out) return false;
    const hasAdminOverride = Boolean(config && globalThis.txkIsAdmin?.());
    const apiBase = getApiBase();
    if (!hasAdminOverride && (!apiBase || !navigator.onLine)) return false;

    activeRequest?.abort();
    const controller = new AbortController();
    activeRequest = controller;

    const status = document.createElement('p');
    status.textContent = hasAdminOverride
      ? 'Đang phân tích ngữ cảnh chương qua AI phiên quản trị…'
      : 'Đang đồng bộ Trợ lý Gemini (ngữ cảnh chống spoil tới chương hiện tại)…';
    out.prepend(status);

    const grounded = buildGroundedPayload(input);
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      let answer = null;
      if (hasAdminOverride) {
        const payload = {
          model: config.model,
          messages: [
            {
              role: 'system',
              content: 'Bạn là Trợ lý đọc văn học Thanh Xuân Ký. Chỉ trả lời dựa trên ngữ cảnh được bơm tới đúng chương hiện tại, trích dẫn chi tiết thật, tuyệt đối không tiết lộ chương sau, không mở đầu/kết thúc sáo rỗng. Nếu chi tiết chưa xuất hiện tới chương hiện tại, nói rõ điều đó.'
            },
            { role: 'user', content: JSON.stringify(grounded) }
          ]
        };
        const resp = await fetch(config.endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {})
          },
          credentials: 'omit',
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        if (resp.ok) {
          const data = await resp.json();
          const txt = data?.choices?.[0]?.message?.content;
          if (typeof txt === 'string' && txt.trim()) answer = txt.trim();
        }
      } else {
        answer = await tryBackendGeminiProxy(grounded, controller);
      }

      if (!answer || activeRequest !== controller || globalThis.txkGetReaderState?.().chapter?.id !== input.chapter?.id) {
        status.textContent = 'Đang hiển thị dẫn chứng trực tiếp từ văn bản chương (chế độ ngoại tuyến chống spoil).';
        return false;
      }

      status.textContent = 'Trợ lý Gemini · Đối chiếu trực tiếp tới Chương ' + grounded.currentChapter.number + '.';
      const textEl = document.createElement('p');
      textEl.className = 'v9-ai-answer';
      textEl.textContent = answer;
      status.after(textEl);
      return true;
    } catch {
      if (activeRequest === controller) {
        status.textContent = 'Đang hiển thị dẫn chứng trực tiếp từ văn bản chương (chế độ ngoại tuyến chống spoil).';
      }
      return false;
    } finally {
      clearTimeout(timer);
    }
  };

  addEventListener('pagehide', () => {
    activeRequest?.abort();
    apiKey = '';
    config = null;
  });
})();
