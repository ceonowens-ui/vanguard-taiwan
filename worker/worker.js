/*
 * Vanguard 台灣購買 — 綠界金流後台（Cloudflare Worker）
 *
 *  POST /checkout          App 送出訂單 → 存訂單 → 自動轉到綠界付款頁（向原廠叫貨的型號先付 30% 訂金）
 *  POST /checkout-balance  訂金付清後付尾款
 *  POST /ecpg/…            信用卡：綠界站內付 2.0 付款面板（見下面 1c）；ATM 照舊走 /checkout
 *  POST /ecpay/notify      綠界「伺服器」付款通知（ReturnURL）→ 驗簽後改成已付款
 *  POST /ecpay/atm-info    綠界「伺服器」ATM 取號通知（PaymentInfoURL）
 *  POST /ecpay/result      綠界把買家帶回來（信用卡，OrderResultURL）→ 驗簽 → 回 App 完成頁
 *  POST /ecpay/atm-back    綠界把買家帶回來（ATM 取號完成，ClientRedirectURL）→ 驗簽 → 回 App 完成頁
 *  GET  /order/:no         App 完成頁查訂單狀態（不回傳個資）
 *  GET  /admin?key=…       賣家看全部訂單
 *  POST /admin/invoice     賣家補開／作廢發票（要 ADMIN_KEY）
 *
 * 金額一律由這裡的 MODELS 決定，不信前端。
 * 環境變數：ECPAY_ENV(stage|prod) ECPAY_MERCHANT_ID ECPAY_HASH_KEY ECPAY_HASH_IV
 *          APP_ORIGINS(允許回跳的 App 網址，逗號分隔) ADMIN_KEY
 *          RESEND_API_KEY RESEND_FROM SELLER_EMAIL（選用：寄確認信）
 *          INV_ENV(stage|prod) INV_MERCHANT_ID INV_HASH_KEY INV_HASH_IV（綠界電子發票，夏米爾企業社開立）
 * KV 綁定：ORDERS
 */

const MODELS = {
  // stock：台灣現貨（付全額、2 個工作天內黑貓寄出）；沒有 stock 的向美國原廠叫貨（先付 30% 訂金，約 2 週 FedEx 直送）
  V13: { name: 'Vanguard V13 GEN2', price: 42800, stock: true },
  V24: { name: 'Vanguard V24', price: 308900 },
  V14: { name: 'Vanguard V14', price: 173900 },
  V1S: { name: 'Vanguard V1S + LOLLI GEN2', price: 69900, stock: true },
  V1: { name: 'Vanguard V1 + LOLLI GEN2', price: 36900, stock: true },
};
const ATM_EXPIRE_DAYS = 3;
// 綠界 ATM 單筆有上限：測試站 NT$173,900 可以、NT$308,900 不行，所以 20 萬以上只開放刷卡
const ATM_MAX = 200000;
// CÉON 2026-12-08：向原廠叫貨的型號（V14、V24）先付總價 30% 訂金，原廠寄出前付尾款（App 也有同樣規則）
const DEPOSIT_RATE = 0.3;
// 購買須知／隱私權政策的版本（App 送出時要帶同一個版本，代表買家同意的是這一版）
const TERMS_VERSION = '2026-12-08';

/* ---------- 綠界 ---------- */
function ecpayConfig(env) {
  const prod = String(env.ECPAY_ENV || 'stage').toLowerCase() === 'prod';
  return {
    prod,
    action: (prod ? 'https://payment.ecpay.com.tw' : 'https://payment-stage.ecpay.com.tw') + '/Cashier/AioCheckOut/V5',
    merchantId: env.ECPAY_MERCHANT_ID || '',
    hashKey: env.ECPAY_HASH_KEY || '',
    hashIV: env.ECPAY_HASH_IV || '',
  };
}
function ecpayUrlEncode(s) {
  // 跟 CHANCE 後台同一套（已對過綠界官方範例）：- _ . ! * ( ) 不編碼，空白變 +，全部小寫
  return encodeURIComponent(s).replace(/%20/g, '+').replace(/~/g, '%7E').replace(/'/g, '%27').toLowerCase();
}
async function checkMac(params, hashKey, hashIV) {
  const keys = Object.keys(params).filter(k => k !== 'CheckMacValue')
    .sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0));
  const raw = 'HashKey=' + hashKey + '&' + keys.map(k => k + '=' + params[k]).join('&') + '&HashIV=' + hashIV;
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ecpayUrlEncode(raw)));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}
async function readSigned(request, env) {
  const params = Object.fromEntries(new URLSearchParams(await request.text()));
  const cfg = ecpayConfig(env);
  const ok = !!params.CheckMacValue && String(params.CheckMacValue).toUpperCase() === await checkMac(params, cfg.hashKey, cfg.hashIV);
  return { params, ok };
}
function twTime(d = new Date()) {
  const t = new Date(d.getTime() + 8 * 3600e3); const p = n => String(n).padStart(2, '0');
  return `${t.getUTCFullYear()}/${p(t.getUTCMonth() + 1)}/${p(t.getUTCDate())} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}:${p(t.getUTCSeconds())}`;
}
function newTradeNo() {
  const t = new Date(Date.now() + 8 * 3600e3);
  const ymd = String(t.getUTCFullYear()).slice(2) + String(t.getUTCMonth() + 1).padStart(2, '0') + String(t.getUTCDate()).padStart(2, '0');
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const r = crypto.getRandomValues(new Uint8Array(8));
  return 'VG' + ymd + [...r].map(b => abc[b % abc.length]).join(''); // 16 碼
}

