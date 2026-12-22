/* V9: evidence-based local retrieval. No API keys, invented lore or automatic uploads. */
(() => {
'use strict';
const $=id=>document.getElementById(id), esc=s=>String(s??'').normalize('NFC').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fold=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/gi,'d').toLowerCase();
const words=s=>[...new Set(fold(s).match(/[a-z0-9]{3,}/g)||[])].filter(w=>!['nhung','chung','trong','nhan','chuong','nay','cua','mot','cac','voi','cho','nguoi','khong'].includes(w));
function retrieve(chapters,query){return TXKV9Knowledge.passages(chapters,query);}
// Exposed pure helper for portable regression checks.
globalThis.TXKV9Retrieval={retrieve,words};
let previous=null,selected='',turn=0;
const oldToggle=globalThis.txkToggleCompanion;
function state(){return globalThis.txkGetReaderState?.();}
function card(hit){return `<article class="v9-result"><small>Chương ${esc(hit.chapter.sourceNumber??hit.chapter.number??hit.index+1)} · ${esc(hit.chapter.title)}</small><p>${esc(hit.text.slice(0,700))}${hit.text.length>700?'…':''}</p></article>`;}
function render(){
 const st=state(),body=$('txk-companion-body');if(!st?.chapter||!body)return;
 const safe=st.story.chapters.slice(0,st.index+1);
 body.innerHTML=`<p>Trợ lý văn học · Dẫn chứng từ đầu tác phẩm đến chương đang mở. Chế độ ngoại tuyến trích xuất văn bản; AI kết nối chỉ bật khi được cấu hình.</p>${selected?`<blockquote>${esc(selected)}</blockquote>`:''}<div class="v9-quick"><button data-v9="context">Tìm ngữ cảnh từ / nhân vật</button><button data-v9="summary">Tóm tắt bằng trích đoạn</button><button data-v9="define">Giải nghĩa từ / thuật ngữ</button><button data-v9="person">Nhân vật này là ai?</button><button data-v9="meaning">Ẩn ý &amp; phục bút</button><button data-v9="links">Liên kết Vũ trụ</button></div><form id="v9-ask"><label for="v9-query">Từ, tên nhân vật hoặc sự kiện</label><input id="v9-query" maxlength="300" value="${esc(selected.slice(0,300))}" required><button>Tra cứu</button></form><div id="v9-answer" aria-live="polite"></div>${previous?'<button id="v9-return">Quay lại chương đối chiếu</button>':''}`;
 const answer=$('v9-answer');
 const search=()=>{const hits=retrieve(safe,$('v9-query').value);answer.innerHTML=hits.length?'<p>Các đoạn có từ khóa trùng khớp; đọc ngữ cảnh trước khi suy luận quan hệ hoặc ẩn ý.</p>'+hits.map(card).join(''):'<p>Chưa tìm thấy từ khóa trong các chương được phép tra cứu. Thử tên riêng hoặc cụm từ ngắn hơn.</p>';};
 $('v9-ask').onsubmit=async e=>{e.preventDefault();const query=$('v9-query').value;search();await globalThis.txkAskConfiguredAI?.({query,selected,story:st.story,chapter:st.chapter,index:st.index},answer);};
 body.querySelector('[data-v9="define"]').onclick=()=>{search();const d=TXKV9Knowledge.definition($('v9-query').value);answer.insertAdjacentHTML('afterbegin',d?`<p><strong>${esc(d.term)}</strong>: ${esc(d.text)} <small>(Nghĩa phổ thông; không phải lore được tác giả xác nhận.)</small></p>`:'<p>Chưa có mục từ được xác minh. Các đoạn dưới đây cung cấp ngữ cảnh sử dụng.</p>');};
 body.querySelector('[data-v9="person"]').onclick=()=>{search();answer.insertAdjacentHTML('afterbegin','<p>Đối chiếu các lần xuất hiện dưới đây. Không sử dụng hồ sơ nhân vật có thể tiết lộ chương sau.</p>');};
 body.querySelector('[data-v9="meaning"]').onclick=()=>{search();answer.insertAdjacentHTML('afterbegin','<p>Đây là các đoạn để đối chiếu cách lặp từ và hình ảnh. Chế độ ngoại tuyến không khẳng định dụng ý hay dự đoán diễn biến.</p>');};
 body.querySelector('[data-v9="context"]').onclick=()=>{$('v9-query').focus();if($('v9-query').value)search();};
 body.querySelector('[data-v9="summary"]').onclick=()=>{answer.innerHTML='<p>Các câu/đoạn tiêu biểu được chọn tự động theo từ khóa và dấu mốc, giữ nguyên lời văn. Chỉ hiển thị tối đa 12 chương gần nhất.</p>'+TXKV9Knowledge.summary(safe).map(card).join('');};
 body.querySelector('[data-v9="links"]').onclick=()=>renderLinks(st,answer);
 if($('v9-return'))$('v9-return').onclick=()=>{const dest=previous;previous=null;openReader(dest.id,dest.index);$('txk-companion-drawer').hidden=true;};
}
async function renderLinks(st,out){
 const generation=++turn;out.textContent='Đang đối chiếu từ khóa giữa các tác phẩm…';
 // Yield before scanning; no content leaves the device.
 await new Promise(resolve=>setTimeout(resolve,0));
 const matches=TXKV9Knowledge.links(st.story,st.chapter,typeof stories!=='undefined'?stories:[]);
 if(generation!==turn||state()?.chapter?.id!==st.chapter.id)return;
 out.innerHTML='<p>Gợi ý theo từ khóa chung, chưa khẳng định liên hệ cốt truyện. Mỗi trích đoạn được che cho đến khi em chọn xem.</p>';
 if(!matches.length){out.insertAdjacentHTML('beforeend','<p>Chưa đủ bằng chứng để gợi ý chương liên quan.</p>');return;}
 for(const hit of matches.slice(0,4)){
  const el=document.createElement('article');el.className='v9-result';
  el.innerHTML=`<strong>${esc(hit.work.title)} · Chương ${esc(hit.chapter.sourceNumber??hit.chapter.number)}</strong><details><summary>Có thể chứa tình tiết mới — Chạm để xem</summary><p>Dấu hiệu chung: ${esc([...hit.sharedNames,...hit.common].slice(0,8).join(', '))}</p>${card(retrieve([hit.chapter],hit.common.slice(0,8).join(' '))[0]||{chapter:hit.chapter,text:'',index:hit.index})}<button>Mở đọc đối chiếu</button></details>`;
  el.querySelector('button').onclick=()=>{previous={id:st.story.id,index:st.index};openReader(hit.work.id,hit.index);$('txk-companion-drawer').hidden=true;};out.append(el);
 }
}
globalThis.txkToggleCompanion=()=>{oldToggle?.();if(!$('txk-companion-drawer')?.hidden)render();};
let iconSerial=0;
function sculptIcon(kind='star'){
 const id='v9-pearl-'+(++iconSerial);
 const paths={star:'M16 2 20 11 30 16 20 20 16 30 12 20 2 16 12 11Z',letter:'M3 8H29V25H3Z M3 8 16 19 29 8',book:'M3 5Q10 3 16 8Q23 3 29 5V27Q22 25 16 29Q10 25 3 27Z M16 8V29'};
 return `<svg class="v9-sculpture" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="${id}" x2=".8" y2="1"><stop stop-color="#fff9de"/><stop offset=".35" stop-color="#9fd4e7"/><stop offset=".6" stop-color="#27607e"/><stop offset="1" stop-color="#e2be77"/></linearGradient></defs><path d="${paths[kind]||paths.star}" transform="translate(0 1)" fill="#15394a" opacity=".25"/><path d="${paths[kind]||paths.star}" fill="url(#${id})" stroke="#a6d0dc" stroke-width="1.1" stroke-linejoin="round"/><path d="M9 11 14 8" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>`;
}
function enhanceSymbols(root){
 for(const el of root.querySelectorAll('[data-ag],.txk-afterglow-eyebrow,.txk-constellation-trigger,.txk-v7-head h3,#txk-streak-letter-btn')){
  if(el.querySelector('.v9-sculpture'))continue;
  const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let node;while((node=walker.nextNode())){if(/[✉✦]/u.test(node.data)){const letter=node.data.includes('✉');node.data=node.data.replace(/[✉✦]/gu,'').trimStart();el.insertAdjacentHTML('afterbegin',sculptIcon(letter?'letter':'star'));break;}}
 }
}
function boot(){
 enhanceSymbols(document);
 const observer=new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1&&!node.closest?.('svg'))enhanceSymbols(node.parentElement||node);});
 observer.observe(document.body,{childList:true,subtree:true});
 const pop=$('selection-popover');if(pop){const b=document.createElement('button');b.type='button';b.textContent='Hỏi trợ lý';b.onpointerdown=e=>e.preventDefault();b.onclick=()=>{selected=String(getSelection()||'').slice(0,1600);globalThis.txkToggleCompanion();};pop.append(b);}
 const title=$('reader-main-title');if(title)new MutationObserver(()=>{selected='';turn++;if($('txk-companion-drawer')&&!$('txk-companion-drawer').hidden)render();}).observe(title,{childList:true,subtree:true,characterData:true});
 const reader=$('reader-modal');if(reader){const sync=()=>{document.documentElement.classList.toggle('v9-reader-open',reader.classList.contains('open'));document.documentElement.classList.toggle('v9-reader-night',reader.matches('.reader-theme-midnight,.reader-theme-night'));if(!reader.classList.contains('open')){selected='';turn++;}else if(!$('txk-companion-drawer')?.hidden)render();};new MutationObserver(sync).observe(reader,{attributes:true,attributeFilter:['class']});sync();}
 const pill=$('txk-live-action-pill');if(pill&&!$('v9-dock-play')){const b=document.createElement('button');b.id='v9-dock-play';b.type='button';b.textContent='Nhạc · Phát / Dừng';b.onclick=()=>{if(currentMiniPlayerAudio() || ambienceEnabled)txkMiniPlayerToggle();else if(state()?.track)toggleChapterSoundtrack();else showToast('Chương này chưa gắn nhạc nền.');};pill.querySelector('.txk-lap-actions')?.prepend(b);}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
