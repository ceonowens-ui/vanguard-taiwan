/* VANGUARD 台灣 — 手機購買 App */
const MODELS = [
  {
    id: 'V13', name: 'V13', card: 'V13 GEN2', line: 'VANGUARD · GEN2', kind: '真空管電容麥克風', type: '真空管電容',
    price: 42800, stock: true, lead: '付款後 2 個工作天內寄出', cats: ['人聲', '樂器', '真空管'], heroPos: 'center 18%',
    // CÉON 2026-12-05：首頁循環動畫（Lovart MAGI-2 首尾幀）：機身變透明、真空管發黃光，再變回原本，9.2 秒
    motion: 'img/motion-v13.mp4?v=2',
    specs: [['9', '種指向'], ['TUBE', '手挑真空管'], ['USA', '美國組裝']],
    desc: '聲音溫暖、厚實、有空氣感。人聲錄進去像唱片，不是冷冰冰的數位感。',
    details: [
      ['HAND-PICKED TUBES', '手挑真空管、金色振膜，溫暖厚實的聲音從這裡來。', 342 / 465],
      ['GOLD CAPSULE', '金屬編織網罩後面，是 V13 的大振膜。', 3 / 4],
      ['SHOCK MOUNT INCLUDED', '附原廠 VLSM 防震架，放進錄音室就能用。', 3 / 4],
      ['MADE IN USA', '酒紅色機身，美國組裝。', 3 / 4],
    ],
    box: 'V13 麥克風、PS-13 電源供應器、VLSM 防震架、7-pin 麥克風線、電源線、木盒、可上鎖鋁箱',
    uses: ['人聲', '配音', '木吉他'],
    tracks: [{ title: '購物車（人聲成品）', sub: 'J-Sleeper x CDE x Young-G', src: 'audio/v13-gouwuche.mp3' }],
  },
  {
    id: 'V24', name: 'V24', card: 'V24', line: 'VANGUARD · TUBE', kind: '立體真空管麥克風', type: '立體真空管',
    price: 308900, deposit: 0.4, ask: true, lead: '付訂金後約 2 週從美國寄出', box: 'V24 麥克風、電源供應器、VLSM 防震架、麥克風線、SKB 防撞箱', cats: ['樂器', '立體', '真空管'], heroPos: 'center 20%',
    specs: [['2×9', '種指向'], ['CK12', '雙振膜'], ['120°', '可轉・15° 一格']],
    desc: '兩顆 CK12 振膜同軸疊放，每顆 9 種指向，X/Y、M/S、Blumlein 一支搞定。',
    details: [
      ['COINCIDENT PAIR', '兩顆振膜同軸疊放，可轉 120°。', 342 / 465],
      ['HAND-BUILT IN USA', '美國小批量手工製作。', 342 / 613],
    ],
    uses: ['鋼琴', '鼓 Overhead', '空間立體'], tracks: [],
  },
  {
    id: 'V14', name: 'V14', card: 'V14', line: 'VANGUARD · TUBE', kind: '可變電壓真空管麥克風', type: '可變電壓真空管',
    price: 173900, deposit: 0.3, ask: true, lead: '付訂金後約 2 週從美國寄出', box: 'V14 麥克風、電源供應器、VLSM 防震架、麥克風線、SKB 防撞箱', cats: ['人聲', '樂器', '真空管'], heroPos: 'center 18%',
    specs: [['CK12', '經典振膜'], ['6072A', 'GE 真空管'], ['VV', '可變電壓']],
    desc: 'BeesNeez CK12 振膜加 GE 6072A 真空管，獨家可變電壓，還能切換三種高頻個性。',
    details: [
      ['CK12 CAPSULE', '經典奧地利結構振膜，溫暖滑順。', 342 / 465],
      ['VARIABLE VOLTAGE', '獨家可變電壓，改變真空管的聲音個性。', 342 / 613],
    ],
    uses: ['人聲', '弦樂', '鋼琴'], tracks: [],
  },
  {
    id: 'V1S', name: 'V1S', card: 'V1S + LOLLI', line: 'VANGUARD · GEN2 + LOLLI', kind: '筆式電容麥克風・一對＋LOLLI 大振膜', type: '筆式立體對＋大振膜',
    price: 69900, stock: true, unit: '組', boxes: 2, box: 'V1S 麥克風一對、10 顆振膜、VSSM 防震架兩個、立體收音桿、鋁箱', lead: '付款後 2 個工作天內寄出', cats: ['樂器', '立體'], heroPos: 'center 25%',
    specs: [['PAIR', '配對一對'], ['6', '種指向'], ['10', '顆可換振膜']],
    desc: '配對好的一對筆式麥克風，加兩顆 LOLLI 大振膜膠囊，共 10 顆振膜、6 種指向。鼓、鋼琴、木吉他立體收音都能用。',
    details: [
      ['22MM CAPSULES', '10 顆可換振膜，6 種指向，大小振膜都有。', 342 / 465],
      ['MATCHED PAIR', '出廠配對的一對，直接錄立體。', 342 / 613],
    ],
    uses: ['鼓 Overhead', '鋼琴', '木吉他'], tracks: [],
  },
  {
    id: 'V1', name: 'V1', card: 'V1 + LOLLI', line: 'VANGUARD · GEN2 + LOLLI', kind: '筆式電容麥克風＋LOLLI 大振膜', type: '筆式＋大振膜',
    price: 36900, stock: true, box: 'V1 麥克風、5 顆振膜、VSSM 防震架、鋁箱', lead: '付款後 2 個工作天內寄出', cats: ['人聲', '樂器'], heroPos: 'center 12%',
    specs: [['5', '顆可換振膜'], ['6', '種指向'], ['34', 'mm 大振膜']],
    desc: '一支筆式麥克風，加上 LOLLI 大振膜膠囊，共 5 顆振膜、6 種指向。人聲、木吉他、鼓都能用，一支抵好幾支。',
    details: [
      ['LOLLI CAPSULE', '34mm 大振膜膠囊，轉上去就換成大振膜的聲音。', 342 / 465],
      ['FIVE CAPSULES', '5 顆振膜、6 種指向，一支抵好幾支。', 342 / 613],
    ],
    uses: ['人聲', '鼓', '木吉他'], tracks: [],
  },
];
// 現貨排前面（首頁、列表都照這個順序）
MODELS.sort((x, y) => (y.stock ? 1 : 0) - (x.stock ? 1 : 0));
const CATS = ['全部', '人聲', '樂器', '立體', '真空管'];
const ATM_MAX = 49999; // 綠界 ATM 單筆上限，超過只能刷卡（後台也有同樣檢查）
// CÉON 2026-12-08：V13、V1、V1S 是台灣現貨，付全額、2 個工作天內黑貓寄出；
// V14、V24 要向美國原廠叫貨，先付訂金（V14 三成、V24 四成），約 2 週原廠用 FedEx 直接寄到客人家，寄出前付尾款（後台 worker.js 也有同樣規則）
// CÉON 2026-12-25：先賣現貨。V14、V24（ask: true）改成 Email 詢問，App 和後台都不能直接下單。
// 訂金、尾款的程式都留著；要恢復下單，兩邊的 ask 一起拿掉。恢復前先跟 CÉON 確認訂金規則、FedEx，購買須知也要補回來。
// V1S（boxes: 2）分兩箱寄：黑貓一件最多報值 5 萬
const CANCEL_HOURS = 24, ORDER_WEEKS = 2;
const TERMS_VERSION = '2026-12-25'; // 購買須知／隱私權政策的版本；改內容時這裡和後台 worker.js 要一起改
const depositOf = m => m.deposit ? Math.round(m.price * m.deposit / 100) * 100 : 0;
const pct = m => Math.round(m.deposit * 100) + '%';
const unitOf = m => m.unit || '支';
const SOLD = new Set(); // 賣完的現貨型號（後台填的數量賣到 0）
const twoBox = m => m && m.boxes === 2 ? '分兩箱' : '';
const shipBy = m => m.stock ? `黑貓宅急便${twoBox(m)}寄到你家` : m.ask ? '從美國寄出' : '美國原廠用 FedEx 直接寄到你家';
const STOCK_TAG = m => SOLD.has(m.id) ? '現貨賣完了' : m.stock ? '現貨' : m.ask ? 'Email 詢問' : '向原廠叫貨';
// 賣家資料（和 CHANCE 同一家：夏米爾企業社，綠界金流與電子發票也是同一個帳號）
const SELLER = {
  name: '夏米爾企業社', taxId: '38472654', rep: '張紫瑩', addr: '臺北市中正區懷寧街76號',
  email: 'heartbeats0693@gmail.com',
  // 依 Vanguard 美國官網：麥克風 5 年、真空管 90 天。台灣售出的保固要跟原廠書面確認。
  // CÉON 2026-12-05：不在台灣修，一律寄回美國原廠；30 天內有問題直接換新；維修期間借備用麥克風。
  // CÉON 2026-12-08：產品本身的問題我們處理（含運費）；人為造成的，運費和維修費由客人付。客服先只用 Email。
  warranty: '麥克風 5 年、真空管 90 天', replaceDays: 30, phone: '', courier: '黑貓宅急便（台灣現貨）、FedEx（美國原廠直送）',
};
const INV_TYPES = [
  ['mail', '寄到 Email'], ['bar', '存到手機條碼'], ['ubn', '公司報帳（統一編號）'], ['love', '捐贈發票'],
];
const todo = s => String(s).startsWith('（待補') ? `<span class="todo">${esc(s)}</span>` : esc(s);
// 金流後台網址：在這台電腦或家裡 Wi-Fi 測試時用本機後台；上線後換成正式網址
const LOCAL = location.hostname === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(location.hostname);
// 網址加 ?api=test 會改用測試後台（綠界測試環境，不扣款），同一個分頁從綠界回來也記得
if (new URLSearchParams(location.search).get('api') === 'test') sessionStorage.setItem('vg_api', 'test');
// Cloudflare 上的測試網站（vanguard-tw-test.pages.dev）一律接測試後台
const TEST_SITE = /(^|\.)vanguard-tw-test\.pages\.dev$/.test(location.hostname);
const API = LOCAL ? `${location.protocol}//${location.hostname}:8788`
  : TEST_SITE || sessionStorage.getItem('vg_api') === 'test' ? 'https://vanguard-tw-api-test.anthonywen0693.workers.dev'
  : 'https://vanguard-tw-api.anthonywen0693.workers.dev';