/* ---------- 小工具 ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const okText = () => new Response('1|OK', { headers: { 'content-type': 'text/plain' } });
const html = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
function origins(env) { return String(env.APP_ORIGINS || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean); }
function safeBack(env, back) {
  const list = origins(env);
  try { const u = new URL(back); if (list.includes(u.origin)) return u.origin + u.pathname.replace(/[^/]*$/, ''); } catch {}
  return (list[0] || '') + '/';
}
function cors(request, env) {
  const o = request.headers.get('Origin') || '';
  return origins(env).includes(o) ? { 'Access-Control-Allow-Origin': o, Vary: 'Origin' } : {};
}
const json = (obj, status, request, env) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cors(request, env) } });
function page(title, msg, back) {
  return html(`<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;background:#000;color:#fff;font-family:system-ui,'Noto Sans TC',sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center;padding:24px">
<div><p style="font-size:18px;line-height:1.7">${esc(msg)}</p>${back ? `<p style="margin-top:28px"><a href="${esc(back)}" style="color:#000;background:#fff;padding:14px 30px;border-radius:28px;text-decoration:none;font-size:16px">回到 App</a></p>` : ''}</div></body></html>`);
}
function redirectPage(to) {
  return html(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="0;url=${esc(to)}"></head>
<body style="background:#000"><script>location.replace(${JSON.stringify(to)})</script></body></html>`);
}
const getOrder = async (env, no) => { const r = await env.ORDERS.get('order:' + no); return r ? JSON.parse(r) : null; };
const putOrder = (env, o) => env.ORDERS.put('order:' + o.no, JSON.stringify(o));

/* ---------- 共用：產生綠界付款頁 ---------- */
async function ecpayForm(env, url, t) {
  const cfg = ecpayConfig(env);
  const params = {
    MerchantID: cfg.merchantId,
    MerchantTradeNo: t.no,
    MerchantTradeDate: twTime(),
    PaymentType: 'aio',
    TotalAmount: String(t.amount),
    TradeDesc: 'Vanguard Taiwan Order',
    ItemName: t.itemName,
    ReturnURL: url.origin + '/ecpay/notify',
    ChoosePayment: t.pay === 'atm' ? 'ATM' : 'Credit',
    EncryptType: '1',
    ClientBackURL: t.clientBack,
    CustomField1: t.model,
  };
  if (t.pay === 'card') {
    params.OrderResultURL = url.origin + '/ecpay/result';
  } else {
    params.ExpireDate = String(ATM_EXPIRE_DAYS);
    params.PaymentInfoURL = url.origin + '/ecpay/atm-info';
    params.ClientRedirectURL = url.origin + '/ecpay/atm-back';
  }
  params.CheckMacValue = await checkMac(params, cfg.hashKey, cfg.hashIV);
  const inputs = Object.entries(params).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join('');
  return html(`<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>前往綠界付款</title></head>
<body style="margin:0;background:#000;color:#fff;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh">
<form method="post" action="${cfg.action}">${inputs}<noscript><button style="font-size:18px;padding:14px 30px">前往綠界付款</button></noscript></form>
<p style="font-size:17px">正在前往綠界安全付款頁…</p><script>document.forms[0].submit()</script></body></html>`);
}
const cfgReady = env => { const c = ecpayConfig(env); return !!(c.merchantId && c.hashKey && c.hashIV); };
const depositOf = m => (m.stock ? 0 : Math.round(m.price * DEPOSIT_RATE / 100) * 100);

/* ---------- 綠界 B2C 電子發票（夏米爾企業社開立，做法同 CHANCE 正式後台 m61/m70） ----------
 * 每收到一筆錢就開一張：全額一張；訂金一張、尾款一張（預收款收到就要開發票）。
 * 客人在預購頁選：寄到 Email（預設，綠界載具）／手機條碼／統一編號／捐贈碼。
 * 手機條碼、統編、捐贈碼被綠界退回 → 自動改開「寄到 Email」，客人一定拿得到發票。
 * 結果記在 KV「inv:<綠界交易編號>」。開失敗不影響付款，後台可以按「補開」。
 * stage：沒設金鑰就用綠界公開測試帳號（假發票，不報稅、不寄信）。prod：INV_ENV=prod 且三個金鑰都設好才開。 */
const INV_STAGE_PUBLIC = { merchantId: '2000132', hashKey: 'ejCk326UnaZWKisg', hashIV: 'q9jcZX8Ib9LM8wYk' };
function invConfig(env) {
  const mode = String(env.INV_ENV || '').toLowerCase();
  const own = !!(env.INV_MERCHANT_ID && env.INV_HASH_KEY && env.INV_HASH_IV);
  if (mode === 'prod') return own ? { mode, base: 'https://einvoice.ecpay.com.tw', merchantId: String(env.INV_MERCHANT_ID), hashKey: String(env.INV_HASH_KEY), hashIV: String(env.INV_HASH_IV) } : null;
  if (mode === 'stage') return { mode, base: 'https://einvoice-stage.ecpay.com.tw', ...(own ? { merchantId: String(env.INV_MERCHANT_ID), hashKey: String(env.INV_HASH_KEY), hashIV: String(env.INV_HASH_IV) } : INV_STAGE_PUBLIC) };
  return null;
}
const invUrlEnc = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const invKey = (cfg, use) => crypto.subtle.importKey('raw', new TextEncoder().encode(cfg.hashKey), { name: 'AES-CBC' }, false, [use]);
async function invEncrypt(cfg, obj) { // 綠界：JSON → urlencode → AES-128-CBC → Base64
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv: new TextEncoder().encode(cfg.hashIV) }, await invKey(cfg, 'encrypt'), new TextEncoder().encode(invUrlEnc(JSON.stringify(obj)))));
  let bin = ''; ct.forEach(b => { bin += String.fromCharCode(b); }); return btoa(bin);
}
async function invDecrypt(cfg, b64) {
  const bin = Uint8Array.from(atob(String(b64)), c => c.charCodeAt(0));
  const pt = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-CBC', iv: new TextEncoder().encode(cfg.hashIV) }, await invKey(cfg, 'decrypt'), bin));
  return JSON.parse(decodeURIComponent(pt.replace(/\+/g, '%20')));
}
async function invCall(cfg, path, data, timeoutMs = 12e3) {
  const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const body = { MerchantID: cfg.merchantId, RqHeader: { Timestamp: Math.floor(Date.now() / 1e3) }, Data: await invEncrypt(cfg, { MerchantID: cfg.merchantId, ...data }) };
    const r = await fetch(cfg.base + '/B2CInvoice/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ac.signal });
    const j = await r.json();
    if (String(j.TransCode) !== '1') return { RtnCode: -1, RtnMsg: 'trans ' + (j.TransMsg || j.TransCode || r.status) };
    return j.Data ? await invDecrypt(cfg, j.Data) : { RtnCode: -1, RtnMsg: 'no data' };
  } catch (e) {
    return { RtnCode: -1, RtnMsg: 'network ' + String((e && e.message) || e).slice(0, 80) };
  } finally { clearTimeout(tm); }
}
function invClean(f) { // 預購頁送來的發票方式；不認得就當「寄到 Email」
  const t = String(f.invT || ''); const v = String(f.invV || '').trim();
  if (t === 'bar') { const b = v.toUpperCase(); return /^\/[0-9A-Z+\-.]{7}$/.test(b) ? { t, v: b } : { err: '手機條碼格式不對：/ 開頭，共 8 碼' }; }
  if (t === 'ubn') return /^\d{8}$/.test(v) ? { t, v, n: String(f.invN || '').trim().slice(0, 60) } : { err: '統一編號要 8 碼數字' };
  if (t === 'love') return /^\d{3,7}$/.test(v) ? { t, v } : { err: '捐贈碼是 3 到 7 碼數字' };
  return { t: 'mail' };
}
function invData(t, o, req) {
  const amt = Math.round(Number(t.amount) || 0);
  const what = t.kind === 'deposit' ? ' 訂金' : t.kind === 'balance' ? ' 尾款' : '';
  const d = {
    RelateNumber: t.no, CustomerID: '', CustomerIdentifier: '', CustomerName: String(o.name || '').slice(0, 60), CustomerAddr: '', CustomerPhone: '', CustomerEmail: String(o.email || '').slice(0, 80),
    ClearanceMark: '', Print: '0', Donation: '0', LoveCode: '', CarrierType: '1', CarrierNum: '', TaxType: '1', SalesAmount: amt,
    InvoiceRemark: '訂單編號 ' + o.no, InvType: '07', vat: '1',
    Items: [{ ItemSeq: 1, ItemName: (o.item + what).slice(0, 100), ItemCount: 1, ItemWord: '支', ItemPrice: amt, ItemAmount: amt, ItemRemark: '' }],
  };
  if (req.t === 'bar') { d.CarrierType = '3'; d.CarrierNum = req.v; }
  else if (req.t === 'ubn') { d.CustomerIdentifier = req.v; if (req.n) d.CustomerName = req.n; } // 統編＋綠界載具：電子檔寄 Email
  else if (req.t === 'love') { d.Donation = '1'; d.LoveCode = req.v; d.CarrierType = ''; }
  return d;
}
async function invGet(env, no) { try { return JSON.parse((await env.ORDERS.get('inv:' + no)) || 'null'); } catch { return null; } }
async function invIssue(env, no, force) {
  const cfg = invConfig(env); if (!cfg) return { ok: false, error: 'inv_off' };
  let rec = await invGet(env, no);
  if (rec && rec.no && !rec.voided) return { ok: true, already: true, rec };
  if (rec && rec.voided && !force) return { ok: false, error: 'voided' };
  if (rec && rec.busy && Date.now() - rec.busy < 60e3 && !force) return { ok: false, error: 'busy' };
  const t = await getOrder(env, no);
  if (!t || t.status !== 'paid' || !(t.amount > 0)) return { ok: false, error: 'not_paid' };
  const o = t.kind === 'balance' ? await getOrder(env, t.parent) : t;
  if (!o) return { ok: false, error: 'no_order' };
  const req = o.invReq && o.invReq.t ? o.invReq : { t: 'mail' };
  const tried = !!(rec && rec.tries);
  const old = rec && rec.voided ? { prev: [...((rec && rec.prev) || []), { no: rec.no, voided: rec.voided }] } : {};
  rec = { ...(rec && !rec.voided ? rec : {}), ...old, tradeNo: no, order: o.no, amount: t.amount, kind: t.kind || 'full', req, mode: cfg.mode, busy: Date.now(), tries: ((rec && rec.tries) || 0) + 1 };
  await env.ORDERS.put('inv:' + no, JSON.stringify(rec));
  let r = null; let used = req;
  // 作廢後重開要用新的關聯號碼（綠界同一個號碼只能開一次）
  const relate = rec.prev && rec.prev.length ? no + 'R' + rec.prev.length : no;
  if (tried && !rec.prev) { // 上次可能開成功但沒收到回覆：先查，查到就不重開
    const g = await invCall(cfg, 'GetIssue', { RelateNumber: relate });
    if (String(g.RtnCode) === '1' && g.IIS_Number && String(g.IIS_Invalid_Status || '0') !== '1') r = { RtnCode: 1, InvoiceNo: g.IIS_Number, InvoiceDate: g.IIS_Create_Date, RandomNumber: g.IIS_Random_Number, found: true };
  }
  if (!r) {
    r = await invCall(cfg, 'Issue', { ...invData(t, o, req), RelateNumber: relate });
    if (String(r.RtnCode) !== '1' && req.t !== 'mail' && Number(r.RtnCode) !== -1) { // 綠界退回手機條碼／統編／捐贈碼 → 改開寄到 Email
      rec.firstErr = String(r.RtnMsg || r.RtnCode).slice(0, 200); used = { t: 'mail' };
      r = await invCall(cfg, 'Issue', { ...invData(t, o, used), RelateNumber: relate });
    }
  }
  delete rec.busy;
  if (String(r.RtnCode) === '1' && r.InvoiceNo) Object.assign(rec, { no: r.InvoiceNo, date: r.InvoiceDate || '', rnd: r.RandomNumber || '', used, at: new Date().toISOString(), err: null, voided: null });
  else Object.assign(rec, { err: String(r.RtnMsg || r.RtnCode).slice(0, 200), errAt: new Date().toISOString() });
  await env.ORDERS.put('inv:' + no, JSON.stringify(rec));
  console.log('invoice', no, rec.no ? 'issued ' + rec.no : 'error ' + rec.err);
  return rec.no ? { ok: true, rec } : { ok: false, error: rec.err, rec };
}
async function invVoid(env, no, reason) {
  const cfg = invConfig(env); if (!cfg) return { ok: false, error: 'inv_off' };
  const rec = await invGet(env, no); if (!rec || !rec.no) return { ok: false, error: 'no_invoice' };
  if (rec.voided) return { ok: true, already: true, rec };
  const r = await invCall(cfg, 'Invalid', { InvoiceNo: rec.no, InvoiceDate: String(rec.date || '').slice(0, 10), Reason: String(reason || '退款').slice(0, 20) });
  if (String(r.RtnCode) !== '1') return { ok: false, error: String(r.RtnMsg || r.RtnCode).slice(0, 200) };
  rec.voided = new Date().toISOString();
  await env.ORDERS.put('inv:' + no, JSON.stringify(rec));
  return { ok: true, rec };
}
function invKick(env, ctx, no) { // 付款成功後在背景開發票；失敗不影響付款，後台可補開
  if (!no || !invConfig(env)) return;
  const p = invIssue(env, no).catch(e => console.log('invoice error', no, String((e && e.message) || e)));
  if (ctx && ctx.waitUntil) ctx.waitUntil(p);
}
function atmExpired(atm) {
  if (!atm || !atm.expire) return true;
  const t = new Date(Date.now() + 8 * 3600e3);
  const today = t.getUTCFullYear() + '/' + String(t.getUTCMonth() + 1).padStart(2, '0') + '/' + String(t.getUTCDate()).padStart(2, '0');
  return String(atm.expire).slice(0, 10) < today;
}