// 信用卡付款面板（綠界站內付 2.0，CÉON 2026-12-07：信用卡一律用這套）。網址加 ?paysheet=demo 是假資料模式：不連綠界、不扣款，看畫面用
if (new URLSearchParams(location.search).get('paysheet') === 'demo') sessionStorage.setItem('vg_paysheet', 'demo');
const PAYSHEET_DEMO = sessionStorage.getItem('vg_paysheet') === 'demo';
const ECPG_SERVER = LOCAL || /api-test/.test(API) ? 'Stage' : 'Prod'; // 先載綠界程式用；真正付款時以後台回來的為準
window.ECPAY_PAYSHEET_CONFIG = {
  demo: PAYSHEET_DEMO, apiBase: API, lang: 'zh',
  // 跟 App 一樣的黑白：白色付款按鈕、黑字，深灰卡片
  brand: { accent: '#ffffff', accentBg: '#ffffff', onAccent: '#000000', card1: '#2b2d31', card2: '#0b0b0d', bg: '#111214', field: '#1b1c1f', line: '#3a3c41', text: '#ffffff', muted: '#9ea3ad', font: "'Noto Sans TC', -apple-system, sans-serif" },
};
const byId = id => MODELS.find(m => m.id === id);
const nt = n => 'NT$' + n.toLocaleString('en-US');
const cover = m => `img/cover-${m.id}.jpg`;
const REDUCE_MOTION = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M5 9h14M5 15h14"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-9"/></svg>',
};
const app = document.getElementById('app');
const tabbar = document.getElementById('tabbar');
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('vg_' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('vg_' + k, JSON.stringify(v)); } catch {} },
};

/* ---------- 封面 ---------- */
function viewHome() {
  const idx = +sessionStorage.getItem('vg_cover') || 0;
  const seen = store.get('seenHint', false);
  app.innerHTML = `<div class="page">
    <div class="cover-top"><a class="icon-btn" href="#/list" aria-label="看全部麥克風">${ICON.menu}</a></div>
    <div class="covers" id="covers">
      ${MODELS.map(m => `<a class="cover" href="#/p/${m.id}">
        <img src="${cover(m)}" alt="Vanguard ${esc(m.card)}" ${m === MODELS[0] ? '' : 'loading="lazy"'}>
        ${m.motion && !REDUCE_MOTION ? `<video src="${m.motion}" muted autoplay loop playsinline preload="auto" aria-hidden="true"></video>` : ''}
        <div class="gt"></div><div class="gb"></div>
        <div class="info"><span>${m.id === 'V1' || m.id === 'V1S' ? '+ LOLLI · GEN2' : 'VANGUARD'}</span><span>${nt(m.price)}</span></div>
        <div class="big">${esc(m.name)}</div>
      </a>`).join('')}
    </div>
    <div class="cover-seller">${esc(SELLER.name)}・統編 ${SELLER.taxId}</div>
    ${seen ? '' : '<div class="cover-hint" id="hint">左右滑看其他型號，點一下看介紹</div>'}
    <div class="dots" id="dots">${MODELS.map((_, i) => `<i class="${i === idx ? 'on' : ''}"></i>`).join('')}</div>
  </div>`;
  // 動畫開始播才淡入，載入前一直看到原本的照片，不會黑一下
  app.querySelectorAll('.cover video').forEach(v => {
    v.addEventListener('playing', () => v.classList.add('on'), { once: true });
    const p = v.play(); if (p && p.catch) p.catch(() => {});
  });
  const el = document.getElementById('covers');
  const dots = [...document.querySelectorAll('#dots i')];
  requestAnimationFrame(() => { el.scrollLeft = idx * el.clientWidth; });
  let t;
  el.addEventListener('scroll', () => {
    const i = Math.round(el.scrollLeft / el.clientWidth);
    dots.forEach((d, j) => d.classList.toggle('on', j === i));
    sessionStorage.setItem('vg_cover', i);
    if (i > 0 && !seen) { const h = document.getElementById('hint'); if (h) h.remove(); store.set('seenHint', true); }
    clearTimeout(t);
  }, { passive: true });
}

/* ---------- 列表 ---------- */
function viewList() {
  const cat = sessionStorage.getItem('vg_cat') || '全部';
  const items = MODELS.filter(m => cat === '全部' || m.cats.includes(cat));
  app.innerHTML = `<div class="page list-page">
    <h1>MICROPHONES</h1>
    <p class="sub">含稅含運・現貨 2 個工作天寄出</p>
    <div class="chips">${CATS.map(c => `<button data-cat="${c}" class="${c === cat ? 'on' : ''}">${c}</button>`).join('')}</div>
    <div class="grid">${items.map(m => `<a class="card" href="#/p/${m.id}">
      <img src="${cover(m)}" alt="Vanguard ${esc(m.card)}" loading="lazy">
      <div class="m">${esc(m.card)}</div><div class="t">${esc(m.type)}</div><div class="p">${nt(m.price)}</div><div class="stk ${m.stock ? 'on' : ''}">${STOCK_TAG(m)}</div>
    </a>`).join('')}</div>
    <p class="seller-line">${esc(SELLER.name)}・統一編號 ${SELLER.taxId}</p>
  </div>`;
  app.querySelectorAll('.chips button').forEach(b => b.onclick = () => { sessionStorage.setItem('vg_cat', b.dataset.cat); viewList(); });
}