/* ---------- 1. App 送出訂單（向原廠叫貨的先付訂金） ---------- */
async function handleCheckout(request, env, url) {
  const f = Object.fromEntries(new URLSearchParams(await request.text()));
  const back = safeBack(env, f.back || '');
  const m = MODELS[f.model];
  const pay = f.pay === 'atm' ? 'atm' : 'card';
  const name = String(f.name || '').trim().slice(0, 40);
  const phone = String(f.phone || '').replace(/[\s-]/g, '');
  const addr = String(f.addr || '').trim().slice(0, 120);
  const email = String(f.email || '').trim().toLowerCase().slice(0, 120);
  if (!m) return page('找不到型號', '找不到這個型號，請回 App 重新選擇。', back + '#/list');
  if (!name || !/^09\d{8}$/.test(phone) || addr.length < 6 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return page('資料不完整', '收件資料不完整，請回 App 重新填寫。', back + '#/order/' + f.model);
  }
  if (f.agree !== TERMS_VERSION) return page('請先同意購買須知', '請回 App 勾選同意「購買須知」與「隱私權政策」後再付款。', back + '#/order/' + f.model);
  const invReq = invClean(f);
  if (invReq.err) return page('發票資料不對', invReq.err + '。請回 App 修改，還沒付款、不會扣款。', back + '#/order/' + f.model);
  const deposit = depositOf(m);
  const charge = deposit || m.price;
  if (pay === 'atm' && charge > ATM_MAX) return page('請改用信用卡', '這筆金額超過 ATM 轉帳上限，請改用信用卡一次付清。', back + '#/order/' + f.model);
  if (!cfgReady(env)) return page('金流尚未設定', '金流尚未設定好，請稍後再試，或直接聯絡我們。', back);

  const cfg = ecpayConfig(env);
  const no = newTradeNo();
  const o = {
    no, kind: deposit ? 'deposit' : 'full', model: f.model, item: m.name, total: m.price, amount: charge, pay,
    name, phone, addr, email, status: 'pending', createdAt: new Date().toISOString(),
    env: cfg.prod ? 'prod' : 'stage', back, agreed: { version: TERMS_VERSION, at: new Date().toISOString() }, invReq,
  };
  if (deposit) o.balance = { amount: m.price - deposit, status: 'unpaid' };
  await putOrder(env, o);
  const idx = JSON.parse((await env.ORDERS.get('index')) || '[]'); idx.unshift(no); await env.ORDERS.put('index', JSON.stringify(idx.slice(0, 2000)));
  return ecpayForm(env, url, {
    no, amount: charge, pay, model: f.model, clientBack: back + '#/order/' + f.model,
    itemName: deposit ? `${m.name} 訂金 x1` : `${m.name} x1`,
  });
}

/* ---------- 1b. 付尾款（訂金付清後，同一筆訂單） ---------- */
async function handleBalance(request, env, url) {
  const f = Object.fromEntries(new URLSearchParams(await request.text()));
  const o = /^VG\d{6}[A-Z0-9]{8}$/.test(f.no || '') ? await getOrder(env, f.no) : null;
  const back = o ? o.back : safeBack(env, f.back || '');
  if (!o || o.kind !== 'deposit') return page('找不到訂單', '找不到這筆訂單，請回 App 確認。', back);
  const done = back + '#/done/' + o.no;
  if (o.status !== 'paid') return page('訂金還沒付', '訂金付款完成後才能付尾款。', done);
  if (o.balance.status === 'paid') return page('尾款已付清', '這筆訂單已經全部付清了。', done);
  if (o.balance.status === 'awaiting_atm' && !atmExpired(o.balance.atm)) return page('已經有轉帳帳號', '你已經取得尾款的轉帳帳號，請用那個帳號轉帳，避免重複付款。', done);
  const pay = f.pay === 'atm' ? 'atm' : 'card';
  if (pay === 'atm' && o.balance.amount > ATM_MAX) return page('請改用信用卡', '尾款金額超過 ATM 轉帳上限，請改用信用卡一次付清。', done);
  if (!cfgReady(env)) return page('金流尚未設定', '金流尚未設定好，請稍後再試，或直接聯絡我們。', done);
  const cfg = ecpayConfig(env);
  const child = { no: newTradeNo(), kind: 'balance', parent: o.no, model: o.model, item: o.item, amount: o.balance.amount, pay, status: 'pending', createdAt: new Date().toISOString(), env: cfg.prod ? 'prod' : 'stage', back };
  await putOrder(env, child);
  o.balance = { ...o.balance, status: 'pending', no: child.no, pay, atm: null };
  await putOrder(env, o);
  return ecpayForm(env, url, { no: child.no, amount: child.amount, pay, model: o.model, clientBack: done, itemName: `${o.item} 尾款 x1` });
}

/* ---------- 1c. 信用卡：綠界站內付 2.0 付款面板（CÉON 2026-12-07：信用卡一律用這套，ATM 照舊走上面的綠界付款頁）
 *  POST /ecpg/token   App 按「付款」：建訂單（或尾款）→ 跟綠界拿 Token → App 從下面滑出付款面板
 *  POST /ecpg/pay     App 送 PayToken 來 → 綠界建交易；要 3D 驗證就回銀行網址
 *  POST /ecpg-notify  綠界伺服器通知付款結果（一定要回 1|OK）
 *  POST /ecpg-result  3D 驗證完，綠界把人送回來 → 記結果 → 轉回 App（?ecpg_no=…）
 *  GET  /ecpg/query   App 從 3D 回來時問「這筆付了沒」
 * 付款結果一律轉成跟上面一樣的格式交給 applyResult()：同一套開發票、寄信、訂金／尾款邏輯。
 * 金鑰和環境：跟綠界付款頁共用 ECPAY_MERCHANT_ID／ECPAY_HASH_KEY／ECPAY_HASH_IV／ECPAY_ENV，不另外設。 */
const ECPG_BASE = { stage: 'https://ecpg-stage.ecpay.com.tw', prod: 'https://ecpg.ecpay.com.tw' };
function ecpgConfig(env) { // 站內付 2.0 跟綠界付款頁是同一個商店、同一組金鑰（CÉON 12/07 打電話問過綠界），不另外分一組
  const c = ecpayConfig(env);
  if (!c.merchantId || !c.hashKey || !c.hashIV) return null;
  const mode = c.prod ? 'prod' : 'stage';
  return { mode, server: c.prod ? 'Prod' : 'Stage', base: ECPG_BASE[mode], merchantId: String(c.merchantId), hashKey: String(c.hashKey), hashIV: String(c.hashIV) };
}
async function ecpgCall(cfg, path, data, timeoutMs = 20e3) {
  const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const body = { MerchantID: cfg.merchantId, RqHeader: { Timestamp: Math.floor(Date.now() / 1e3) }, Data: await invEncrypt(cfg, { MerchantID: cfg.merchantId, ...data }) };
    const r = await fetch(cfg.base + '/Merchant/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ac.signal });
    const j = await r.json();
    if (String(j.TransCode) !== '1') return { RtnCode: -1, RtnMsg: 'trans ' + (j.TransMsg || j.TransCode || r.status) };
    return j.Data ? await invDecrypt(cfg, j.Data) : { RtnCode: -1, RtnMsg: 'no data' };
  } catch (e) {
    return { RtnCode: -1, RtnMsg: 'network ' + String((e && e.message) || e).slice(0, 80) };
  } finally { clearTimeout(tm); }
}
async function sha256Hex(s) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''); }
const NOT_CHARGED = '還沒扣款。';
// 站內付的結果 → 跟綠界付款頁一樣的格式，交給 applyResult()
async function applyEcpg(env, d, src, ctx) {
  const oi = (d && d.OrderInfo) || {}; const no = String(oi.MerchantTradeNo || '');
  if (!no) return null;
  if (String(d.RtnCode) !== '1') { // 付款沒成功：還在等的那筆記成失敗（使用者可以重新付款）
    const t = await getOrder(env, no);
    if (!t || t.status !== 'pending') return t;
    return applyResult(env, { MerchantTradeNo: no, RtnCode: String(d.RtnCode || '0'), RtnMsg: d.RtnMsg || '付款沒有成功' }, ctx);
  }
  const apple = /apple/i.test(String(oi.PaymentType || ''));
  const t = await applyResult(env, { MerchantTradeNo: no, RtnCode: '1', TradeAmt: String(oi.TradeAmt || ''), TradeNo: String(oi.TradeNo || ''), PaymentType: apple ? 'ApplePay' : 'Credit_CreditCard' }, ctx);
  const c4 = d.CardInfo && d.CardInfo.Card4No;
  if (t && ((c4 && !t.card4) || (apple && !t.applePay))) { if (c4) t.card4 = String(c4).slice(-4); if (apple) t.applePay = true; t.via = src; await putOrder(env, t); }
  return t;
}
async function handleEcpgToken(request, env, url) {
  let f; try { f = JSON.parse(await request.text()); } catch { return json({ ok: false, message: '資料格式不對。' + NOT_CHARGED }, 400, request, env); }
  const cfg = ecpgConfig(env); if (!cfg) return json({ ok: false, message: '信用卡付款還沒開通，請稍後再試。' + NOT_CHARGED }, 503, request, env);
  let t, itemName, email, name = '', phone = '';
  if (f.kind === 'balance') { // 付尾款
    const o = /^VG\d{6}[A-Z0-9]{8}$/.test(f.parent || '') ? await getOrder(env, f.parent) : null;
    if (!o || o.kind !== 'deposit') return json({ ok: false, message: '找不到這筆訂單。' + NOT_CHARGED }, 404, request, env);
    if (o.status !== 'paid') return json({ ok: false, message: '訂金付款完成後才能付尾款。' }, 409, request, env);
    if (o.balance.status === 'paid') return json({ ok: false, message: '這筆訂單已經全部付清了。' }, 409, request, env);
    if (o.balance.status === 'awaiting_atm' && !atmExpired(o.balance.atm)) return json({ ok: false, message: '你已經取得尾款的轉帳帳號，請用那個帳號轉帳，避免重複付款。' }, 409, request, env);
    t = { no: newTradeNo(), kind: 'balance', parent: o.no, model: o.model, item: o.item, amount: o.balance.amount, pay: 'card', status: 'pending', createdAt: new Date().toISOString(), env: cfg.mode, back: o.back, email: o.email };
    await putOrder(env, t);
    o.balance = { ...o.balance, status: 'pending', no: t.no, pay: 'card', atm: null };
    await putOrder(env, o);
    itemName = `${o.item} 尾款 x1`; email = o.email; name = o.name; phone = o.phone;
  } else { // 新訂單（和 /checkout 同一套檢查）
    const m = MODELS[f.model];
    name = String(f.name || '').trim().slice(0, 40);
    phone = String(f.phone || '').replace(/[\s-]/g, '');
    const addr = String(f.addr || '').trim().slice(0, 120);
    email = String(f.email || '').trim().toLowerCase().slice(0, 120);
    if (!m) return json({ ok: false, message: '找不到這個型號。' + NOT_CHARGED }, 404, request, env);
    if (!name || !/^09\d{8}$/.test(phone) || addr.length < 6 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ ok: false, message: '收件資料不完整。' + NOT_CHARGED }, 400, request, env);
    if (f.agree !== TERMS_VERSION) return json({ ok: false, message: '請先勾選同意購買須知和隱私權政策。' }, 400, request, env);
    const invReq = invClean(f);
    if (invReq.err) return json({ ok: false, message: invReq.err + '。' + NOT_CHARGED }, 400, request, env);
    const deposit = depositOf(m);
    t = {
      no: newTradeNo(), kind: deposit ? 'deposit' : 'full', model: f.model, item: m.name, total: m.price, amount: deposit || m.price, pay: 'card',
      name, phone, addr, email, status: 'pending', createdAt: new Date().toISOString(),
      env: cfg.mode, back: safeBack(env, f.back || ''), agreed: { version: TERMS_VERSION, at: new Date().toISOString() }, invReq,
    };
    if (deposit) t.balance = { amount: m.price - deposit, status: 'unpaid' };
    await putOrder(env, t);
    const idx = JSON.parse((await env.ORDERS.get('index')) || '[]'); idx.unshift(t.no); await env.ORDERS.put('index', JSON.stringify(idx.slice(0, 2000)));
    itemName = deposit ? `${m.name} 訂金 x1` : `${m.name} x1`;
  }
  const r = await ecpgCall(cfg, 'GetTokenbyTrade', {
    RememberCard: 1, PaymentUIType: 2, ChoosePaymentList: '1,7', // 1＝信用卡一次付清（不開分期）、7＝Apple Pay（要先在綠界廠商後台做 Apple Pay 網域驗證才會出現）
    OrderInfo: { MerchantTradeDate: twTime(), MerchantTradeNo: t.no, TotalAmount: t.amount, ReturnURL: url.origin + '/ecpg-notify', TradeDesc: 'Vanguard Taiwan Order', ItemName: itemName.slice(0, 190) },
    CardInfo: { OrderResultURL: url.origin + '/ecpg-result', Redeem: '0' },
    ConsumerInfo: {
      MerchantMemberID: 'm' + (await sha256Hex('vgm|' + email)).slice(0, 40), // 同一個 Email 下次會看到「上次用的卡」（卡存在綠界，不在我們這）
      Email: email, ...(phone ? { Phone: phone } : {}),
      Name: String(name || '').replace(/[^\p{L}\p{N} ,.()\/-]/gu, '').slice(0, 40), CountryCode: '158',
    },
  });
  console.log('ecpg-token', t.no, r.RtnCode, r.RtnMsg || '');
  if (String(r.RtnCode) !== '1' || !r.Token) {
    t.status = 'failed'; t.failMsg = '付款面板開不起來'; await putOrder(env, t);
    if (t.kind === 'balance') { const o = await getOrder(env, t.parent); if (o && o.balance.no === t.no) { o.balance.status = 'unpaid'; await putOrder(env, o); } }
    return json({ ok: false, message: '付款面板開不起來（' + String(r.RtnMsg || r.RtnCode).slice(0, 40) + '），請稍後再試。' + NOT_CHARGED }, 502, request, env);
  }
  return json({ ok: true, ecpg: { token: r.Token, server: cfg.server, no: t.no, amount: t.amount, item: itemName.replace(/ x1$/, '') } }, 200, request, env);
}
async function handleEcpgPay(request, env, ctx) {
  let b; try { b = JSON.parse(await request.text()); } catch { return json({ ok: false, message: '資料格式不對。' + NOT_CHARGED }, 400, request, env); }
  const no = String(b.no || '').slice(0, 20), payToken = String(b.payToken || '').slice(0, 200), email = String(b.email || '').trim().toLowerCase();
  const t = /^VG\d{6}[A-Z0-9]{8}$/.test(no) ? await getOrder(env, no) : null;
  // 新訂單要對得上 Email；尾款可能在別支手機付（App 不一定記得 Email），訂單編號對就可以
  if (!t || (t.kind !== 'balance' && t.email !== email)) return json({ ok: false, message: '找不到這筆付款，請重新按付款。' + NOT_CHARGED }, 404, request, env);
  if (t.status === 'paid') return json({ ok: true, paid: true }, 200, request, env);
  if (t.status !== 'pending') return json({ ok: false, message: '這筆付款已經結束，請重新按付款。' + NOT_CHARGED }, 409, request, env);
  const cfg = ecpgConfig(env); if (!cfg) return json({ ok: false, message: '信用卡付款還沒開通。' + NOT_CHARGED }, 503, request, env);
  const r = await ecpgCall(cfg, 'CreatePayment', { PayToken: payToken, MerchantTradeNo: no }, 30e3);
  console.log('ecpg-pay', no, r.RtnCode, r.RtnMsg || '', r.ThreeDInfo && r.ThreeDInfo.ThreeDURL ? '3d' : '');
  if (String(r.RtnCode) !== '1') return json({ ok: false, message: String(r.RtnMsg || '付款沒有成功').slice(0, 80) + '。可以換一張卡再試，' + NOT_CHARGED }, 402, request, env);
  if (r.ThreeDInfo && r.ThreeDInfo.ThreeDURL) return json({ ok: true, threeD: String(r.ThreeDInfo.ThreeDURL) }, 200, request, env);
  const t2 = await applyEcpg(env, r, 'pay', ctx);
  return json({ ok: true, paid: !!(t2 && t2.status === 'paid') }, 200, request, env);
}
async function handleEcpgNotify(request, env, ctx) {
  let j = null; try { j = JSON.parse(await request.text()); } catch { return new Response('0|Bad', { status: 400 }); }
  const cfg = ecpgConfig(env); if (!cfg || !j || !j.Data) return new Response('0|Bad', { status: 400 });
  let d; try { d = await invDecrypt(cfg, j.Data); } catch { return new Response('0|Decrypt', { status: 400 }); } // 解得開＝真的是綠界送的
  await applyEcpg(env, d, 'notify', ctx);
  return okText();
}
async function handleEcpgResult(request, env, ctx) {
  let back = safeBack(env, ''), no = '', ok = false;
  try {
    const raw = new URLSearchParams(await request.text()).get('ResultData') || '';
    const cfg = ecpgConfig(env); let j = null; try { j = JSON.parse(raw); } catch {}
    if (cfg && j && j.Data) { // 沒加密的不信：等伺服器通知或 App 來問
      const d = await invDecrypt(cfg, j.Data);
      no = String((d && d.OrderInfo && d.OrderInfo.MerchantTradeNo) || '');
      const t = await applyEcpg(env, d, 'result', ctx);
      if (t) { back = t.back || back; ok = t.status === 'paid'; }
    }
  } catch (e) { console.log('ecpg-result error', String((e && e.message) || e).slice(0, 80)); }
  const u = new URL(back);
  if (no) u.searchParams.set('ecpg_no', no);
  if (no && !ok) u.searchParams.set('ecpg_fail', '1');
  return redirectPage(u.toString());
}
async function handleEcpgQuery(request, env, url) {
  const no = String(url.searchParams.get('no') || '').slice(0, 20);
  const t = /^VG\d{6}[A-Z0-9]{8}$/.test(no) ? await getOrder(env, no) : null;
  if (!t) return json({ ok: false, paid: false, status: 'unknown' }, 404, request, env);
  return json({ ok: true, paid: t.status === 'paid', status: t.status, amount: t.amount, item: t.item, parent: t.parent || null, method: (t.applePay ? 'Apple Pay' : '信用卡') + (t.card4 ? ' •••• ' + t.card4 : '') }, 200, request, env);
}