/* ---------- 產品頁 ---------- */
function viewProduct(id) {
  const m = byId(id); if (!m) return go('#/list');
  const favs = store.get('favs', []);
  app.innerHTML = `<div class="page pp">
    <div class="hero">
      <img src="${cover(m)}" alt="Vanguard ${esc(m.card)}" style="object-position:${m.heroPos}">
      <div class="topbar">
        <button class="icon-btn back" aria-label="返回">${ICON.back}</button>
        <button class="icon-btn fav ${favs.includes(m.id) ? 'on' : ''}" aria-label="收藏">${ICON.heart}</button>
      </div>
    </div>
    <div class="pc">
      <h1>${esc(m.name)}</h1>
      <div class="line">${esc(m.line)}</div>
      <div class="kind">${esc(m.kind)}</div>
      <div class="specs">${m.specs.map(s => `<div><b>${esc(s[0])}</b><span>${esc(s[1])}</span></div>`).join('')}</div>
      <p class="desc">${esc(m.desc)}</p>
      <div class="sec"><div class="label">IN DETAIL</div>
        ${m.details.map((d, i) => `<div class="detail"><h3>${esc(d[0])}</h3>
          <img src="img/detail-${m.id}-${i + 1}.jpg?v=20261224a" alt="${esc(d[0])}" loading="lazy" style="aspect-ratio:${d[2]}">
          <p>${esc(d[1])}</p></div>`).join('')}
      </div>
      <div class="sec"><div class="label">SUITED FOR</div><div class="pills">${m.uses.map(u => `<span>${esc(u)}</span>`).join('')}</div></div>
      ${m.tracks.length ? `<div class="sec"><div class="label">LISTEN</div><div class="tracks">${m.tracks.map((t, i) => trackRow(m, i)).join('')}</div></div>` : ''}
      <div class="sec"><div class="label">DETAILS</div><div class="rows">
        <div><span>${m.stock ? '現貨' : '叫貨'}</span><span>${SOLD.has(m.id) ? '現貨賣完了' : m.ask ? '向美國原廠叫貨，交期請用 Email 詢問' : esc(m.lead)}</span></div>
        <div><span>寄送</span><span>${shipBy(m)}・含稅含運</span></div>
        <div><span>盒裝內容</span><span>${esc(m.box)}</span></div>
        ${depositOf(m) && !m.ask ? `<div><span>付款</span><span>先付 ${pct(m)} 訂金 ${nt(depositOf(m))}，原廠寄出前付尾款</span></div>` : ''}
        <div><span>保固</span><span>5 年・${SELLER.replaceDays} 天內有問題換新</span></div>
        <div><span>保存</span><span>不用時請放防潮箱</span></div>
        <div><span>退貨</span><span>收到後 7 天內可無條件退貨</span></div>
      </div>
      <a class="textlink" href="#/terms">完整購買須知 ›</a></div>
    </div>
    <div class="buybar"><div><div class="price">${nt(m.price)}</div><small>${m.ask ? '向原廠叫貨・含稅含運' : depositOf(m) ? `先付訂金 ${nt(depositOf(m))}` : SOLD.has(m.id) ? '含稅含運' : '現貨・含稅含運'}</small></div>
      ${m.ask ? '<button class="btn" id="askMail">Email 詢問</button>' : SOLD.has(m.id) ? '<button class="btn" disabled>現貨賣完了</button>' : `<a class="btn" href="#/order/${m.id}">${m.stock ? '立即購買' : '訂購'}</a>`}</div>
  </div>`;
  app.querySelector('.back').onclick = back;
  const fav = app.querySelector('.fav');
  fav.onclick = () => {
    const f = store.get('favs', []); const on = !f.includes(m.id);
    store.set('favs', on ? [...f, m.id] : f.filter(x => x !== m.id)); fav.classList.toggle('on', on);
  };
  const ask = document.getElementById('askMail'); if (ask) ask.onclick = () => mailBox(m);
  bindTracks();
}
// Email 詢問：有些手機（例如 Facebook 裡面開的網頁）按了不會跳出 Email，所以信箱直接看得到、也能複製
function mailBox(m) {
  const mail = `mailto:${SELLER.email}?subject=${encodeURIComponent(`詢問 Vanguard ${m.card}`)}&body=${encodeURIComponent(`我想詢問 Vanguard ${m.card}。\r\n\r\n姓名：\r\n電話：\r\n想問的事：\r\n`)}`;
  const el = document.createElement('div'); el.className = 'ask'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = `<div class="ask-in"><h2>詢問 ${esc(m.card)}</h2><p>這支要向美國原廠叫貨。寫信給我們，我們會回覆交期和付款方式。</p>
    <p class="mail">${esc(SELLER.email)}</p><a class="btn" href="${esc(mail)}">寫 Email</a><button class="btn ghost" data-a="copy">複製信箱</button><button class="shut" data-a="shut">關閉</button></div>`;
  const shut = () => { window.removeEventListener('hashchange', shut); el.remove(); };
  el.onclick = async e => {
    const b = e.target.closest('button');
    if (e.target === el || (b && b.dataset.a === 'shut')) return shut();
    if (!b) return;
    let done = false; try { await navigator.clipboard.writeText(SELLER.email); done = true; } catch {}
    b.textContent = done ? '已複製' : '複製不了，請長按信箱'; setTimeout(() => { b.textContent = '複製信箱'; }, 2500);
  };
  window.addEventListener('hashchange', shut); document.body.appendChild(el); el.querySelector('.btn').focus({ preventScroll: true });
}
function trackRow(m, i) {
  const t = m.tracks[i]; const key = m.id + ':' + i;
  return `<button class="track" data-key="${key}"><span class="play ${player.key === key && !audio.paused ? 'on' : ''}"></span>
    <span><strong>${esc(t.title)}</strong><small>${esc(t.sub)}</small></span></button>`;
}
function bindTracks() { app.querySelectorAll('.track').forEach(b => b.onclick = () => togglePlay(b.dataset.key)); }

/* ---------- 下單 ---------- */
const BACK_BTN = `<button class="icon-btn back topbar-static" aria-label="返回">${ICON.back.replace('<svg', '<svg style="width:24px;height:24px;stroke:#fff;fill:none;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round"')}</button>`;
const payName = p => p === 'atm' ? 'ATM 轉帳' : '信用卡一次付清';
// 用一般表單送到金流後台，後台會轉到綠界付款頁（金額一律由後台決定）
function postTo(path, data) {
  const post = document.createElement('form');
  post.method = 'POST'; post.action = API + path; post.style.display = 'none';
  Object.entries(data).forEach(([k, val]) => { const i = document.createElement('input'); i.type = 'hidden'; i.name = k; i.value = val; post.appendChild(i); });
  document.body.appendChild(post); post.submit();
}
function busy(btn, text) { btn.dataset.text = btn.textContent; btn.disabled = true; btn.textContent = text; }
// 從綠界按「上一頁」回來時，把按鈕恢復
window.addEventListener('pageshow', e => { if (e.persisted) document.querySelectorAll('button[data-text]').forEach(b => { b.disabled = false; b.textContent = b.dataset.text; }); });
function payRadios(amount, on) {
  return `<button class="radio ${on === 'card' ? 'on' : ''}" data-pay="card"><i></i>信用卡一次付清／Apple Pay</button>
    ${amount > ATM_MAX ? `<div class="radio off"><i></i><span>ATM 轉帳<small>超過 ATM 單筆上限 ${nt(ATM_MAX)}，請用信用卡</small></span></div>`
      : `<button class="radio ${on === 'atm' ? 'on' : ''}" data-pay="atm"><i></i>ATM 轉帳</button>`}`;
}