/* ---------- 2. 更新訂單（伺服器通知與買家帶回都走這裡，重送不會重複處理） ---------- */
async function applyResult(env, p, ctx) {
  const t = await getOrder(env, p.MerchantTradeNo || '');
  if (!t) return null;
  const amt = parseInt(p.TradeAmt || p.TotalAmount || '0', 10) || 0;
  if (amt && amt !== t.amount) { t.flag = `金額不符：綠界 ${amt}，訂單 ${t.amount}`; await putOrder(env, t); return t; }
  t.ecpayTradeNo = p.TradeNo || t.ecpayTradeNo || null;
  const code = String(p.RtnCode);
  let changed = null;
  if (code === '1') {
    if (t.status !== 'paid') { t.status = 'paid'; t.paidAt = new Date().toISOString(); t.paymentType = p.PaymentType || null; changed = 'paid'; }
  } else if (code === '2' && p.BankCode) { // ATM 取號成功
    if (t.status === 'pending') { t.status = 'awaiting_atm'; t.atm = { bankCode: p.BankCode, account: p.vAccount, expire: p.ExpireDate }; changed = 'atm'; }
  } else if (t.status === 'pending') {
    t.status = 'failed'; t.failMsg = String(p.RtnMsg || '').slice(0, 80); changed = 'failed';
  }
  if (!changed) return t;
  await putOrder(env, t);
  if (changed === 'paid') invKick(env, ctx, t.no); // 每收到一筆錢就開一張發票
  if (t.kind === 'balance') {
    const o = await getOrder(env, t.parent);
    // 買家可能開了兩次尾款付款頁：舊的那頁付成功也要算；尾款已付清又收到一筆 → 標記要退款
    if (o && changed === 'paid' && o.balance.status === 'paid' && o.balance.no !== t.no) {
      o.flag = `尾款重複付款（${t.no}），請退款`; await putOrder(env, o);
    } else if (o && o.balance.status !== 'paid' && (o.balance.no === t.no || changed === 'paid')) {
      if (o.balance.no !== t.no) { o.balance.no = t.no; o.balance.pay = t.pay; o.balance.atm = t.atm || null; }
      o.balance.status = t.status === 'failed' ? 'unpaid' : t.status;
      if (t.atm) o.balance.atm = t.atm;
      if (t.paidAt) o.balance.paidAt = t.paidAt;
      if (t.failMsg) o.balance.failMsg = t.failMsg;
      await putOrder(env, o);
      if (changed === 'paid') await notifyPaid(env, o, 'balance');
      if (changed === 'atm') await notifyAtm(env, o, t);
    }
  } else {
    if (changed === 'paid') await notifyPaid(env, t, t.kind);
    if (changed === 'atm') await notifyAtm(env, t, t);
  }
  return t;
}
async function handleServerNotify(request, env, ctx) {
  const { params, ok } = await readSigned(request, env);
  if (!ok) return new Response('0|CheckMacValue Error', { status: 400, headers: { 'content-type': 'text/plain' } });
  await applyResult(env, params, ctx);
  return okText();
}
async function handleBuyerBack(request, env, ctx) {
  const { params, ok } = await readSigned(request, env);
  if (!ok) return page('驗證失敗', '付款結果驗證失敗，請回 App 查看訂單，或直接聯絡我們。', safeBack(env, ''));
  const t = await applyResult(env, params, ctx);
  const back = t ? t.back : safeBack(env, '');
  return redirectPage(back + '#/done/' + (t ? (t.parent || t.no) : ''));
}