// 小視窗：問一件事，兩個選擇
function askBox(title, text, yes, no) {
  return new Promise(done => {
    const el = document.createElement('div'); el.className = 'ask'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="ask-in"><h2>${esc(title)}</h2><p>${esc(text)}</p><button class="btn" data-a="1">${esc(yes)}</button>${no ? `<button class="btn ghost" data-a="0">${esc(no)}</button>` : ''}</div>`;
    const end = v => { window.removeEventListener('hashchange', off); el.remove(); done(v); }, off = () => end(null);
    el.onclick = e => { const b = e.target.closest('button'); if (b) end(b.dataset.a === '1'); else if (e.target === el) end(null); };
    window.addEventListener('hashchange', off); document.body.appendChild(el); el.querySelector('button').focus({ preventScroll: true });
  });
}

function viewOrder(id) {
  const m = byId(id); if (!m) return go('#/list');
  if (SOLD.has(m.id) || m.ask) return go('#/p/' + m.id, true);
  const dep = depositOf(m), charge = dep || m.price;
  const draftKey = 'vg_draft_' + m.id;
  let draft = {}; try { draft = JSON.parse(sessionStorage.getItem(draftKey)) || {}; } catch {}
  const saved = { ...store.get('buyer', {}), ...draft };
  let pay = draft.pay === 'atm' && charge <= ATM_MAX ? 'atm' : 'card';
  const inv = { t: INV_TYPES.some(x => x[0] === saved.invT) ? saved.invT : 'mail', v: { [saved.invT]: saved.invV || '' }, n: saved.invN || '' };
  const goText = () => pay === 'atm' ? '前往綠界取得轉帳帳號' : dep ? `付訂金 ${nt(charge)}` : `付款 ${nt(charge)}`;
  app.innerHTML = `<div class="page op ${dep ? 'has-dep' : ''}">
    ${BACK_BTN}
    <h1>CHECKOUT</h1><p class="sub">${m.stock ? '現貨・2 個工作天內寄出' : '向原廠叫貨・約 2 週從美國寄出'}</p>
    <div class="hr"></div>
    <div class="item"><img src="${cover(m)}" alt=""><div><b>${esc(m.card)}</b><span>${esc(m.kind)}・<nobr>1 ${unitOf(m)}</nobr></span><div class="p">${nt(m.price)}</div></div></div>
    <div class="hr" style="margin-top:0"></div>
    ${dep ? `<div class="sec" style="margin-top:32px"><div class="label">訂金與尾款</div>
      <div class="rows">
        <div><span>今天先付訂金</span><span>${nt(dep)}</span></div>
        <div><span>原廠寄出前付尾款</span><span>${nt(m.price - dep)}</span></div>
      </div>
      <ul class="notes">
        <li>這支要向美國原廠叫貨，原廠售出不退，所以先付總價 ${pct(m)} 訂金。</li>
        <li>付訂金後 ${CANCEL_HOURS} 小時內可以取消，訂金全額退還。之後我們就向原廠下單，因個人因素取消，訂金不退。</li>
        <li>付訂金後超過 ${ORDER_WEEKS} 週還沒寄出，你可以取消，訂金全額退還。</li>
        <li>原廠做好、寄出前用 Email 通知你，7 天內付清尾款，原廠就用 FedEx 直接寄到你家。</li>
      </ul></div>` : ''}
    <div class="sec" style="margin-top:32px"><div class="label">PAYMENT</div>
      <div class="radios" id="payRadios">${payRadios(charge, pay)}</div></div>
    <div class="sec" style="margin-top:36px"><div class="label">SHIPPING</div>
      <form id="f" novalidate class="radios">
        <label class="field"><input name="name" autocomplete="name" placeholder="姓名" value="${esc(saved.name || '')}"></label>
        <label class="field"><input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="手機號碼" value="${esc(saved.phone || '')}"></label>
        <label class="field"><textarea name="addr" autocomplete="street-address" placeholder="收件地址（${m.stock ? '黑貓' : 'FedEx '}寄到這裡）">${esc(saved.addr || '')}</textarea></label>
        <label class="field"><input name="email" type="email" inputmode="email" autocomplete="email" placeholder="Email（寄送訂單確認和發票）" value="${esc(saved.email || '')}"></label>
      </form>
    </div>
    <div class="sec" style="margin-top:36px"><div class="label">發票</div>
      <div class="radios" id="invRadios">${INV_TYPES.map(([t, l]) => `<button class="radio ${t === inv.t ? 'on' : ''}" data-inv="${t}"><i></i>${l}</button>`).join('')}</div>
      <div id="invFields"></div>
    </div>
    <div class="sec" style="margin-top:24px"><div class="label">NOTES</div>
      <ul class="notes">
        <li>${m.stock ? `台灣現貨，付款後 2 個工作天內用黑貓宅急便${twoBox(m)}寄出。` : `付訂金後向美國原廠叫貨，約 ${ORDER_WEEKS} 週原廠做好，用 FedEx 直接寄到你家。海關會請你用 EZ WAY 做實名認證，跟著簡訊按確認就好；關稅和運費已經含在價格裡。`}</li>
        <li>收到商品隔天起 7 天內，可以無條件退貨（消保法）。</li>
        <li>建議開箱時錄影，運送中撞壞時我們可以馬上跟物流求償、換新給你。</li>
        <li>收到 ${SELLER.replaceDays} 天內有問題，直接換一支新的給你。</li>
        <li>5 年保固：產品本身的問題，我們處理、寄回美國原廠修，運費我們付；摔、進水、受潮、自行拆修等人為造成的，運費和維修費由你付，修之前先報價。</li>
        ${m.cats.includes('真空管') ? `<li>真空管是消耗品，長時間連續開機會縮短壽命。真空管保固 90 天，超過 90 天的真空管老化或故障不保固、不退換，可以付費更換。</li>` : ''}
        <li>台灣潮濕，麥克風不用時請放進防潮箱（濕度 40–50%）。沒有防潮造成的受潮故障，不在保固範圍。</li>
      </ul></div>
    <div class="sec" style="margin-top:36px"><div class="label">賣家</div><div class="rows">
        <div><span>公司</span><span>${esc(SELLER.name)}</span></div>
        <div><span>統一編號</span><span>${SELLER.taxId}</span></div>
        <div><span>客服</span><span>${esc(SELLER.email)}</span></div>
      </div></div>
    <label class="agree" id="agreeBox"><input type="checkbox" id="agree" ${draft.agree ? 'checked' : ''}>
      <span>我已閱讀並同意 <a href="#/terms">購買須知</a> 和 <a href="#/privacy">隱私權政策</a></span></label>
    <div class="err" id="err"></div>
    <div class="total"><div class="row"><span class="label">${dep ? '今天先付訂金' : 'TOTAL'}</span><b>${nt(charge)}</b></div>
      ${dep ? `<div class="row2">總價 ${nt(m.price)}，寄出前付尾款 ${nt(m.price - dep)}</div>` : ''}
      <button class="btn" id="go">${goText()}</button></div>
  </div>`;
  app.querySelector('.back').onclick = back;
  const f = document.getElementById('f');
  const agree = document.getElementById('agree');
  const btn = document.getElementById('go');
  const invForm = () => ({ invT: inv.t, invV: inv.t === 'mail' ? '' : (inv.v[inv.t] || '').trim(), invN: inv.t === 'ubn' ? inv.n.trim() : '' });
  const saveDraft = () => sessionStorage.setItem(draftKey, JSON.stringify({ ...Object.fromEntries(new FormData(f)), ...invForm(), pay, agree: agree.checked }));
  f.addEventListener('input', saveDraft);
  const INV_FIELD = {
    bar: ['手機條碼（/ 開頭共 8 碼）', 'text', '例如 /ABC1234，存在手機的載具裡'],
    ubn: ['統一編號（8 碼）', 'numeric', '發票電子檔會寄到上面的 Email'],
    love: ['捐贈碼（3–7 碼）', 'numeric', '想捐給的機構的愛心碼'],
  };
  const drawInv = () => {
    const box = document.getElementById('invFields');
    const d = INV_FIELD[inv.t];
    box.innerHTML = !d ? '<p class="invnote">發票會寄到上面填的 Email。</p>' : `<div class="radios" style="border-top:0;margin-top:0">
      <label class="field" id="invVBox"><input id="invV" ${d[1] === 'numeric' ? 'inputmode="numeric"' : 'autocapitalize="characters"'} autocomplete="off" placeholder="${d[0]}" value="${esc(inv.v[inv.t] || '')}"></label>
      ${inv.t === 'ubn' ? `<label class="field"><input id="invN" autocomplete="organization" placeholder="公司抬頭（選填）" value="${esc(inv.n)}"></label>` : ''}
    </div><p class="invnote">${d[2]}</p>`;
    const vi = document.getElementById('invV'); if (vi) vi.oninput = () => { inv.v[inv.t] = vi.value; saveDraft(); };
    const ni = document.getElementById('invN'); if (ni) ni.oninput = () => { inv.n = ni.value; saveDraft(); };
  };
  drawInv();
  app.querySelectorAll('#invRadios button.radio').forEach(r => r.onclick = () => {
    inv.t = r.dataset.inv; app.querySelectorAll('#invRadios .radio').forEach(x => x.classList.toggle('on', x === r));
    drawInv(); saveDraft();
  });
  agree.onchange = () => { saveDraft(); if (agree.checked) { document.getElementById('agreeBox').classList.remove('bad'); document.getElementById('err').textContent = ''; } };
  app.querySelectorAll('.agree a').forEach(a => a.addEventListener('click', saveDraft)); // 看完條款回來，填好的資料還在
  app.querySelectorAll('#payRadios button.radio').forEach(r => r.onclick = () => {
    pay = r.dataset.pay; app.querySelectorAll('#payRadios .radio').forEach(x => x.classList.toggle('on', x === r));
    btn.textContent = goText(); saveDraft();
  });
  const submit = again => {
    const v = Object.fromEntries(new FormData(f));
    Object.keys(v).forEach(k => v[k] = v[k].trim());
    const bad = [];
    if (!v.name) bad.push(['name', '請填姓名']);
    if (!/^09\d{8}$/.test(v.phone.replace(/[\s-]/g, ''))) bad.push(['phone', '手機號碼請填 09 開頭的 10 碼']);
    if (v.addr.length < 6) bad.push(['addr', '請填完整收件地址']);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) bad.push(['email', 'Email 格式不對']);
    f.querySelectorAll('.field').forEach(l => l.classList.toggle('bad', bad.some(b => l.querySelector(`[name="${b[0]}"]`))));
    const err = document.getElementById('err');
    if (bad.length) { err.textContent = bad[0][1]; f.querySelector(`[name="${bad[0][0]}"]`).focus(); return; }
    const iv = invForm();
    if (iv.invT === 'bar') iv.invV = iv.invV.toUpperCase();
    const invErr = iv.invT === 'bar' && !/^\/[0-9A-Z+\-.]{7}$/.test(iv.invV) ? '手機條碼格式不對：/ 開頭，共 8 碼'
      : iv.invT === 'ubn' && !/^\d{8}$/.test(iv.invV) ? '統一編號要 8 碼數字'
      : iv.invT === 'love' && !/^\d{3,7}$/.test(iv.invV) ? '捐贈碼是 3 到 7 碼數字' : '';
    const vb = document.getElementById('invVBox'); if (vb) vb.classList.toggle('bad', !!invErr);
    if (invErr) { err.textContent = invErr; document.getElementById('invV').focus(); return; }
    if (!agree.checked) {
      err.textContent = '請先勾選同意購買須知和隱私權政策';
      const box = document.getElementById('agreeBox'); box.classList.add('bad'); box.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    err.textContent = '';
    store.set('buyer', { ...v, ...iv }); saveDraft();
    const more = again ? { again: '1' } : {};
    if (pay === 'atm') {
      busy(btn, '正在前往綠界…');
      postTo('/checkout', { ...v, ...iv, ...more, model: m.id, pay, agree: TERMS_VERSION, back: location.origin + location.pathname });
      return;
    }
    // 信用卡：從下面滑出付款面板（金額、品名以後台回來的為準）
    busy(btn, '正在準備付款…');
    EcpayPaysheet.start({
      email: v.email, name: v.name, phone: v.phone.replace(/[\s-]/g, ''),
      item: m.card + (dep ? ' 訂金' : ''), amount: charge, subLabel: dep ? '今天先付訂金' : '小計',
      extra: { kind: 'order', model: m.id, addr: v.addr, ...iv, ...more, agree: TERMS_VERSION },
      back: location.origin + location.pathname,
      onPaid: info => { sessionStorage.removeItem(draftKey); go('#/done/' + info.no); },
      onUnknown: info => go('#/done/' + info.no),
      onRefuse: r => {
        if (r.soldOut) { SOLD.add(m.id); askBox('現貨賣完了', r.message, '知道了').then(() => go('#/p/' + m.id, true)); return true; }
        if (!r.dup) return false;
        askBox(r.title, r.message, '看那筆訂單', `再買一${unitOf(m)}`).then(x => { if (x === true) go('#/done/' + r.no); else if (x === false) submit(true); });
        return true;
      },
    }).finally(() => { btn.disabled = false; btn.textContent = btn.dataset.text; });
  };
  btn.onclick = () => submit(false);
  // 客人在填資料時，先把綠界的程式載好，按下付款就不用等那麼久
  if (!PAYSHEET_DEMO) setTimeout(() => { if (location.hash === '#/order/' + m.id) EcpayPaysheet.warm(ECPG_SERVER); }, 600);
}

function rememberOrder(o) {
  const list = store.get('orders', []);
  if (!list.some(x => x.no === o.no)) store.set('orders', [{ no: o.no, model: o.model }, ...list].slice(0, 20));
}
function atmBox(a, amount) {
  return `<div class="box atm">
    <div><span>銀行代碼</span><span class="wide">${esc(a.bankCode)}</span></div>
    <div><span>轉帳帳號</span><span class="wide-no">${esc(a.account)}<button class="copy" data-copy="${esc(a.account)}">複製帳號</button></span></div>
    <div><span>轉帳金額</span><span class="wide">${nt(amount)}</span></div>
    <div><span>繳費期限</span><span>${esc(a.expire)}</span></div>
  </div>`;
}
const twToday = () => { const t = new Date(Date.now() + 8 * 3600e3); return t.getUTCFullYear() + '/' + String(t.getUTCMonth() + 1).padStart(2, '0') + '/' + String(t.getUTCDate()).padStart(2, '0'); };
const atmExpired = a => !a || !a.expire || String(a.expire).slice(0, 10) < twToday();

function viewDemoDone(no) { // 假資料模式（?paysheet=demo）的付款完成頁：沒有真的訂單，只看畫面
  app.innerHTML = `<div class="page done"><div class="ok">${ICON.check}</div><h1>付款完成</h1>
    <p>確認信和電子發票會寄到你的 Email。</p><div id="rc"></div>
    <p class="testnote">這是付款面板的示範畫面，沒有連綠界、沒有扣款。</p><a class="btn" href="#/list">回麥克風列表</a></div>`;
  EcpayPaysheet.renderReceipt(document.getElementById('rc'), EcpayPaysheet.lastPaid(no));
}
const COPY_FAIL = '複製不了，請長按帳號';
async function viewDone(no, tries = 0) {
  if (/^DEMO/.test(no)) return viewDemoDone(no);
  if (tries === 0) app.innerHTML = `<div class="page done"><p>正在確認付款結果…</p></div>`;
  let o = null, gone = false;
  // 第一次只看後台記的結果；還沒有結果就請後台直接問綠界（check=1）
  try { const r = await fetch(API + '/order/' + encodeURIComponent(no) + (tries ? '?check=1' : ''), { cache: 'no-store' }); if (r.ok) o = await r.json(); gone = r.status === 404; } catch {}
  if (location.hash !== '#/done/' + no) return; // 已離開這頁
  if (!o || !o.ok) {
    app.innerHTML = `<div class="page done"><h1>${gone ? '查不到這筆訂單' : '現在連不上網路'}</h1>
      <p>${gone ? '訂單編號可能不對。' : '還不知道付款結果，先不要再付一次。'}<br>付款有問題請 Email 給我們，附上訂單編號：</p><p class="wide-no">${esc(no)}</p>
      <button class="btn" id="again">再查一次</button><a class="btn ghost" href="mailto:${SELLER.email}?subject=${encodeURIComponent('Vanguard 訂單 ' + no)}">寫 Email 給我們</a></div>`;
    document.getElementById('again').onclick = () => viewDone(no, 0);
    return;
  }
  rememberOrder(o);
  if (o.status === 'paid') sessionStorage.removeItem('vg_draft_' + o.model);
  const m = byId(o.model);
  const dep = o.kind === 'deposit' && o.balance; const b = o.balance;
  const waiting = !o.cancel && (o.status === 'pending' || (dep && o.status === 'paid' && b.status === 'pending'));
  // 綠界說這筆還沒付（停在銀行頁、沒送出）：不用等滿 30 秒
  const unpaid = waiting && tries >= 3 && ['3d', 'unsent', 'wait'].includes(o.state);
  const polling = waiting && !unpaid && tries < 10;
  if (polling) setTimeout(() => { if (location.hash === '#/done/' + no) viewDone(no, tries + 1); }, 3000);
  else if (tries === 0 && (o.status === 'awaiting_atm' || (dep && b.status === 'awaiting_atm'))) setTimeout(() => { if (location.hash === '#/done/' + no) viewDone(no, 1); }, 0);
  const ST = { paid: '已付', awaiting_atm: '等待轉帳', pending: unpaid ? '還沒付' : '確認中', failed: '沒有成功', unpaid: '還沒付' };
  const rows = [['訂單編號', o.no, 2], ['型號', m ? m.card : o.item]];
  if (dep) rows.push(['總價', nt(o.total), 1], ['訂金', `${nt(o.amount)}・${ST[o.status] || o.status}`], ['尾款', `${nt(b.amount)}・${ST[b.status] || b.status}`]);
  else rows.push(['付款方式', o.applePay ? 'Apple Pay' : payName(o.pay)], ['金額', nt(o.amount), 1]);
  if (o.ship) { rows.push(['寄送', o.ship.by]); String(o.ship.no).split('、').forEach((x, i, a) => rows.push([a.length > 1 ? `第 ${i + 1} 箱單號` : '查件單號', x, 1])); }
  (o.invoices || []).forEach(x => rows.push([`${x.what}發票`, x.no, 1]));
  const box = `<div class="box">${rows.map(r => `<div><span>${r[0]}</span><span${r[2] ? ` class="wide${r[2] === 2 ? '-no' : ''}"` : ''}>${esc(r[1])}</span></div>`).join('')}</div>`;
  const test = o.test ? '<p class="testnote">這是綠界測試環境，沒有真的扣款。</p>' : '';
  const ok = `<div class="ok">${ICON.check}</div>`;
  const what = dep ? '訂金' : '';
  const retry = `<a class="btn" href="#/order/${esc(o.model)}">再試一次</a>`;
  const again1 = `<button class="btn" id="again">再查一次</button>`;
  const hold = '還沒收到付款結果，先不要再付一次。過幾分鐘再打開這頁，或 Email 給我們。';
  let head, body = '', balForm = '', action = '<a class="btn" href="#/list">回麥克風列表</a>';
  if (o.cancel) {
    head = '<h1>訂單已取消並退款</h1>';
    body = `<p>付過的錢全額退還。${o.pay === 'atm' ? '' : '信用卡退款會退回原卡，入帳時間依發卡銀行。'}</p>`;
  } else if (o.status === 'awaiting_atm' && atmExpired(o.atm)) {
    head = '<h1>轉帳期限過了</h1>';
    body = '<p>這個轉帳帳號已經失效，請不要再轉帳。<br>還想買的話，重新下單就好。</p>';
    action = retry.replace('再試一次', '重新下單');
  } else if (o.status === 'awaiting_atm') {
    head = `<h1>請在期限內轉帳${what}</h1>`;
    body = atmBox(o.atm, o.amount) + '<p>轉帳完成後會寄確認信給你，<br>這個帳號只給這筆訂單用。</p>';
  } else if (o.status === 'failed') {
    head = `<h1>${what}付款沒有成功</h1>`;
    body = `<p>${o.failMsg ? esc(o.failMsg) + '。<br>' : ''}沒有扣款，可以再試一次。</p>`;
    action = retry;
  } else if (o.status !== 'paid') {
    head = unpaid ? `<h1>${what}還沒有付款</h1>` : '<h1>正在確認付款結果</h1>';
    body = `<p>${unpaid ? '這筆沒有付完，沒有扣款，可以再試一次。' : polling ? '正在跟綠界確認，請稍候幾秒。' : hold}</p>`;
    action = unpaid ? retry : polling ? '' : again1;
  } else if (o.ship) {
    head = ok + '<h1>已經寄出</h1>';
    body = `<p>${esc(o.ship.by)}正在送到你家。${String(o.ship.no).includes('、') ? '<br>分兩箱寄，到的時間可能不一樣。' : ''}${o.ship.by === 'FedEx' ? '<br>海關會傳 EZ WAY 實名認證簡訊給你，請按確認。' : ''}<br>建議開箱時錄影，運送中撞壞可以馬上換新。</p>`;
  } else if (!dep) {
    head = ok + '<h1>付款完成</h1>';
    body = `<p>${m && m.stock ? `2 個工作天內用黑貓宅急便${twoBox(m)}寄出，寄出時會 Email 通知你。` : `我們會向美國原廠叫貨，約 ${ORDER_WEEKS} 週用 FedEx 寄出。`}<br>確認信和電子發票會寄到你的 Email。</p>`;
  } else if (b.status === 'paid') {
    head = ok + '<h1>全部付清</h1>';
    body = '<p>訂金和尾款都收到了，原廠會用 FedEx 直接寄到你家，寄出時會 Email 通知你。<br>海關會傳 EZ WAY 實名認證簡訊給你，請按確認。</p>';
  } else if (b.status === 'pending' && !unpaid) {
    head = '<h1>正在確認尾款</h1>';
    body = `<p>${polling ? '正在跟綠界確認，請稍候幾秒。' : hold}</p>`;
    action = polling ? '' : again1;
  } else if (b.status === 'awaiting_atm' && !atmExpired(b.atm)) {
    head = '<h1>請在期限內轉帳尾款</h1>';
    body = atmBox(b.atm, b.amount) + '<p>轉帳完成後會寄確認信給你，<br>這個帳號只給這筆尾款用。</p>';
  } else {
    // 訂金已付、尾款還沒付（或上次沒成功、轉帳期限過了）
    head = b.due ? '<h1>麥克風做好了，請付尾款</h1>' : ok + '<h1>訂金付款完成</h1>';
    body = b.due ? `<p>請在 ${esc(b.due.by)} 前付清尾款，<br>付清後原廠就用 FedEx 直接寄到你家。</p>`
      : `<p>我們會向美國原廠叫貨，約 ${ORDER_WEEKS} 週從美國寄出。<br>原廠寄出前會 Email 通知你，7 天內付清尾款，就用 FedEx 直接寄到你家。</p>`;
    const note = b.status === 'pending' ? '上次尾款沒有付完，沒有扣款，可以重新付。'
      : b.status === 'awaiting_atm' ? '上次的轉帳期限已經過了，請重新選擇付款方式。'
      : b.failMsg ? `上次尾款沒有成功（${esc(b.failMsg)}），沒有扣款。` : '';
    balForm = `<div class="balpay">
      <div class="label">付尾款</div>
      ${note ? `<p class="err">${note}</p>` : ''}
      <div class="radios">${payRadios(b.amount, 'card')}</div>
      <button class="btn" id="payBal">付尾款 ${nt(b.amount)}</button>
      ${b.due ? '' : '<p>可以現在付，也可以等寄出通知再回來這頁付。</p>'}
    </div>`;
  }
  if (balForm) action = action.replace('class="btn"', 'class="btn ghost"');
  app.innerHTML = `<div class="page done">${head}${body}${box}${balForm}${test}${action}</div>`;
  const again = document.getElementById('again'); if (again) again.onclick = () => viewDone(no, 0);
  app.querySelectorAll('.copy').forEach(c => c.onclick = async () => {
    let done = false; try { await navigator.clipboard.writeText(c.dataset.copy); done = true; } catch {}
    c.textContent = done ? '已複製' : COPY_FAIL; setTimeout(() => { c.textContent = '複製帳號'; }, 2000);
  });
  const payBal = document.getElementById('payBal');
  if (payBal) {
    let pay = 'card';
    app.querySelectorAll('.balpay button.radio').forEach(r => r.onclick = () => {
      pay = r.dataset.pay; app.querySelectorAll('.balpay .radio').forEach(x => x.classList.toggle('on', x === r));
      payBal.textContent = pay === 'atm' ? '取得尾款轉帳帳號' : `付尾款 ${nt(b.amount)}`;
    });
    payBal.onclick = () => {
      if (pay === 'atm') { busy(payBal, '正在前往綠界…'); postTo('/checkout-balance', { no: o.no, pay, back: location.origin + location.pathname }); return; }
      busy(payBal, '正在準備付款…');
      EcpayPaysheet.start({
        email: (store.get('buyer', {}).email || ''), item: (m ? m.card : o.item) + ' 尾款', amount: b.amount, subLabel: '尾款',
        extra: { kind: 'balance', parent: o.no }, back: location.origin + location.pathname,
        onPaid: () => viewDone(o.no, 0), onUnknown: () => viewDone(o.no, 0),
        onRefuse: r => { askBox(r.title || '現在不能付尾款', r.message, '知道了').then(() => viewDone(o.no, 0)); return true; },
      }).finally(() => { payBal.disabled = false; payBal.textContent = payBal.dataset.text; });
    };
  }
}

/* ---------- 試聽 / 聯絡 ---------- */
function viewListen() {
  const all = MODELS.flatMap(m => m.tracks.map((_, i) => ({ m, i })));
  app.innerHTML = `<div class="page list-page">
    <h1>LISTEN</h1><p class="sub">用 Vanguard 錄的作品</p>
    <div class="tracks" style="margin-top:26px">${all.map(({ m, i }) => trackRow(m, i).replace('</small>', `・${esc(m.card)}</small>`)).join('')}</div>
  </div>`;
  bindTracks();
}
const LINKS = {
  taiwan: [
    ['Instagram', '@vanguard_taiwanofficial', 'https://www.instagram.com/vanguard_taiwanofficial/'],
    ['Facebook', 'Vanguard Audio Lab Taiwan', 'https://www.facebook.com/Vanguardaudiolabtaiwan'],
  ],
  usa: [
    ['Website', 'vanguardaudiolabs.com', 'https://www.vanguardaudiolabs.com/'],
    ['Instagram', '@vanguardaudiolabs', 'https://www.instagram.com/vanguardaudiolabs'],
    ['Facebook', 'Vanguard Audio Labs', 'https://www.facebook.com/vanguardaudiolabs'],
  ],
};
function viewContact() {
  const orders = store.get('orders', []);
  const go1 = (href, t, sub) => `<a href="${href}"><span>${t}<small>${sub}</small></span><span class="arrow">›</span></a>`;
  const ext = ([t, sub, href]) => `<a href="${href}" target="_blank" rel="noopener"><span>${t}<small>${sub}</small></span><span class="arrow">↗</span></a>`;
  app.innerHTML = `<div class="page list-page">
    <h1>CONTACT</h1><p class="sub">Vanguard Audio Labs · Taiwan</p>
    <div class="sec"><div class="label">CUSTOMER SERVICE</div><p class="note">Orders, delivery, warranty · ${esc(SELLER.name)}</p>
      <div class="contact-list">${[
        ['Email', esc(SELLER.email), 'mailto:' + SELLER.email],
        ['Instagram DM', '@vanguard_taiwanofficial', 'https://ig.me/m/vanguard_taiwanofficial'],
        ...(!SELLER.phone ? [] : [['Phone', esc(SELLER.phone), 'tel:' + SELLER.phone.replace(/[^\d+]/g, '')]]),
      ].map(ext).join('')}</div></div>
    <div class="sec"><div class="label">VANGUARD TAIWAN</div><p class="note">Official distributor · Rabpit Audio</p>
      <div class="contact-list">${LINKS.taiwan.map(ext).join('')}</div></div>
    <div class="sec"><div class="label">VANGUARD AUDIO LABS</div><p class="note">Made in USA · Portland, Oregon &amp; Hatfield, Pennsylvania</p>
      <div class="contact-list">${LINKS.usa.map(ext).join('')}</div></div>
    ${orders.length ? `<div class="sec"><div class="label">MY ORDERS</div><div class="contact-list">
      ${orders.map(x => go1('#/done/' + esc(x.no), esc(byId(x.model) ? byId(x.model).card : x.model), esc(x.no))).join('')}
    </div></div>` : ''}
    <div class="sec"><div class="label">INFO</div><div class="contact-list">
      ${go1('#/terms', '購買須知', '付款、寄送、退貨、保固')}
      ${go1('#/privacy', '隱私權政策', '收集哪些資料、你的權利')}
    </div></div>
  </div>`;
}

/* ---------- 購買須知 / 隱私權政策 ---------- */
const docPage = (title, body) => {
  app.innerHTML = `<div class="page doc">${BACK_BTN}<h1>${title}</h1><p class="ver">版本 ${TERMS_VERSION}</p>${body}</div>`;
  app.querySelector('.back').onclick = back;
};
const sellerRows = () => `<div class="rows">
  <div><span>公司名稱</span><span>${todo(SELLER.name)}</span></div>
  <div><span>統一編號</span><span>${todo(SELLER.taxId)}</span></div>
  <div><span>負責人</span><span>${todo(SELLER.rep)}</span></div>
  <div><span>地址</span><span>${todo(SELLER.addr)}</span></div>
  ${SELLER.phone ? `<div><span>客服電話</span><span>${esc(SELLER.phone)}</span></div>` : ''}
  <div><span>客服信箱</span><span>${todo(SELLER.email)}</span></div>
  <div><span>Instagram</span><span>@vanguard_taiwanofficial</span></div>
</div>`;

function viewTerms() {
  docPage('購買須知', `
  <p>下單前請看完這頁。付款時勾選「同意」，就表示你看過也同意以下內容。</p>

  <h2>1. 賣家是誰</h2>${sellerRows()}

  <h2>2. 價格</h2>
  <ul><li>App 上的價格都含稅、含運，台灣本島、離島都免運。向原廠叫貨的型號，進口關稅和國際運費也都含在價格裡，不會另外收。</li>
  <li>價格以你下單付款當下顯示的為準。</li>
  <li>只寄送台灣地址。</li></ul>

  <h2>3. 現貨與寄送</h2>
  <ul><li>現貨：${MODELS.filter(x => x.stock).map(x => esc(x.card)).join('、')}。付款後 2 個工作天內（不含週末、國定假日），用黑貓宅急便寄到你填的地址。寄出時會 Email 通知你。</li>
  ${MODELS.filter(twoBox).map(x => `<li>${esc(x.card)} 一組分兩箱寄，兩箱的查件單號都會給你。</li>`).join('')}
  <li>商品寄出時都有保價。收到時請當著送貨員或開箱時錄影；外箱或商品有撞壞，請在收到後 24 小時內傳照片或影片給我們，我們跟物流求償，直接換新給你。</li></ul>

  <h2>4. 付款方式</h2>
  <ul><li>透過綠界科技付款：信用卡一次付清、Apple Pay，或 ATM 轉帳。不提供分期。</li>
  <li>卡號是在 App 裡綠界提供的欄位輸入，直接送到綠界加密。我們看不到、也不會保存你的卡號。</li>
  <li>ATM 單筆上限 ${nt(ATM_MAX)}，超過只能用信用卡或 Apple Pay。轉帳帳號 3 天內有效，每筆訂單一個帳號。</li></ul>

  <h2>5. ${MODELS.filter(x => x.ask).map(x => esc(x.card)).sort().join('、')} 怎麼買</h2>
  <ul><li>這兩支要向美國原廠叫貨，現在不能在 App 直接下單，請先用 Email 詢問。</li>
  <li>交期、付款方式和取消規則，會在你付款前用 Email 講清楚。</li></ul>

  <h2>6. 7 天鑑賞期（無條件退貨）</h2>
  <ul><li>依消費者保護法，收到商品的隔天起 7 天內，你可以不說理由退貨。</li>
  <li>鑑賞期是讓你檢查、試用，不是試用期滿可以隨便用。退回時請保持商品、配件、說明書、包裝完整。</li>
  <li>請先聯絡我們，我們會安排收件。</li>
  <li>我們收到退回的商品後 15 天內退款：信用卡退回原卡，ATM 轉帳退到你提供的帳戶。</li></ul>

  <h2>7. 保固、換新與維修</h2>
  <ul><li>保固期間：${esc(SELLER.warranty)}，從你收到商品那天算，限原購買人，請保留訂單編號。保固依美國 Vanguard Audio Labs 原廠的保固條件。</li>
  <li>我們不在台灣維修，所有維修都寄回美國原廠。有任何問題請先 Email 聯絡我們，附上訂單編號、故障情形的照片或影片，不用自己跟原廠聯絡。</li>
  <li>收到商品 ${SELLER.replaceDays} 天內，產品本身的故障：我們直接換一支全新的給你，運費我們付。需要向原廠重新叫貨的型號，新品到貨前先借你備用麥克風。</li>
  <li>${SELLER.replaceDays} 天後、保固期內，產品本身的故障：寄回美國原廠免費維修，台灣和美國之間的來回運費我們付。連同運送通常需要 4–8 週，維修期間借你備用麥克風（不一定是同型號）；修好的送到後，請在 7 天內把備用麥克風寄還給我們。</li>
  <li>是不是產品本身的故障，以美國原廠檢測的結果為準，原廠會附檢測說明。</li>
  <li>人為造成的（摔落、撞擊、進水、受潮、接錯電源、自行拆修或改裝），不在保固範圍。可以付費送原廠維修：原廠維修費加上來回運費，修之前先報價給你，你同意才修；不修的話，只收寄回給你的運費。</li>
  <li>真空管是消耗品（V13、V14、V24），長時間連續開機會縮短壽命。真空管保固 90 天；超過 90 天的老化或故障不保固，可以付費更換。</li>
  <li>台灣潮濕，麥克風不用時請放進防潮箱（濕度 40–50%）。沒有防潮造成的受潮故障（例如振膜受潮、雜音、發霉），算人為造成。</li></ul>

  <h2>8. 發票</h2>
  <ul><li>由${esc(SELLER.name)}開立電子發票。付款成功後開立，一筆訂單一張。</li>
  <li>下單時可以選：寄到 Email、存到手機條碼、公司報帳（打統一編號），或捐贈。</li>
  <li>手機條碼、統一編號或捐贈碼有誤被退回時，會改成寄到你的 Email，不會漏開。</li>
  <li>退款時，我們會作廢或開立折讓單。</li></ul>

  <h2>9. 有爭議怎麼辦</h2>
  <ul><li>請先 Email 聯絡我們，我們會在 3 個工作天內回覆。</li>
  <li>也可以撥打消費者服務專線 1950，或向你所在縣市的消費者保護官申訴。</li>
  <li>本須知適用中華民國法律。</li></ul>

  <h2>10. 個人資料</h2>
  <p>我們怎麼收集、使用你的資料，以及你有哪些權利，請看 <a class="textlink" href="#/privacy">隱私權政策</a>。</p>
  `);
}

function viewPrivacy() {
  docPage('隱私權政策', `
  <p>依個人資料保護法第 8 條，我們在收集你的資料前，先告訴你以下事項。</p>

  <h2>1. 誰收集你的資料</h2>${sellerRows()}

  <h2>2. 為什麼收集</h2>
  <ul><li>處理你的訂單、收款、寄送、開發票、出貨通知、售後與保固。</li>
  <li>法定目的代號：069 契約、類似契約或其他法律關係事務；090 消費者、客戶管理與服務；148 網路購物及其他電子商務服務。</li>
  <li>不會拿來寄廣告，也不會賣給任何人。</li></ul>

  <h2>3. 收集哪些資料</h2>
  <ul><li>你填的：姓名、手機號碼、收件地址、Email。</li>
  <li>訂單資料：型號、金額、付款方式、付款結果、ATM 轉帳帳號。</li>
  <li>發票資料（你有選才有）：手機條碼、公司統一編號和抬頭、捐贈碼。</li>
  <li>你寫 Email 給我們時，信裡寫的內容。</li>
  <li>不收集：信用卡卡號、身分證字號、生日。</li></ul>

  <h2>4. 會給誰（只給完成訂單需要的）</h2>
  <ul><li>綠界科技：處理付款。</li>
  <li>物流公司（${esc(SELLER.courier)}）：寄送商品，只給姓名、電話、地址。向原廠叫貨的型號，也會給美國原廠同樣的寄件資料，由原廠寄出。</li>
  <li>Email 寄送服務（Resend）：寄付款確認、轉帳資訊、寄出和退款通知。</li>
  <li>Google（Gmail）：你寫 Email 給我們時，信會存在這裡。</li>
  <li>綠界科技電子發票：開立發票（統一編號、手機條碼也只用在這裡）。</li>
  <li>Cloudflare：存放訂單資料的伺服器，可能位在台灣以外的地區。</li>
  <li>法律要求時（例如法院、檢察機關依法調取）。</li></ul>

  <h2>5. 保存多久</h2>
  <ul><li>訂單和帳務資料依商業會計法，從年度結束算起保存 5 年，期滿自動刪除。</li>
  <li>沒有付款的訂單，6 個月後自動刪除。</li></ul>

  <h2>6. 你的權利</h2>
  <p>依個人資料保護法第 3 條，你隨時可以要求：</p>
  <ul><li>查詢或閱覽你的資料。</li>
  <li>給你一份複本。</li>
  <li>補充或更正。</li>
  <li>停止收集、處理或利用。</li>
  <li>刪除。</li></ul>
  <p>用 Email（${todo(SELLER.email)}）告訴我們，附上訂單編號。查詢、閱覽、複本在 15 天內處理；更正、停止、刪除在 30 天內處理。需要延長時會先告訴你原因，最多再延 15 天或 30 天。</p>
  <p>法律規定要保存的資料（例如帳務、發票），在保存期間內無法刪除，但我們會停止其他用途。</p>

  <h2>7. 不提供資料會怎樣</h2>
  <p>你可以不提供，但我們就無法完成訂單、寄送和開發票。</p>

  <h2>8. 這支手機上存了什麼</h2>
  <ul><li>為了下次不用重填，這個 App 會在你的手機存：姓名、電話、地址、Email、發票資料、收藏的型號、訂單編號，和最後一次付款的明細（不含卡號）。</li>
  <li>這些只存在你的手機，按下面的按鈕就能全部清掉。</li>
  <li>App 沒有廣告追蹤或分析工具。字型由 Google Fonts 載入，Google 會看到你的連線位址。</li></ul>
  <button class="btn ghost" id="wipe">清除這支手機上的資料</button>

  <h2>9. 安全</h2>
  <ul><li>全程使用加密連線（HTTPS）。</li>
  <li>訂單查詢頁只顯示編號、型號、金額，不顯示你的姓名、電話、地址。</li>
  <li>賣家後台需要密碼才能進入。</li></ul>

  <h2>10. 修改</h2>
  <p>內容有修改時，會更新上方的版本日期，並在 App 公告。</p>
  `);
  document.getElementById('wipe').onclick = () => {
    if (!confirm('要清除這支手機上的姓名、電話、地址、Email、收藏和訂單編號嗎？\n（不會取消你的訂單）')) return;
    Object.keys(localStorage).filter(k => k.startsWith('vg_') || k.startsWith('ecpg:')).forEach(k => localStorage.removeItem(k));
    Object.keys(sessionStorage).filter(k => k.startsWith('vg_')).forEach(k => sessionStorage.removeItem(k));
    const b = document.getElementById('wipe'); b.textContent = '已清除'; b.disabled = true;
  };
}

/* ---------- 播放器 ---------- */
const audio = document.getElementById('audio');
const pl = { box: document.getElementById('player'), btn: document.getElementById('playerBtn'), title: document.getElementById('playerTitle'), sub: document.getElementById('playerSub'), prog: document.getElementById('playerProg') };
const player = { key: null };
function togglePlay(key) {
  const [id, i] = key.split(':'); const t = byId(id).tracks[+i];
  if (player.key === key) { audio.paused ? audio.play() : audio.pause(); return; }
  player.key = key; audio.src = t.src; audio.play().catch(() => {});
  pl.title.textContent = t.title; pl.sub.textContent = `${t.sub}・${byId(id).card}`; pl.box.hidden = false; placePlayer();
}
function syncPlay() {
  const on = !audio.paused;
  pl.btn.classList.toggle('on', on);
  document.querySelectorAll('.track').forEach(b => b.querySelector('.play').classList.toggle('on', on && b.dataset.key === player.key));
}
audio.addEventListener('play', syncPlay); audio.addEventListener('pause', syncPlay); audio.addEventListener('ended', syncPlay);
audio.addEventListener('timeupdate', () => { pl.prog.style.width = (audio.duration ? audio.currentTime / audio.duration * 100 : 0) + '%'; });
pl.btn.onclick = () => audio.paused ? audio.play() : audio.pause();
document.getElementById('playerClose').onclick = () => { audio.pause(); pl.box.hidden = true; player.key = null; syncPlay(); };
function placePlayer() {
  const r = location.hash;
  const hide = r.startsWith('#/order') || r.startsWith('#/done') || r === '#/terms' || r === '#/privacy' || r === '' || r === '#/';
  if (player.key) pl.box.hidden = hide;
  if (hide && !audio.paused && (r.startsWith('#/order') || r.startsWith('#/done'))) audio.pause();
  pl.box.classList.toggle('low', r.startsWith('#/p/'));
}

/* ---------- 分頁島：選中的玻璃滑到目前的分頁 ---------- */
const TABS = ['home', 'list', 'listen', 'contact'];
let tabNow = null;
function setTab(tab) {
  const wasHidden = tabbar.hidden;
  tabbar.hidden = !tab;
  if (!tab) { tabNow = null; return; }
  tabbar.querySelectorAll('a').forEach(x => x.classList.toggle('on', x.dataset.tab === tab));
  const i = TABS.indexOf(tab);
  tabbar.classList.toggle('noanim', wasHidden);
  if (!wasHidden && tabNow && tabNow !== tab) {
    tabbar.classList.add('moving');
    clearTimeout(setTab.t); setTab.t = setTimeout(() => tabbar.classList.remove('moving'), 220);
  }
  tabbar.style.setProperty('--i', i);
  if (wasHidden) requestAnimationFrame(() => tabbar.classList.remove('noanim'));
  tabNow = tab;
}

/* ---------- 路由 ---------- */
let depth = 0;
function go(h, replace) { if (replace) location.replace(h); else location.hash = h; }
function back() { if (depth > 0) history.back(); else go('#/list', true); }
function route() {
  const h = location.hash || '#/';
  const [, a, b] = h.split('/');
  const tab = !a ? null : a === 'list' ? 'list' : a === 'listen' ? 'listen' : a === 'contact' ? 'contact' : null;
  setTab(tab);
  document.body.style.overflow = !a ? 'hidden' : '';
  if (!a) viewHome();
  else if (a === 'list') viewList();
  else if (a === 'p') viewProduct(b);
  else if (a === 'order') viewOrder(b);
  else if (a === 'done') viewDone(b);
  else if (a === 'listen') viewListen();
  else if (a === 'contact') viewContact();
  else if (a === 'terms') viewTerms();
  else if (a === 'privacy') viewPrivacy();
  else viewHome();
  window.scrollTo(0, 0);
  placePlayer();
  fitBottomBar();
}
// 底部固定的付款列／購買列：內容最後要留出跟它一樣高的空間，才不會被蓋住（訂金那種比較高）
let barObs;
function fitBottomBar() {
  if (barObs) barObs.disconnect();
  const bar = app.querySelector('.total, .buybar'), page = app.firstElementChild;
  if (!bar || !page) return;
  const fit = () => { page.style.paddingBottom = (bar.getBoundingClientRect().height + 32) + 'px'; };
  fit();
  if (window.ResizeObserver) { barObs = new ResizeObserver(fit); barObs.observe(bar); }
}
window.addEventListener('hashchange', () => { depth++; route(); });
// 信用卡 3D 驗證完回到 App（網址帶 ?ecpg_no=…）：直接打開那筆訂單的完成頁，由完成頁確認結果。
// 中間墊一頁列表：付完按「上一頁」會回到列表，不會退回銀行頁（那頁會說「交易失敗，請重新下單」，害人再付一次）
const bankBack = EcpayPaysheet.takeReturn();
if (bankBack) {
  const u = location.pathname + location.search;
  const here = u + '#/done/' + bankBack.no;
  const pad = () => { history.replaceState(null, '', u + '#/list'); history.pushState(null, '', here); depth = 1; };
  pad();
  // iPhone Safari 會跳過「客人沒碰過畫面」時加的那一頁，所以第一次碰畫面時再墊一次
  const touched = e => {
    if (navigator.userActivation && !navigator.userActivation.isActive) return;
    ['touchend', 'click', 'keydown'].forEach(t => window.removeEventListener(t, touched, true));
    if (location.hash === '#/done/' + bankBack.no) pad();
  };
  ['touchend', 'click', 'keydown'].forEach(t => window.addEventListener(t, touched, true));
}
route();
// 去了銀行頁、沒有走完就回來（按返回，或關掉 App 之後再打開）：先問綠界這筆付了沒，再告訴客人可不可以再付
async function afterBank(no) {
  if (!no || location.hash === '#/done/' + no) return;
  EcpayPaysheet.banner('正在確認剛才那筆付款…');
  const x = await EcpayPaysheet.settle(no, 2);
  if (x.state === 'none') return EcpayPaysheet.banner('剛才的付款沒有完成，沒有扣款。可以再付一次。');
  if (document.getElementById('ecpg-sheet')) EcpayPaysheet.closeSheet();
  go('#/done/' + no);
}
window.addEventListener('ecpaypaysheet:back', e => afterBank(e.detail && e.detail.no));
if (!bankBack) afterBank(EcpayPaysheet.takeLeft());
// 現貨賣完的型號
fetch(API + '/stock', { cache: 'no-store' }).then(r => r.json()).then(r => {
  (r.soldOut || []).forEach(id => SOLD.add(id));
  const [, a, b] = location.hash.split('/');
  if (SOLD.size && (a === 'list' || ((a === 'p' || a === 'order') && SOLD.has(b)))) route();
}).catch(() => {});