/* ---------- 3. 查訂單（給 App 完成頁，不含個資） ---------- */
async function handleOrderStatus(request, env, no) {
  let o = /^VG\d{6}[A-Z0-9]{8}$/.test(no) ? await getOrder(env, no) : null;
  if (o && o.kind === 'balance') o = await getOrder(env, o.parent);
  if (!o) return json({ ok: false }, 404, request, env);
  const b = o.balance ? { amount: o.balance.amount, status: o.balance.status, pay: o.balance.pay || null, atm: o.balance.atm || null, failMsg: o.balance.failMsg || null } : null;
  const invOf = async (no, what) => { const r = no ? await invGet(env, no) : null; return r && r.no && !r.voided ? { what, no: r.no, mail: (r.used || r.req || {}).t === 'mail' || (r.used || r.req || {}).t === 'ubn' } : null; };
  const invoices = (await Promise.all([invOf(o.no, o.kind === 'deposit' ? '訂金' : ''), invOf(o.balance && o.balance.status === 'paid' ? o.balance.no : null, '尾款')])).filter(Boolean);
  return json({ ok: true, invoices, no: o.no, kind: o.kind || 'full', model: o.model, item: o.item, total: o.total || o.amount, amount: o.amount, pay: o.pay, applePay: !!o.applePay, status: o.status, atm: o.atm || null, failMsg: o.failMsg || null, balance: b, test: o.env !== 'prod' }, 200, request, env);
}

/* ---------- 4. 賣家後台 ---------- */
async function handleAdmin(request, env, url) {
  if (!env.ADMIN_KEY || url.searchParams.get('key') !== env.ADMIN_KEY) return page('需要密碼', '請用正確的後台網址開啟。');
  const idx = JSON.parse((await env.ORDERS.get('index')) || '[]').slice(0, 300);
  const list = (await Promise.all(idx.map(n => getOrder(env, n)))).filter(Boolean);
  const label = { pending: '未付款', awaiting_atm: '等 ATM 轉帳', paid: '已付款', failed: '付款失敗', unpaid: '未付' };
  const invs = {};
  await Promise.all(list.flatMap(o => [o.no, o.balance && o.balance.no].filter(Boolean)).map(async n => { invs[n] = await invGet(env, n); }));
  const k = esc(url.searchParams.get('key'));
  const invCell = (no, paid, what) => {
    if (!no || !paid) return '';
    const r = invs[no];
    const btn = (act, txt, ask) => `<form method="post" action="/admin/invoice" onsubmit="return confirm('${ask}')" style="display:inline"><input type="hidden" name="key" value="${k}"><input type="hidden" name="no" value="${esc(no)}"><input type="hidden" name="act" value="${act}"><button>${txt}</button></form>`;
    if (r && r.no && !r.voided) return `${what}發票 <b>${esc(r.no)}</b>${r.mode === 'prod' ? '' : '<small>（測試）</small>'} ${btn('void', '作廢', `確定作廢 ${esc(r.no)}？（退款時才作廢）`)}<br>`;
    return `${what}發票：<b style="color:#b00">${r && r.voided ? '已作廢' : r && r.err ? '開立失敗 ' + esc(r.err) : '還沒開'}</b> ${btn('issue', r && r.voided ? '重開' : '補開', `要開 ${what || ''}發票嗎？`)}<br>`;
  };
  const row = o => {
    const pay = `${o.kind === 'deposit' ? '訂金' : '全額'} ${o.amount.toLocaleString()}・${o.pay === 'atm' ? 'ATM' : o.applePay ? 'Apple Pay' : '信用卡'}：<b>${label[o.status] || o.status}</b>`;
    const bal = o.balance ? `<br>尾款 ${o.balance.amount.toLocaleString()}：<b>${label[o.balance.status] || o.balance.status}</b>${o.status === 'paid' && o.balance.status !== 'paid' ? `<br><small>付尾款連結：${esc(o.back)}#/done/${esc(o.no)}</small>` : ''}` : '';
    const all = o.status === 'paid' && (!o.balance || o.balance.status === 'paid');
    return `<tr class="${all ? 'paid' : o.status}"><td>${esc(o.createdAt.slice(0, 16).replace('T', ' '))}</td><td>${esc(o.no)}${o.env === 'prod' ? '' : '<br><small>測試</small>'}</td><td>${esc(o.item)}<br>總價 ${(o.total || o.amount).toLocaleString()}</td><td>${pay}${bal}${o.flag ? '<br>' + esc(o.flag) : ''}${all ? '<br><b>✓ 全部付清</b>' : ''}</td><td>${invCell(o.no, o.status === 'paid', o.kind === 'deposit' ? '訂金' : '')}${o.balance ? invCell(o.balance.no, o.balance.status === 'paid', '尾款') : ''}${o.invReq && o.invReq.t !== 'mail' ? `<small>${{ bar: '手機條碼 ', ubn: '統編 ', love: '捐贈 ' }[o.invReq.t]}${esc(o.invReq.v)}${o.invReq.n ? ' ' + esc(o.invReq.n) : ''}</small>` : ''}</td><td>${esc(o.name)}<br>${esc(o.phone)}<br>${esc(o.email)}<br>${esc(o.addr)}</td></tr>`;
  };
  return html(`<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vanguard 訂單</title>
<style>body{font-family:system-ui,sans-serif;margin:16px;font-size:15px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:10px 8px;text-align:left;vertical-align:top}tr.paid b{color:#0a7a2f}tr.failed b{color:#b00}tr.awaiting_atm b{color:#a66b00}small{color:#666;font-size:13px;word-break:break-all}</style></head>
<body><h2>Vanguard 訂單（${list.length} 筆）</h2><table><tr><th>時間</th><th>訂單編號</th><th>型號</th><th>付款</th><th>發票</th><th>買家</th></tr>${list.map(row).join('')}</table></body></html>`);
}

async function handleAdminInvoice(request, env) {
  const f = Object.fromEntries(new URLSearchParams(await request.text()));
  if (!env.ADMIN_KEY || f.key !== env.ADMIN_KEY) return page('需要密碼', '請用正確的後台網址開啟。');
  const no = String(f.no || '').toUpperCase();
  const r = f.act === 'void' ? await invVoid(env, no, '退款') : await invIssue(env, no, true);
  const back = '/admin?key=' + encodeURIComponent(f.key);
  return page(r.ok ? '完成' : '沒有成功', r.ok ? (f.act === 'void' ? `發票 ${r.rec.no} 已作廢。` : `發票 ${r.rec.no} 已開立。`) : '沒有成功：' + r.error, back);
}

/* ---------- 5. 寄信（有設 Resend 才寄） ---------- */
async function sendMail(env, to, subject, body) {
  if (!env.RESEND_API_KEY || !to) return false;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.RESEND_FROM || 'Vanguard Taiwan <noreply@example.com>', to, subject, html: `<div style="font-family:sans-serif;font-size:15px;line-height:1.7">${body}</div>` }),
    });
    return r.ok;
  } catch { return false; }
}
const nt = n => 'NT$' + Number(n).toLocaleString('en-US');
async function notifyPaid(env, o, what) {
  const link = `${o.back}#/done/${o.no}`;
  const info = `訂單編號：<b>${esc(o.no)}</b><br>型號：${esc(o.item)}<br>商品總價：${nt(o.total || o.amount)}`;
  const stock = !!(MODELS[o.model] && MODELS[o.model].stock);
  let msg, sub, todo;
  if (what === 'deposit') {
    sub = '訂金付款完成'; todo = '【要向原廠下單】';
    msg = `我們收到您的訂金 ${nt(o.amount)} 了，會向美國原廠叫貨，約 2 週做好。<br>原廠寄出前會再 Email 通知您，請在通知後 7 天內付清尾款 ${nt(o.balance.amount)}，付清後原廠用 FedEx 直接寄到您家：<a href="${esc(link)}">${esc(link)}</a><br>FedEx 從美國寄來時，海關會傳 EZ WAY 實名認證簡訊給您，請按確認；關稅和運費由我們負擔。<br>付訂金後 24 小時內可以取消並全額退款；之後已向原廠下單，因個人因素取消，訂金不退。超過 2 週還沒寄出或原廠延遲，可以取消並全額退款。`;
  } else if (what === 'balance') {
    sub = '尾款付款完成'; todo = '【請原廠 FedEx 寄出】';
    msg = `我們收到您的尾款 ${nt(o.balance.amount)} 了，這筆訂單已全部付清，原廠會用 FedEx 直接寄到您家。<br>海關會傳 EZ WAY 實名認證簡訊給您，請按確認，包裹才不會卡在海關。`;
  } else if (stock) {
    sub = '付款完成'; todo = '【要寄貨・2 個工作天內黑貓】';
    msg = `我們收到您的付款 ${nt(o.amount)} 了。這支是台灣現貨，會在 2 個工作天內用黑貓宅急便寄出，寄出時會再通知您。<br>建議開箱時錄影；運送中撞壞，請在收到後 24 小時內傳照片給我們，我們直接換新。`;
  } else {
    sub = '付款完成'; todo = '【要向原廠下單】';
    msg = `我們收到您的付款 ${nt(o.amount)} 了，會向美國原廠叫貨，約 2 週用 FedEx 直接寄到您家。海關會傳 EZ WAY 實名認證簡訊給您，請按確認。`;
  }
  await sendMail(env, o.email, `Vanguard ${sub} · ${o.no}`, `${esc(o.name)} 您好，<br><br>${msg}<br><br>${info}`);
  await sendMail(env, env.SELLER_EMAIL, `${todo} ${sub} · ${o.item}`, `${info}<br>買家：${esc(o.name)} ${esc(o.phone)}<br>${esc(o.email)}<br>收件地址：${esc(o.addr)}`);
}
async function notifyAtm(env, o, t) {
  await sendMail(env, o.email, `Vanguard ATM 轉帳資訊 · ${o.no}`, `${esc(o.name)} 您好，<br><br>請在 <b>${esc(t.atm.expire)}</b> 前轉帳：<br>銀行代碼：<b>${esc(t.atm.bankCode)}</b><br>帳號：<b>${esc(t.atm.account)}</b><br>金額：${nt(t.amount)}<br><br>轉帳完成後會再寄確認信給您。`);
}

/* ---------- 路由 ---------- */
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const p = url.pathname;
    if (request.method === 'OPTIONS') return new Response(null, { headers: { ...cors(request, env), 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Max-Age': '86400' } });
    if (p === '/checkout' && request.method === 'POST') return handleCheckout(request, env, url);
    if (p === '/checkout-balance' && request.method === 'POST') return handleBalance(request, env, url);
    if (p === '/ecpg/token' && request.method === 'POST') return handleEcpgToken(request, env, url);
    if (p === '/ecpg/pay' && request.method === 'POST') return handleEcpgPay(request, env, ctx);
    if (p === '/ecpg/query' && request.method === 'GET') return handleEcpgQuery(request, env, url);
    if (p === '/ecpg-notify' && request.method === 'POST') return handleEcpgNotify(request, env, ctx);
    if (p === '/ecpg-result' && request.method === 'POST') return handleEcpgResult(request, env, ctx);
    if ((p === '/ecpay/notify' || p === '/ecpay/atm-info') && request.method === 'POST') return handleServerNotify(request, env, ctx);
    if ((p === '/ecpay/result' || p === '/ecpay/atm-back') && request.method === 'POST') return handleBuyerBack(request, env, ctx);
    if (p.startsWith('/order/') && request.method === 'GET') return handleOrderStatus(request, env, p.slice(7));
    if (p === '/admin/invoice' && request.method === 'POST') return handleAdminInvoice(request, env);
    if (p === '/admin') return handleAdmin(request, env, url);
    if (p === '/') return new Response('Vanguard Taiwan API', { headers: { 'content-type': 'text/plain' } });
    return new Response('Not found', { status: 404 });
  },
};
export { checkMac, ecpayUrlEncode, MODELS, invEncrypt, invDecrypt, invConfig };
