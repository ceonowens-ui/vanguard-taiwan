/*
 * Vanguard 台灣購買 — 綠界金流後台（Cloudflare Worker）
 *
 *  POST /checkout          ATM：存訂單 → 自動轉到綠界付款頁
 *  POST /checkout-balance  訂金付清後付尾款（綠界付款頁）
 *  POST /ecpg/…            信用卡、Apple Pay：綠界站內付 2.0 付款面板（見下面 1c）
 *  POST /ecpay/notify      綠界「伺服器」付款通知（ReturnURL）→ 驗簽後改成已付款
 *  POST /ecpay/atm-info    綠界「伺服器」ATM 取號通知（PaymentInfoURL）
 *  POST /ecpay/result      綠界把買家帶回來（信用卡，OrderResultURL）→ 驗簽 → 回 App 完成頁
 *  POST /ecpay/atm-back    綠界把買家帶回來（ATM 取號完成，ClientRedirectURL）→ 驗簽 → 回 App 完成頁
 *  GET  /order/:no         App 完成頁查訂單狀態（不回傳個資）；加 ?check=1 會直接去問綠界這筆付了沒
 *  GET  /stock             哪些現貨型號賣完了
 *  GET  /admin             賣家後台（先輸入密碼）：訂單、發票、寄出、通知付尾款、退款、現貨數量
 *
 * 金額一律由這裡的 MODELS 決定，不信前端。
 * 環境變數：ECPAY_ENV(stage|prod) ECPAY_MERCHANT_ID ECPAY_HASH_KEY ECPAY_HASH_IV
 *          APP_ORIGINS(允許回跳的 App 網址，逗號分隔) ADMIN_KEY
 *          RESEND_API_KEY RESEND_FROM SELLER_EMAIL（寄信；沒設就不寄，後台會標「信還沒寄」）
 *          INV_ENV(stage|prod) INV_MERCHANT_ID INV_HASH_KEY INV_HASH_IV（綠界電子發票，夏米爾企業社開立）
 * KV 綁定：ORDERS
 */

const MODELS = {
  // stock：台灣現貨（付全額、2 個工作天內黑貓寄出）；deposit：向美國原廠叫貨，先付總價的幾成訂金，約 2 週 FedEx 直送
  // ask：先用 Email 詢問，不能直接下單（CÉON 2026-12-25：先賣現貨）。訂金程式都留著，要恢復時 App 和這裡的 ask 一起拿掉
  // boxes：分幾箱寄。黑貓一件最多報值 5 萬，V1S 要分兩箱
  // V24 訂金 40%（CÉON 2026-12-24）：綠界刷卡單筆最多 NT$199,999，付 30% 的話尾款會超過
  V13: { name: 'Vanguard V13 GEN2', price: 42800, stock: true },
  V24: { name: 'Vanguard V24', price: 308900, deposit: 0.4, ask: true },
  V14: { name: 'Vanguard V14', price: 173900, deposit: 0.3, ask: true },
  V1S: { name: 'Vanguard V1S + LOLLI GEN2', price: 69900, stock: true, unit: '組', boxes: 2 },
  V1: { name: 'Vanguard V1 + LOLLI GEN2', price: 36900, stock: true },
};
const ATM_EXPIRE_DAYS = 3;
const ATM_MAX = 49999; // 綠界 ATM 單筆上限（正式環境）
const BALANCE_DAYS = 7; // 通知後幾天內付尾款
// 購買須知／隱私權政策的版本（App 送出時要帶同一個版本，代表買家同意的是這一版）
const TERMS_VERSION = '2026-12-25';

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
function page(title, msg, back, label = '回到 App', more = '') {
  return html(`<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;background:#000;color:#fff;font-family:system-ui,'Noto Sans TC',sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center;padding:24px">
<div><p style="font-size:18px;line-height:1.7">${esc(msg)}</p>${back ? `<p style="margin-top:28px"><a href="${esc(back)}" style="color:#000;background:#fff;padding:14px 30px;border-radius:28px;text-decoration:none;font-size:16px">${esc(label)}</a></p>` : ''}${more}</div></body></html>`);
}
function redirectPage(to) {
  return html(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="0;url=${esc(to)}"></head>
<body style="background:#000"><script>location.replace(${JSON.stringify(to)})</script></body></html>`);
}
/* ---------- 訂單存取（KV） ---------- */
const getOrder = async (env, no) => { const r = await env.ORDERS.get('order:' + no); return r ? JSON.parse(r) : null; };
// 同一個 key 一秒只能寫一次，綠界通知和買家回來常常同時到：寫不進去就等一下再寫
async function kvPut(env, key, value, opt) {
  for (let i = 0; ; i++) {
    try { return await env.ORDERS.put(key, value, opt); } catch (e) { if (i >= 3) throw e; await new Promise(r => setTimeout(r, 1100)); }
  }
}
// 保存期限照隱私權政策：有付款的留到年度結束後 5 年，沒付款的 6 個月，到期自動刪除
const keepUntil = (o, paid) => { const d = new Date(o.createdAt || Date.now()); return Math.floor((paid ? Date.UTC(d.getUTCFullYear() + 6, 0, 1) : d.getTime() + 180 * 864e5) / 1e3); };
const putOrder = (env, o) => kvPut(env, 'order:' + o.no, JSON.stringify(o), { expiration: Math.max(keepUntil(o, o.status === 'paid'), Math.floor(Date.now() / 1e3) + 3600), metadata: { c: o.createdAt, k: o.kind || 'full', s: o.status } });
const FIVE_YEARS = 5 * 366 * 86400;
const ORDER_NO = /^VG\d{6}[A-Z0-9]{8}$/;
const bg = (ctx, p) => { const q = Promise.resolve(p).catch(e => console.log('bg error', String((e && e.message) || e).slice(0, 120))); if (ctx && ctx.waitUntil) ctx.waitUntil(q); return q; };

/* ---------- 現貨數量 ----------
 * 後台填「手上可以賣幾支」。每付款一筆記一個 sold:<型號>:<訂單編號>，剩下＝填的數字－填完之後賣掉的。沒填就不限量。 */
async function stockLeft(env, model, except) {
  let s = null; try { s = JSON.parse((await env.ORDERS.get('stock:' + model)) || 'null'); } catch {}
  if (!s) return null;
  const l = await env.ORDERS.list({ prefix: `sold:${model}:` });
  return s.n - l.keys.filter(k => k.metadata && k.metadata.at > s.at && !(except && k.name.endsWith(':' + except))).length;
}
async function handleStock(request, env) {
  const ids = Object.keys(MODELS).filter(k => MODELS[k].stock);
  const left = await Promise.all(ids.map(k => stockLeft(env, k)));
  return json({ ok: true, soldOut: ids.filter((_, i) => left[i] !== null && left[i] <= 0) }, 200, request, env);
}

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
const depositOf = m => (m.deposit ? Math.round(m.price * m.deposit / 100) * 100 : 0);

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
    Items: [{ ItemSeq: 1, ItemName: (o.item + what).slice(0, 100), ItemCount: 1, ItemWord: (MODELS[o.model] && MODELS[o.model].unit) || '支', ItemPrice: amt, ItemAmount: amt, ItemRemark: '' }],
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
  await kvPut(env, 'inv:' + no, JSON.stringify(rec), { expirationTtl: FIVE_YEARS });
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
  await kvPut(env, 'inv:' + no, JSON.stringify(rec), { expirationTtl: FIVE_YEARS });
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
  await kvPut(env, 'inv:' + no, JSON.stringify(rec), { expirationTtl: FIVE_YEARS });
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
// 同一個人（Email＋手機）買同一個型號：用來擋重複付款
const buyerKey = async (email, phone, model) => 'rb:' + (await sha256Hex(`${email}|${phone}|${model}`)).slice(0, 40);
async function recentOrders(env, key) {
  let list = []; try { list = JSON.parse((await env.ORDERS.get(key)) || '[]'); } catch {}
  return (await Promise.all(list.slice(0, 5).map(n => getOrder(env, n)))).filter(o => o && !o.cancel && Date.now() - Date.parse(o.createdAt) < 2 * 864e5);
}
// 檢查資料、擋重複付款、建訂單。/checkout（ATM）和 /ecpg/token（信用卡）共用。
async function createOrder(env, f, pay, ctx) {
  const m = Object.hasOwn(MODELS, f.model) ? MODELS[f.model] : null;
  const name = String(f.name || '').trim().slice(0, 40), phone = String(f.phone || '').replace(/[\s-]/g, '');
  const addr = String(f.addr || '').trim().slice(0, 120), email = String(f.email || '').trim().toLowerCase().slice(0, 120);
  const no1 = (status, title, message, x) => ({ err: { status, title, message, ...x } });
  if (!m) return no1(404, '找不到型號', '找不到這個型號，請回 App 重新選擇。', { to: '#/list' });
  // OPEN_ASK 只給本機測試訂金用（綠界測試環境才有效），正式後台設了也沒用
  if (m.ask && !(env.OPEN_ASK === '1' && !ecpayConfig(env).prod)) return no1(409, '請先用 Email 詢問', `${m.name} 現在先用 Email 詢問，不能直接下單。` + NOT_CHARGED, { to: '#/p/' + f.model });
  if (!name || !/^09\d{8}$/.test(phone) || addr.length < 6 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return no1(400, '資料不完整', '收件資料不完整，請回 App 重新填寫。' + NOT_CHARGED);
  if (f.agree !== TERMS_VERSION) return no1(400, '請先同意購買須知', '請先勾選同意「購買須知」與「隱私權政策」。如果已經勾了，請重新整理 App 再試一次。' + NOT_CHARGED);
  const invReq = invClean(f);
  if (invReq.err) return no1(400, '發票資料不對', invReq.err + '。' + NOT_CHARGED);
  const deposit = depositOf(m), charge = deposit || m.price;
  if (pay === 'atm' && charge > ATM_MAX) return no1(400, '請改用信用卡', '這筆金額超過 ATM 轉帳上限，請改用信用卡。' + NOT_CHARGED);
  if (!cfgReady(env)) return no1(503, '金流尚未設定', '付款還沒開通，請稍後再試。' + NOT_CHARGED);
  const bk = await buyerKey(email, phone, f.model);
  const [left, recent] = await Promise.all([m.stock ? stockLeft(env, f.model) : null, recentOrders(env, bk)]);
  if (left !== null && left <= 0) return no1(409, '現貨賣完了', '這個型號的現貨賣完了。' + NOT_CHARGED, { soldOut: true });
  if (f.again !== '1') {
    // 上一筆可能其實付成功了、只是通知還沒到：先問綠界
    const last = recent.find(o => o.status === 'pending'); if (last) { const c = await checkTrade(env, last, ctx, 6e3); if (c.t) recent.splice(recent.indexOf(last), 1, c.t); }
    const paid = recent.find(o => o.status === 'paid');
    if (paid) return no1(409, '你已經付過款了', `你剛買過 ${m.name}（訂單 ${paid.no}），已經付款成功。要再買一${m.unit || '支'}嗎？`, { dup: 'paid', no: paid.no });
    const atm = recent.find(o => o.status === 'awaiting_atm' && !atmExpired(o.atm));
    if (atm) return no1(409, '你已經有轉帳帳號', `你已經有一筆 ${m.name} 的轉帳帳號（訂單 ${atm.no}）。用那個帳號轉帳就好，不用再付一次。`, { dup: 'atm', no: atm.no });
  }
  const now = new Date().toISOString();
  const t = {
    no: newTradeNo(), kind: deposit ? 'deposit' : 'full', model: f.model, item: m.name, total: m.price, amount: charge, pay,
    name, phone, addr, email, status: 'pending', createdAt: now, env: ecpayConfig(env).prod ? 'prod' : 'stage',
    back: safeBack(env, f.back || ''), agreed: { version: TERMS_VERSION, at: now }, invReq, bk,
  };
  if (f.again === '1') t.again = true;
  if (deposit) t.balance = { amount: m.price - deposit, status: 'unpaid' };
  await Promise.all([putOrder(env, t), kvPut(env, bk, JSON.stringify([t.no, ...recent.map(o => o.no)].slice(0, 5)), { expirationTtl: 3 * 86400 })]);
  return { t, itemName: `${m.name}${deposit ? ' 訂金' : ''} x1` };
}
async function handleCheckout(request, env, url, ctx) {
  const f = Object.fromEntries(new URLSearchParams(await request.text()));
  const back = safeBack(env, f.back || ''), pay = f.pay === 'atm' ? 'atm' : 'card';
  const { t, itemName, err } = await createOrder(env, f, pay, ctx);
  if (err) {
    const to = back + (err.no ? '#/done/' + err.no : err.to || '#/order/' + encodeURIComponent(f.model));
    if (!err.dup) return page(err.title, err.message, to);
    const again = `<form method="post" action="/checkout" style="margin-top:18px">${Object.entries({ ...f, again: '1' }).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('')}<button style="background:none;color:#fff;border:1px solid #777;padding:14px 30px;border-radius:28px;font-size:16px">我要再買一筆</button></form>`;
    return page(err.title, err.message, to, '看那筆訂單', again);
  }
  return ecpayForm(env, url, { no: t.no, amount: t.amount, pay, model: t.model, clientBack: back + '#/order/' + t.model, itemName });
}

/* ---------- 1b. 付尾款（訂金付清後，同一筆訂單） ---------- */
// 開尾款：檢查、建尾款交易。上一次的尾款還沒結果時先問綠界，付過就不再收。
async function createBalance(env, no, pay, ctx) {
  let o = ORDER_NO.test(no || '') ? await getOrder(env, no) : null;
  const bad = (status, title, message) => ({ o, err: { status, title, message } });
  if (!o || o.kind !== 'deposit') { o = null; return bad(404, '找不到訂單', '找不到這筆訂單，請回 App 確認。' + NOT_CHARGED); }
  if (o.cancel) return bad(409, '訂單已取消', '這筆訂單已經取消，不用付尾款。');
  if (o.status !== 'paid') return bad(409, '訂金還沒付', '訂金付款完成後才能付尾款。');
  if (o.balance.status === 'pending' && o.balance.no) { const c = await getOrder(env, o.balance.no); if (c) { await checkTrade(env, c, ctx, 6e3); o = await getOrder(env, no); } }
  if (o.balance.status === 'paid') return bad(409, '尾款已付清', '這筆訂單已經全部付清了。');
  if (o.balance.status === 'awaiting_atm' && !atmExpired(o.balance.atm)) return bad(409, '已經有轉帳帳號', '你已經取得尾款的轉帳帳號，請用那個帳號轉帳，避免重複付款。');
  if (pay === 'atm' && o.balance.amount > ATM_MAX) return bad(400, '請改用信用卡', '尾款金額超過 ATM 轉帳上限，請改用信用卡。');
  if (!cfgReady(env)) return bad(503, '金流尚未設定', '付款還沒開通，請稍後再試。' + NOT_CHARGED);
  const t = { no: newTradeNo(), kind: 'balance', parent: o.no, model: o.model, item: o.item, amount: o.balance.amount, pay, status: 'pending', createdAt: new Date().toISOString(), env: ecpayConfig(env).prod ? 'prod' : 'stage', back: o.back, email: o.email };
  await putOrder(env, t);
  o.balance = { ...o.balance, status: 'pending', no: t.no, pay, atm: null };
  await putOrder(env, o);
  return { o, t, itemName: `${o.item} 尾款 x1` };
}
async function handleBalance(request, env, url, ctx) {
  const f = Object.fromEntries(new URLSearchParams(await request.text())), pay = f.pay === 'atm' ? 'atm' : 'card';
  const { o, t, itemName, err } = await createBalance(env, f.no, pay, ctx);
  const back = o ? o.back + '#/done/' + o.no : safeBack(env, f.back || '');
  if (err) return page(err.title, err.message, back);
  return ecpayForm(env, url, { no: t.no, amount: t.amount, pay, model: t.model, clientBack: back, itemName });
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
const QUERY_URL = { stage: 'https://ecpayment-stage.ecpay.com.tw/1.0.0/Cashier/QueryTrade', prod: 'https://ecpayment.ecpay.com.tw/1.0.0/Cashier/QueryTrade' };
function ecpgConfig(env) { // 站內付 2.0 跟綠界付款頁是同一個商店、同一組金鑰（CÉON 12/07 打電話問過綠界），不另外分一組
  const c = ecpayConfig(env);
  if (!c.merchantId || !c.hashKey || !c.hashIV) return null;
  const mode = c.prod ? 'prod' : 'stage';
  return { mode, server: c.prod ? 'Prod' : 'Stage', base: ECPG_BASE[mode], merchantId: String(c.merchantId), hashKey: String(c.hashKey), hashIV: String(c.hashIV) };
}
async function ecpgCall(cfg, path, data, timeoutMs = 20e3) { // path 可以是完整網址（查詢訂單在另一個網域）
  const ac = new AbortController(); const tm = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const body = { MerchantID: cfg.merchantId, RqHeader: { Timestamp: Math.floor(Date.now() / 1e3) }, Data: await invEncrypt(cfg, { MerchantID: cfg.merchantId, ...data }) };
    const r = await fetch(/^https:/.test(path) ? path : cfg.base + '/Merchant/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ac.signal });
    const j = await r.json();
    if (String(j.TransCode) !== '1') return { RtnCode: -1, RtnMsg: 'trans ' + (j.TransMsg || j.TransCode || r.status) };
    return j.Data ? await invDecrypt(cfg, j.Data) : { RtnCode: -1, RtnMsg: 'no data' };
  } catch (e) {
    return { RtnCode: -1, RtnMsg: 'network ' + String((e && e.message) || e).slice(0, 80) };
  } finally { clearTimeout(tm); }
}
async function sha256Hex(s) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''); }
const NOT_CHARGED = '還沒扣款。';
// 綠界／銀行的原因 → 客人看得懂的中文。綠界有給中文就用它的，英文訊息不直接給客人看
const FAIL_ZH = { 10100248: '銀行拒絕這筆交易，請聯絡發卡銀行', 10100251: '卡片過期了', 10100252: '卡片額度不夠' };
const failZh = (code, msg) => FAIL_ZH[code] || (/[\u4e00-\u9fff]/.test(String(msg || '')) ? String(msg).replace(/[。.]+$/, '').slice(0, 60) : '銀行沒有通過這筆付款');
// 站內付的結果 → 跟綠界付款頁一樣的格式，交給 applyResult()
async function applyEcpg(env, d, src, ctx) {
  const oi = (d && d.OrderInfo) || {}; const no = String(oi.MerchantTradeNo || '');
  if (!no) return null;
  if (String(d.RtnCode) !== '1') { // 付款沒成功：還在等的那筆記成失敗（使用者可以重新付款）
    const t = await getOrder(env, no);
    if (!t || t.status !== 'pending') return t;
    return applyResult(env, { MerchantTradeNo: no, RtnCode: String(d.RtnCode || '0'), RtnMsg: d.RtnMsg || '' }, ctx);
  }
  const type = String(oi.PaymentType || ''), apple = /apple/i.test(type);
  return applyResult(env, {
    MerchantTradeNo: no, RtnCode: '1', TradeAmt: String(oi.TradeAmt || ''), TradeNo: String(oi.TradeNo || ''), PaymentType: apple ? 'ApplePay' : /atm/i.test(type) ? type : 'Credit_CreditCard',
    card4: String((d.CardInfo && d.CardInfo.Card4No) || '').slice(-4), apple, via: src,
  }, ctx);
}
/* 直接問綠界「這筆付了沒」。通知晚到、網路斷掉、客人在銀行頁關掉 App，都靠這個得到確定的答案。
 * state：paid 付了／failed 沒過／3d 停在銀行驗證頁／unsent 綠界沒有這筆（根本沒送出）／wait 還沒付／unknown 問不到
 * 問太多次綠界會擋 30 分鐘，所以同一筆至少隔 8 秒、一小時最多 15 次。 */
async function checkTrade(env, t, ctx, timeoutMs = 10e3) {
  if (!t) return { state: 'unknown', t };
  if (t.status === 'paid' || t.status === 'failed') return { state: t.status, t };
  const cfg = ecpgConfig(env); if (!cfg || cfg.mode !== t.env) return { state: 'unknown', t };
  const ck = 'chk:' + t.no; let c = null; try { c = JSON.parse((await env.ORDERS.get(ck)) || 'null'); } catch {}
  if (c && (Date.now() - c.at < 8e3 || c.n >= 15)) return { state: c.state || 'unknown', t };
  const r = await ecpgCall(cfg, QUERY_URL[cfg.mode], { MerchantTradeNo: t.no }, timeoutMs);
  const oi = r.OrderInfo || {}, ts = String(oi.TradeStatus ?? '');
  let state = 'unknown';
  if (String(r.RtnCode) === '10000185') state = 'unsent';
  else if (String(r.RtnCode) === '1' && oi.MerchantTradeNo === t.no) {
    if (ts === '1') { t = (await applyEcpg(env, r, 'query', ctx)) || t; state = t.status === 'paid' ? 'paid' : 'unknown'; }
    else if (ts === '0' || ts === '' || ts === '10300066') state = ts === '10300066' ? 'unknown' : 'wait';
    else if (ts === '10100284') state = '3d';
    else { t = (await applyResult(env, { MerchantTradeNo: t.no, RtnCode: ts, RtnMsg: '' }, ctx)) || t; state = t.status === 'pending' ? 'wait' : t.status; }
  }
  console.log('check', t.no, r.RtnCode, ts, state);
  try { await env.ORDERS.put(ck, JSON.stringify({ at: Date.now(), n: ((c && c.n) || 0) + 1, state }), { expirationTtl: 3600 }); } catch {}
  return { state, t };
}
async function handleEcpgToken(request, env, url, ctx) {
  let f; try { f = JSON.parse(await request.text()); } catch { return json({ ok: false, message: '資料格式不對。' + NOT_CHARGED }, 400, request, env); }
  const cfg = ecpgConfig(env); if (!cfg) return json({ ok: false, message: '信用卡付款還沒開通，請稍後再試。' + NOT_CHARGED }, 503, request, env);
  const bal = f.kind === 'balance';
  const { o, t, itemName, err } = bal ? await createBalance(env, f.parent, 'card', ctx) : await createOrder(env, f, 'card', ctx);
  if (err) return json({ ok: false, message: err.message, title: err.title, dup: err.dup, no: err.no, soldOut: err.soldOut }, err.status, request, env);
  const { email, name, phone } = bal ? o : t;
  const r = await ecpgCall(cfg, 'GetTokenbyTrade', {
    // 不記住卡片：我們沒有登入，用 Email 認人的話，別人打你的 Email 就會看到你的卡
    RememberCard: 0, PaymentUIType: 2, ChoosePaymentList: '1,7', // 1＝信用卡一次付清（不開分期）、7＝Apple Pay（要先在綠界廠商後台做 Apple Pay 網域驗證才會出現）
    OrderInfo: { MerchantTradeDate: twTime(), MerchantTradeNo: t.no, TotalAmount: t.amount, ReturnURL: url.origin + '/ecpg-notify', TradeDesc: 'Vanguard Taiwan Order', ItemName: itemName.slice(0, 190) },
    CardInfo: { OrderResultURL: url.origin + '/ecpg-result', Redeem: '0' },
    ConsumerInfo: {
      MerchantMemberID: 'o' + t.no, Email: email, ...(phone ? { Phone: phone } : {}),
      Name: String(name || '').replace(/[^\p{L}\p{N} ,.()\/-]/gu, '').slice(0, 40), CountryCode: '158',
    },
  });
  console.log('ecpg-token', t.no, r.RtnCode, r.RtnMsg || '');
  if (String(r.RtnCode) !== '1' || !r.Token) {
    await applyResult(env, { MerchantTradeNo: t.no, RtnCode: '0', RtnMsg: '付款面板開不起來' }, ctx);
    return json({ ok: false, message: '付款面板開不起來，請稍後再試。' + NOT_CHARGED }, 502, request, env);
  }
  return json({ ok: true, ecpg: { token: r.Token, server: cfg.server, no: t.no, amount: t.amount, item: itemName.replace(/ x1$/, '') } }, 200, request, env);
}
async function handleEcpgPay(request, env, ctx) {
  let b; try { b = JSON.parse(await request.text()); } catch { return json({ ok: false, message: '資料格式不對。' + NOT_CHARGED }, 400, request, env); }
  const no = String(b.no || '').slice(0, 20), payToken = String(b.payToken || '').slice(0, 200), email = String(b.email || '').trim().toLowerCase();
  const t = ORDER_NO.test(no) ? await getOrder(env, no) : null;
  // 新訂單要對得上 Email；尾款可能在別支手機付（App 不一定記得 Email），訂單編號對就可以
  if (!t || (t.kind !== 'balance' && t.email !== email)) return json({ ok: false, message: '找不到這筆付款，請重新按付款。' + NOT_CHARGED }, 404, request, env);
  if (t.status === 'paid') return json({ ok: true, paid: true }, 200, request, env);
  if (t.status !== 'pending') return json({ ok: false, renew: true, message: '這筆付款已經結束，請重新填一次卡號。' + NOT_CHARGED }, 409, request, env);
  const cfg = ecpgConfig(env); if (!cfg) return json({ ok: false, message: '信用卡付款還沒開通。' + NOT_CHARGED }, 503, request, env);
  const r = await ecpgCall(cfg, 'CreatePayment', { PayToken: payToken, MerchantTradeNo: no }, 30e3);
  console.log('ecpg-pay', no, r.RtnCode, r.RtnMsg || '', r.ThreeDInfo && r.ThreeDInfo.ThreeDURL ? '3d' : '');
  // 綠界沒回應：不知道有沒有扣款，不能說「沒扣款」。App 會接著來問 /ecpg/query
  if (Number(r.RtnCode) === -1) return json({ ok: false, unknown: true, message: '還在跟銀行確認這筆付款，先不要再付一次。' }, 504, request, env);
  if (String(r.RtnCode) !== '1') {
    // 綠界同一個編號只能付一次：這筆記成失敗，App 會換一個新編號讓客人再試（renew）。編號重複代表上一次其實送到了，要先問結果
    if (/repeated|重複/i.test(String(r.RtnMsg || ''))) return json({ ok: false, unknown: true, message: '還在跟銀行確認這筆付款，先不要再付一次。' }, 409, request, env);
    const t1 = await applyResult(env, { MerchantTradeNo: no, RtnCode: String(r.RtnCode), RtnMsg: r.RtnMsg || '' }, ctx);
    return json({ ok: false, renew: true, message: `${(t1 && t1.failMsg) || '付款沒有成功'}，沒有扣款。可以換一張卡再試。` }, 402, request, env);
  }
  if (r.ThreeDInfo && r.ThreeDInfo.ThreeDURL) return json({ ok: true, threeD: String(r.ThreeDInfo.ThreeDURL) }, 200, request, env);
  const t2 = await applyEcpg(env, r, 'pay', ctx);
  if (t2 && t2.status === 'paid') return json({ ok: true, paid: true }, 200, request, env);
  return json({ ok: false, unknown: true, message: '還在跟銀行確認這筆付款，先不要再付一次。' }, 200, request, env);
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
async function handleEcpgQuery(request, env, url, ctx) {
  const no = String(url.searchParams.get('no') || '').slice(0, 20);
  let t = ORDER_NO.test(no) ? await getOrder(env, no) : null, state;
  if (!t) return json({ ok: false, paid: false, status: 'unknown' }, 404, request, env);
  if (url.searchParams.get('check') === '1') ({ t, state } = await checkTrade(env, t, ctx));
  return json({ ok: true, paid: t.status === 'paid', status: t.status, state, failMsg: t.failMsg || null, amount: t.amount, item: t.item, parent: t.parent || null, method: (t.applePay ? 'Apple Pay' : '信用卡') + (t.card4 ? ' •••• ' + t.card4 : '') }, 200, request, env);
}

/* ---------- 2. 更新訂單（伺服器通知與買家帶回都走這裡，重送不會重複處理） ---------- */
async function applyResult(env, p, ctx) {
  const t = await getOrder(env, p.MerchantTradeNo || '');
  if (!t) return null;
  const amt = parseInt(p.TradeAmt || p.TotalAmount || '0', 10) || 0;
  if (amt && amt !== t.amount) { const flag = `金額不符：綠界 ${amt}，訂單 ${t.amount}`; if (t.flag !== flag) { t.flag = flag; await putOrder(env, t); } return t; }
  const code = String(p.RtnCode);
  if (code === '10300066') return t; // 綠界：付款結果待確認，還不能算成功或失敗
  let changed = null;
  if (code === '1') {
    if (t.status !== 'paid') { t.status = 'paid'; t.paidAt = new Date().toISOString(); t.paymentType = p.PaymentType || null; delete t.failMsg; changed = 'paid'; }
  } else if (code === '2' && p.BankCode) { // ATM 取號成功
    if (t.status === 'pending') { t.status = 'awaiting_atm'; t.atm = { bankCode: p.BankCode, account: p.vAccount, expire: p.ExpireDate }; changed = 'atm'; }
  } else if (t.status === 'pending') {
    t.status = 'failed'; t.failMsg = failZh(code, p.RtnMsg); t.failCode = code; changed = 'failed';
  }
  if (!changed) return t;
  t.ecpayTradeNo = p.TradeNo || t.ecpayTradeNo || null;
  if (p.card4) t.card4 = p.card4;
  if (p.apple) t.applePay = true;
  if (p.via) t.via = p.via;
  if (changed === 'paid' && t.kind !== 'balance') await markPaid(env, t);
  await putOrder(env, t);
  if (changed === 'paid') invKick(env, ctx, t.no); // 每收到一筆錢就開一張發票
  if (t.kind === 'balance') {
    const o = await getOrder(env, t.parent);
    // 買家可能開了兩次尾款付款頁：舊的那頁付成功也要算；尾款已付清又收到一筆 → 標記要退款
    if (o && changed === 'paid' && ((o.balance.status === 'paid' && o.balance.no !== t.no) || o.cancel)) {
      o.flag = o.cancel ? `已取消的訂單又收到尾款（${t.no}），請退款` : `尾款重複付款（${t.no}），請退款`; await putOrder(env, o);
      bg(ctx, notifySeller(env, o, '【要退款】', o.flag, 'dup-' + t.no));
    } else if (o && o.balance.status !== 'paid' && (o.balance.no === t.no || changed === 'paid')) {
      if (o.balance.no !== t.no) { o.balance.no = t.no; o.balance.pay = t.pay; o.balance.atm = t.atm || null; }
      o.balance.status = t.status === 'failed' ? 'unpaid' : t.status;
      if (t.atm) o.balance.atm = t.atm;
      if (t.paidAt) o.balance.paidAt = t.paidAt;
      if (t.failMsg) o.balance.failMsg = t.failMsg; else delete o.balance.failMsg;
      await putOrder(env, o);
      if (changed === 'paid') bg(ctx, notifyPaid(env, o, 'balance'));
      if (changed === 'atm') bg(ctx, notifyAtm(env, o, t));
    }
  } else {
    if (changed === 'paid') bg(ctx, notifyPaid(env, t, t.kind));
    if (changed === 'atm') bg(ctx, notifyAtm(env, t, t));
  }
  return t;
}
// 付款成功時：扣現貨、看是不是重複付款或賣超過。只在訂單上標記，錢一定照收、發票照開，由賣家決定退哪一筆
async function markPaid(env, t) {
  const flags = [];
  try {
    if (t.cancel) flags.push('已取消的訂單又收到付款，請退款');
    if (t.bk && !t.again) { const x = (await recentOrders(env, t.bk)).find(o => o.no !== t.no && o.status === 'paid'); if (x) flags.push(`可能重複付款：同一個人 2 天內也付了 ${x.no}，請確認要不要退一筆`); }
    if (MODELS[t.model] && MODELS[t.model].stock) {
      const left = await stockLeft(env, t.model, t.no);
      if (left !== null && left <= 0) flags.push('現貨不夠：付款時已經賣完了，請聯絡客人');
      await kvPut(env, `sold:${t.model}:${t.no}`, '1', { metadata: { at: t.paidAt }, expirationTtl: FIVE_YEARS });
    }
  } catch (e) { console.log('markPaid error', t.no, String((e && e.message) || e).slice(0, 80)); }
  if (flags.length) t.flag = flags.join('；');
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
async function handleOrderStatus(request, env, no, url, ctx) {
  let o = ORDER_NO.test(no) ? await getOrder(env, no) : null, state;
  if (o && o.kind === 'balance') o = await getOrder(env, o.parent);
  if (!o) return json({ ok: false }, 404, request, env);
  if (url.searchParams.get('check') === '1') { // 完成頁等不到通知時：直接問綠界
    if (o.status === 'pending' || o.status === 'awaiting_atm') { const c = await checkTrade(env, o, ctx); o = c.t; state = c.state; }
    else if (o.balance && (o.balance.status === 'pending' || o.balance.status === 'awaiting_atm') && o.balance.no) {
      const c = await checkTrade(env, await getOrder(env, o.balance.no), ctx); state = c.state; o = await getOrder(env, o.no);
    }
  }
  const b = o.balance ? { amount: o.balance.amount, status: o.balance.status, pay: o.balance.pay || null, atm: o.balance.atm || null, failMsg: o.balance.failMsg || null, due: o.balance.due || null } : null;
  const invOf = async (no, what) => { const r = no ? await invGet(env, no) : null; return r && r.no && !r.voided ? { what, no: r.no, mail: (r.used || r.req || {}).t === 'mail' || (r.used || r.req || {}).t === 'ubn' } : null; };
  const invoices = (await Promise.all([invOf(o.no, o.kind === 'deposit' ? '訂金' : ''), invOf(o.balance && o.balance.status === 'paid' ? o.balance.no : null, '尾款')])).filter(Boolean);
  return json({ ok: true, invoices, no: o.no, kind: o.kind || 'full', model: o.model, item: o.item, total: o.total || o.amount, amount: o.amount, pay: o.pay, applePay: !!o.applePay, status: o.status, state, atm: o.atm || null, failMsg: o.failMsg || null, balance: b, ship: o.ship || null, cancel: o.cancel ? o.cancel.kind : null, test: o.env !== 'prod' }, 200, request, env);
}

/* ---------- 4. 賣家後台 ----------
 * 先輸入密碼（ADMIN_KEY），通過後記在這個瀏覽器 7 天；密碼不會出現在網址。同一個網路 15 分鐘錯 8 次就先擋住。 */
const LOGIN_DAYS = 7;
async function hmacHex(key, msg) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg)))].map(b => b.toString(16).padStart(2, '0')).join('');
}
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
async function isAdmin(request, env) {
  if (!env.ADMIN_KEY) return false;
  const [exp, sig] = ((request.headers.get('Cookie') || '').match(/(?:^|;\s*)vgadm=(\d+)\.([0-9a-f]{64})/) || []).slice(1);
  return !!exp && +exp > Date.now() && same(sig, await hmacHex(env.ADMIN_KEY, 'vgadm|' + exp));
}
const ADMIN_CSS = `<style>body{font-family:system-ui,'Noto Sans TC',sans-serif;margin:0 auto;padding:16px;max-width:760px;font-size:16px;line-height:1.6;color:#111;background:#f4f4f5}h2{font-size:22px;margin:8px 0 16px}
.c{background:#fff;border:1px solid #ddd;border-radius:14px;padding:16px;margin:0 0 14px}.c h3{font-size:18px;margin:0 0 4px}.g{color:#666}.ok{color:#0a7a2f}.bad{color:#b00020}.wait{color:#8a5500}
.flag{background:#fff1f1;border:1px solid #e5a3a3;border-radius:10px;padding:10px 12px;margin:10px 0}.b{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}form{display:inline-flex;flex-wrap:wrap;gap:8px;margin:0}
button,input,select{font:inherit;padding:9px 14px;border-radius:10px;border:1px solid #bbb;background:#fff;color:#111}button{cursor:pointer}button.p{background:#111;color:#fff;border-color:#111}input{min-width:0;width:150px}a{color:#0645ad;word-break:break-all}
.st{display:grid;grid-template-columns:1fr auto;gap:8px 12px;align-items:center}</style>`;
const adminPage = (body, status = 200) => html(`<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="same-origin"><title>Vanguard 訂單</title>${ADMIN_CSS}</head><body>${body}</body></html>`, status);
const loginPage = (msg, status = 401) => adminPage(`<h2>Vanguard 賣家後台</h2><div class="c">${msg ? `<p class="bad">${esc(msg)}</p>` : ''}<form method="post" action="/admin/login"><input type="password" name="key" autocomplete="current-password" placeholder="後台密碼" style="width:220px"><button class="p">進入</button></form></div>`, status);
async function handleAdminLogin(request, env, url) {
  if (!env.ADMIN_KEY) return loginPage('後台密碼還沒設定。', 503);
  const ck = 'adm:' + (await sha256Hex(request.headers.get('CF-Connecting-IP') || 'local')).slice(0, 24);
  const n = +(await env.ORDERS.get(ck)) || 0;
  if (n >= 8) return loginPage('錯太多次了，請 15 分鐘後再試。', 429);
  const key = String(new URLSearchParams(await request.text()).get('key') || '');
  if (!same(await sha256Hex(key), await sha256Hex(env.ADMIN_KEY))) {
    await kvPut(env, ck, String(n + 1), { expirationTtl: 900 });
    return loginPage('密碼不對。');
  }
  const exp = Date.now() + LOGIN_DAYS * 864e5;
  return new Response(null, { status: 303, headers: { Location: '/admin', 'Set-Cookie': `vgadm=${exp}.${await hmacHex(env.ADMIN_KEY, 'vgadm|' + exp)}; Path=/admin; Max-Age=${LOGIN_DAYS * 86400}; HttpOnly; SameSite=Strict${url.protocol === 'https:' ? '; Secure' : ''}` } });
}
// 直接列出 order: 開頭的全部訂單，不另外維護清單（兩個人同時下單時清單會漏掉一筆）
async function allOrders(env, showAll) {
  const names = []; let cursor;
  do { const l = await env.ORDERS.list({ prefix: 'order:', cursor }); names.push(...l.keys); cursor = l.list_complete ? null : l.cursor; } while (cursor);
  const pick = names.filter(k => !k.metadata || (k.metadata.k !== 'balance' && (showAll || k.metadata.s === 'paid' || k.metadata.s === 'awaiting_atm')))
    .sort((a, b) => String((b.metadata && b.metadata.c) || '').localeCompare(String((a.metadata && a.metadata.c) || ''))).slice(0, 150);
  return (await Promise.all(pick.map(k => getOrder(env, k.name.slice(6))))).filter(o => o && o.kind !== 'balance' && (showAll || o.status === 'paid' || o.status === 'awaiting_atm'))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
// 黑貓：超過 2 萬要用「報值宅急便」，一件最多報 5 萬，所以貴的分箱
const packNote = o => { const m = MODELS[o.model]; if (!m || !m.stock) return ''; const n = m.boxes || 1; return `${n > 1 ? `分 ${n} 箱寄，` : ''}用黑貓「報值宅急便」，${n > 1 ? '每箱' : ''}報值 ${nt(Math.ceil((o.total || o.amount) / n))}`; };
const MAIL_NAME = { paid: '付款確認信', balance: '尾款確認信', atm: '轉帳資訊信', due: '付尾款通知', ship: '寄出通知', cancel: '取消／退款通知' };
async function handleAdmin(request, env, url) {
  if (!await isAdmin(request, env)) return loginPage('');
  const showAll = url.searchParams.get('all') === '1';
  const list = await allOrders(env, showAll);
  const label = { pending: '未付款', awaiting_atm: '等 ATM 轉帳', paid: '已付款', failed: '付款失敗', unpaid: '未付' };
  const cls = { paid: 'ok', failed: 'bad', awaiting_atm: 'wait' };
  const tm = iso => (iso ? twTime(new Date(iso)).slice(0, 16) : '');
  const act = (no, a, txt, ask, fields = '', p) => `<form method="post" action="/admin/do"${ask ? ` onsubmit="return confirm('${ask}')"` : ''}><input type="hidden" name="no" value="${esc(no)}"><input type="hidden" name="act" value="${a}">${fields}<button${p ? ' class="p"' : ''}>${txt}</button></form>`;
  const card = async o => {
    const full = o.status === 'paid' && (!o.balance || o.balance.status === 'paid'), stock = !!(MODELS[o.model] && MODELS[o.model].stock);
    const invLine = async (no, what) => {
      const r = await invGet(env, no);
      if (r && r.no && !r.voided) return `<div>${what}發票 <b>${esc(r.no)}</b>${r.mode === 'prod' ? '' : '（測試）'} ${act(no, 'void', '作廢', `確定作廢 ${esc(r.no)}？退款時才作廢`)}</div>`;
      return `<div>${what}發票 <b class="bad">${r && r.voided ? '已作廢' : r && r.err ? '開立失敗：' + esc(r.err) : '還沒開'}</b> ${act(no, 'issue', r && r.voided ? '重開' : '補開', `要開${what}發票嗎？`)}</div>`;
    };
    const mails = (await Promise.all(Object.keys(MAIL_NAME).map(async k => { let r = null; try { r = JSON.parse((await env.ORDERS.get(`mail:${o.no}:${k}`)) || 'null'); } catch {} return r && { k, ...r }; }))).filter(Boolean);
    const inv = (o.status === 'paid' ? await invLine(o.no, o.kind === 'deposit' ? '訂金' : '') : '') + (o.balance && o.balance.status === 'paid' ? await invLine(o.balance.no, '尾款') : '');
    const btns = [], boxes = (MODELS[o.model] && MODELS[o.model].boxes) || 1, nos = o.ship ? String(o.ship.no).split('、') : [];
    const track = Array.from({ length: boxes }, (_, i) => `<input name="track${i ? i + 1 : ''}" ${i ? '' : 'required '}placeholder="${boxes > 1 ? `第 ${i + 1} 箱` : ''}${stock ? '黑貓' : 'FedEx '}單號" value="${esc(nos[i] || '')}"${boxes > 1 ? ' style="width:190px"' : ''}>`).join('');
    if (o.status === 'paid' && !o.cancel) {
      if (o.balance && o.balance.status !== 'paid') btns.push(act(o.no, 'due', o.balance.due ? '再通知一次付尾款' : '原廠做好了，通知付尾款', `會寄 Email 請客人 ${BALANCE_DAYS} 天內付尾款，確定？`, '', !o.balance.due));
      if (full) btns.push(act(o.no, 'ship', o.ship ? '改單號，再寄一次通知' : '已寄出，通知客人', '會寄 Email 給客人，單號確認過了嗎？', track, !o.ship));
      btns.push(act(o.no, 'cancel', '取消並退款', '這裡只記錄和寄信，退刷要到綠界後台做。綠界已經退好了嗎？'));
    } else if (o.status !== 'paid' && !o.cancel) btns.push(act(o.no, 'check', '問綠界付了沒', ''));
    if (o.flag) btns.push(act(o.no, 'unflag', '這件事處理好了', ''));
    return `<div class="c" id="${esc(o.no)}"><h3>${esc(o.item)}</h3><div class="g">${tm(o.createdAt)}・${esc(o.no)}${o.env === 'prod' ? '' : '・測試'}</div>
      ${o.flag ? `<div class="flag bad">${esc(o.flag)}</div>` : ''}
      <div>${o.kind === 'deposit' ? `總價 ${nt(o.total)}<br>訂金` : '全額'} ${nt(o.amount)}・${o.pay === 'atm' ? 'ATM' : o.applePay ? 'Apple Pay' : '信用卡'} <b class="${cls[o.status] || 'g'}">${label[o.status] || esc(o.status)}</b>${o.status === 'failed' && o.failMsg ? `（${esc(o.failMsg)}）` : ''}${o.balance ? `<br>尾款 ${nt(o.balance.amount)} <b class="${cls[o.balance.status] || 'g'}">${label[o.balance.status] || esc(o.balance.status)}</b>${o.balance.due ? `・${tm(o.balance.due.at)} 已通知` : ''}` : ''}</div>
      ${o.cancel ? `<div class="bad"><b>已取消並退款</b> ${tm(o.cancel.at)}</div>` : ''}${o.ship ? `<div class="ok"><b>已寄出</b> ${tm(o.ship.at)}・${esc(o.ship.by)} ${esc(o.ship.no)}</div>` : ''}
      ${inv}${o.invReq && o.invReq.t !== 'mail' ? `<div class="g">${{ bar: '手機條碼 ', ubn: '統編 ', love: '捐贈 ' }[o.invReq.t]}${esc(o.invReq.v)}${o.invReq.n ? ' ' + esc(o.invReq.n) : ''}</div>` : ''}
      <div style="margin-top:8px">${esc(o.name)}　${esc(o.phone)}<br>${esc(o.email)}<br>${esc(o.addr)}</div>
      ${full && stock && !o.ship && !o.cancel ? `<div><b>${packNote(o)}</b></div>` : ''}
      ${mails.map(m => `<div>${MAIL_NAME[m.k]} ${m.ok ? `<span class="ok">寄了 ${tm(m.at)}</span>` : `<b class="bad">沒寄出：${esc(m.err)}</b>`} ${act(o.no, 'mail', '重寄', '再寄一次給客人？', `<input type="hidden" name="kind" value="${m.k}">`)}</div>`).join('')}
      <div class="b">${btns.join('')}</div></div>`;
  };
  const stock = await Promise.all(Object.keys(MODELS).filter(k => MODELS[k].stock).map(async k => { const n = await stockLeft(env, k); return `<span>${k}　<b class="${n !== null && n <= 0 ? 'bad' : ''}">${n === null ? '沒設定（不限量）' : n <= 0 ? '賣完' + (n < 0 ? `，多賣 ${-n}` : '') : '剩 ' + n}</b></span>${act('', 'stock', '儲存', '', `<input type="hidden" name="model" value="${k}"><input name="n" type="number" min="0" max="999" inputmode="numeric" placeholder="手上幾${MODELS[k].unit || '支'}" style="width:110px">`)}`; }));
  const mailOff = !env.RESEND_API_KEY || !env.RESEND_FROM ? '<div class="c flag bad"><b>寄信還沒設定</b><br>客人收不到確認信，你也收不到新訂單通知。</div>' : !env.SELLER_EMAIL ? '<div class="c flag bad"><b>還沒設定你收通知的信箱</b></div>' : '';
  const cards = []; for (const o of list) cards.push(await card(o));
  return adminPage(`<h2>Vanguard 訂單</h2>${mailOff}
    <div class="c"><h3>現貨數量</h3><p class="g" style="margin:0 0 10px">填手上現在可以賣的數量，賣到 0 就自動停賣。清空再按儲存＝不限量。</p><div class="st">${stock.join('')}</div></div>
    <p>${list.length} 筆${showAll ? '（含沒付款的）　<a href="/admin">只看付款的</a>' : '已付款或等轉帳　<a href="/admin?all=1">也看沒付款的</a>'}</p>${cards.join('') || '<div class="c">還沒有訂單。</div>'}`);
}
async function handleAdminDo(request, env, url) {
  const from = request.headers.get('Origin'); if (from && from !== 'null' && from !== url.origin) return loginPage('請從後台頁面操作。', 403);
  if (!await isAdmin(request, env)) return loginPage('請先輸入密碼。');
  const f = Object.fromEntries(new URLSearchParams(await request.text()));
  const no = String(f.no || '').toUpperCase(), to = '/admin' + (no ? '#' + encodeURIComponent(no) : '');
  const say = (title, msg) => page(title, msg, to, '回到訂單');
  if (f.act === 'stock') {
    if (!Object.hasOwn(MODELS, f.model) || !MODELS[f.model].stock) return say('沒有成功', '找不到這個現貨型號。');
    const v = String(f.n ?? '').trim();
    if (v !== '' && !/^\d{1,3}$/.test(v)) return say('沒有成功', '數量請填 0 到 999。');
    if (v === '') await env.ORDERS.delete('stock:' + f.model); else await kvPut(env, 'stock:' + f.model, JSON.stringify({ n: +v, at: new Date().toISOString() }));
    return say('完成', v === '' ? `${MODELS[f.model].name} 改成不限量。` : `${MODELS[f.model].name} 現貨改成 ${+v}。`);
  }
  if (!ORDER_NO.test(no)) return say('沒有成功', '訂單編號不對。');
  if (f.act === 'void' || f.act === 'issue') {
    const r = f.act === 'void' ? await invVoid(env, no, '退款') : await invIssue(env, no, true);
    return say(r.ok ? '完成' : '沒有成功', r.ok ? `發票 ${r.rec.no} 已${f.act === 'void' ? '作廢' : '開立'}。` : '沒有成功：' + r.error);
  }
  const o = await getOrder(env, no); if (!o || o.kind === 'balance') return say('沒有成功', '找不到這筆訂單。');
  const mailed = r => (r.ok ? '，信已經寄給客人' : `，但是信沒寄出（${r.err}），請自己通知客人`), now = new Date().toISOString();
  if (f.act === 'check') { const c = await checkTrade(env, o, null); return say('完成', `綠界的結果：${{ paid: '已付款', failed: '付款失敗', '3d': '停在銀行驗證頁，沒有扣款', unsent: '客人沒有送出付款', wait: '還沒付款' }[c.state] || '現在問不到，請過一分鐘再試'}。`); }
  if (f.act === 'unflag') { delete o.flag; await putOrder(env, o); return say('完成', '提醒已經拿掉。'); }
  if (o.status !== 'paid') return say('沒有成功', '這筆訂單還沒付款。');
  if (f.act === 'mail') { if (!MAIL_NAME[f.kind]) return say('沒有成功', '沒有這種信。'); const r = await mailBuyer(env, o, f.kind, true); return say(r.ok ? '完成' : '沒有成功', r.ok ? '信已經寄給客人。' : '信沒寄出：' + r.err); }
  if (o.cancel) return say('沒有成功', '這筆訂單已經取消了。');
  if (f.act === 'due') {
    if (!o.balance || o.balance.status === 'paid') return say('沒有成功', '這筆沒有要付的尾款。');
    o.balance.due = { at: now, by: twTime(new Date(Date.now() + BALANCE_DAYS * 864e5)).slice(0, 10) }; await putOrder(env, o);
    return say('完成', '已記錄通知付尾款' + mailed(await mailBuyer(env, o, 'due', true)) + '。');
  }
  if (f.act === 'ship') {
    const nos = [f.track, f.track2].map(x => String(x || '').trim().slice(0, 40)).filter(Boolean), track = nos.join('、');
    if (!nos.length || nos.some(x => !/^[0-9A-Za-z-]{6,40}$/.test(x))) return say('沒有成功', '單號請填 6 碼以上的數字或英文。');
    if (new Set(nos).size < nos.length) return say('沒有成功', '兩箱的單號一樣，請再看一次。');
    if (o.balance && o.balance.status !== 'paid') return say('沒有成功', '尾款還沒付清，不能寄出。');
    o.ship = { at: now, by: MODELS[o.model] && MODELS[o.model].stock ? '黑貓宅急便' : 'FedEx', no: track }; await putOrder(env, o);
    return say('完成', '已記錄寄出' + mailed(await mailBuyer(env, o, 'ship', true)) + '。');
  }
  if (f.act === 'cancel') {
    o.cancel = { at: now, kind: 'refund' }; await putOrder(env, o);
    if (!o.ship) await env.ORDERS.delete(`sold:${o.model}:${o.no}`); // 還沒寄出就取消，現貨加回來
    return say('完成', '已記錄取消並退款' + mailed(await mailBuyer(env, o, 'cancel', true)) + '。發票記得按「作廢」。');
  }
  return say('沒有成功', '不認得這個動作。');
}

/* ---------- 5. 寄信（Resend） ----------
 * 每一封的結果都記在 KV「mail:<訂單>:<哪一封>」，後台看得到有沒有寄出、可以重寄。寄信失敗不影響付款。 */
async function sendMail(env, key, to, subject, body, force) {
  const mk = 'mail:' + key; let old = null; try { old = JSON.parse((await env.ORDERS.get(mk)) || 'null'); } catch {}
  if (old && old.ok && !force) return old;
  let rec = { ok: false, err: '' };
  if (!env.RESEND_API_KEY || !env.RESEND_FROM) rec.err = '寄信還沒設定';
  else if (!to) rec.err = '沒有收件信箱';
  else for (let i = 0; i < 2 && !rec.ok; i++) {
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 8e3);
    try {
      const r = await fetch((env.RESEND_BASE || 'https://api.resend.com') + '/emails', {
        method: 'POST', signal: ac.signal,
        // 綠界通知和買家回來會同時觸發：同一個 Idempotency-Key，Resend 只會寄一封
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': key + (force ? ':' + Math.floor(Date.now() / 5e3) : '') },
        body: JSON.stringify({ from: env.RESEND_FROM, to, subject, ...(env.SELLER_EMAIL && to !== env.SELLER_EMAIL ? { reply_to: env.SELLER_EMAIL } : {}), html: `<div style="font-family:sans-serif;font-size:16px;line-height:1.7;color:#111">${body}</div>` }),
      });
      if (r.ok || r.status === 409) rec = { ok: true };
      else { rec.err = `寄信服務回 ${r.status}`; if (r.status < 500 && r.status !== 429) break; }
    } catch { rec.err = '寄信服務沒有回應'; } finally { clearTimeout(tm); }
    if (!rec.ok && i === 0) await new Promise(r => setTimeout(r, 1500));
  }
  rec.at = new Date().toISOString();
  console.log('mail', key, rec.ok ? 'sent' : rec.err);
  await kvPut(env, mk, JSON.stringify(rec), { expirationTtl: 400 * 86400 });
  return rec;
}
const nt = n => 'NT$' + Number(n).toLocaleString('en-US');
const orderInfo = o => `訂單編號：<b>${esc(o.no)}</b><br>型號：${esc(o.item)}<br>商品總價：${nt(o.total || o.amount)}`;
function buyerMail(o, kind) { // 每一封給客人的信：[主旨, 內容]
  const link = `${o.back}#/done/${o.no}`, a = `<a href="${esc(link)}">${esc(link)}</a>`, stock = !!(MODELS[o.model] && MODELS[o.model].stock), b = o.balance;
  const two = o.ship ? String(o.ship.no).includes('、') : !!(MODELS[o.model] && MODELS[o.model].boxes === 2); // 分兩箱寄（V1S）
  if (kind === 'paid' && o.kind === 'deposit') return ['訂金付款完成', `我們收到您的訂金 ${nt(o.amount)} 了，會向美國原廠叫貨，約 2 週從美國寄出。<br>原廠寄出前會再 Email 通知您，請在通知後 ${BALANCE_DAYS} 天內付清尾款 ${nt(b.amount)}，付清後原廠用 FedEx 直接寄到您家。付尾款在這裡：${a}<br>FedEx 從美國寄來時，海關會傳 EZ WAY 實名認證簡訊給您，請按確認；關稅和運費由我們負擔。<br>付訂金後 24 小時內可以取消並全額退款；之後已向原廠下單，因個人因素取消，訂金不退。超過 2 週還沒寄出或原廠延遲，可以取消並全額退款。`];
  if (kind === 'paid') return ['付款完成', `我們收到您的付款 ${nt(o.amount)} 了。${stock ? `這是台灣現貨，會在 2 個工作天內用黑貓宅急便${two ? '分兩箱' : ''}寄出，寄出時會再 Email 給您單號。<br>建議開箱時錄影；運送中撞壞，請在收到後 24 小時內傳照片給我們，我們直接換新。` : '會向美國原廠叫貨，約 2 週用 FedEx 寄出。海關會傳 EZ WAY 實名認證簡訊給您，請按確認。'}<br>查訂單：${a}`];
  if (kind === 'balance' && b) return ['尾款付款完成', `我們收到您的尾款 ${nt(b.amount)} 了，這筆訂單已全部付清，原廠會用 FedEx 直接寄到您家，寄出時會再 Email 給您單號。<br>海關會傳 EZ WAY 實名認證簡訊給您，請按確認，包裹才不會卡在海關。`];
  if (kind === 'due' && b) return ['您的麥克風做好了，請付尾款', `原廠已經做好您的 ${esc(o.item)}，付清尾款就會用 FedEx 直接寄到您家。<br>尾款：<b>${nt(b.amount)}</b><br>請在 <b>${esc((b.due && b.due.by) || '')}</b> 前付清：${a}`];
  if (kind === 'ship' && o.ship) return ['您的麥克風寄出了', `${esc(o.item)} 已經用${esc(o.ship.by)}${two ? '分兩箱' : ''}寄出${two ? '，兩箱到的時間可能不一樣' : ''}。<br>查件單號：<b>${esc(o.ship.no)}</b><br>${o.ship.by === 'FedEx' ? '海關會傳 EZ WAY 實名認證簡訊給您，請按確認，包裹才不會卡在海關。<br>' : ''}建議開箱時錄影；運送中撞壞，請在收到後 24 小時內傳照片給我們，我們直接換新。<br>收到隔天起 7 天內可以無條件退貨。`];
  if (kind === 'cancel' && o.cancel) return ['訂單已取消並退款', `這筆訂單已經取消，付過的錢 ${nt(o.amount + (b && b.status === 'paid' ? b.amount : 0))} 全額退還。${o.pay === 'atm' ? '款項會退到您提供的帳戶。' : '信用卡退款會退回原卡，入帳時間依發卡銀行，通常會出現在這期或下一期帳單。'}`];
  return null;
}
async function mailBuyer(env, o, kind, force) {
  if (kind === 'atm') return notifyAtm(env, o, o, force);
  const m = buyerMail(o, kind); if (!m) return { ok: false, err: '這筆訂單不適用這封信' };
  return sendMail(env, `${o.no}:${kind}`, o.email, `Vanguard ${m[0]} · ${o.no}`, `${esc(o.name)} 您好，<br><br>${m[1]}<br><br>${orderInfo(o)}`, force);
}
const notifySeller = (env, o, todo, note, key) => sendMail(env, `${o.no}:s-${key}`, env.SELLER_EMAIL, `${todo} ${o.item} · ${o.no}`, `${note ? `<b>${esc(note)}</b><br><br>` : ''}${orderInfo(o)}<br>買家：${esc(o.name)} ${esc(o.phone)}<br>${esc(o.email)}<br>收件地址：${esc(o.addr)}`);
async function notifyPaid(env, o, what) {
  const todo = o.flag ? '【先看提醒】' : what === 'deposit' ? '【要向原廠下單】' : what === 'balance' ? '【請原廠 FedEx 寄出】' : '【要寄貨・2 個工作天內黑貓】';
  await Promise.all([mailBuyer(env, o, what === 'balance' ? 'balance' : 'paid'), notifySeller(env, o, todo, o.flag || packNote(o), what)]);
}
const notifyAtm = (env, o, t, force) => sendMail(env, `${t.no}:atm`, o.email, `Vanguard ATM 轉帳資訊 · ${o.no}`, `${esc(o.name)} 您好，<br><br>請在 <b>${esc(t.atm && t.atm.expire)}</b> 前轉帳：<br>銀行代碼：<b>${esc(t.atm && t.atm.bankCode)}</b><br>帳號：<b>${esc(t.atm && t.atm.account)}</b><br>金額：${nt(t.amount)}<br><br>轉帳完成後會再寄確認信給您。`, force);

/* ---------- 路由 ---------- */
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const p = url.pathname, post = request.method === 'POST', get = request.method === 'GET';
    if (request.method === 'OPTIONS') return new Response(null, { headers: { ...cors(request, env), 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Max-Age': '86400' } });
    if (p === '/checkout' && post) return handleCheckout(request, env, url, ctx);
    if (p === '/checkout-balance' && post) return handleBalance(request, env, url, ctx);
    if (p === '/ecpg/token' && post) return handleEcpgToken(request, env, url, ctx);
    if (p === '/ecpg/pay' && post) return handleEcpgPay(request, env, ctx);
    if (p === '/ecpg/query' && get) return handleEcpgQuery(request, env, url, ctx);
    if (p === '/ecpg-notify' && post) return handleEcpgNotify(request, env, ctx);
    if (p === '/ecpg-result' && post) return handleEcpgResult(request, env, ctx);
    if ((p === '/ecpay/notify' || p === '/ecpay/atm-info') && post) return handleServerNotify(request, env, ctx);
    if ((p === '/ecpay/result' || p === '/ecpay/atm-back') && post) return handleBuyerBack(request, env, ctx);
    if (p === '/stock' && get) return handleStock(request, env);
    if (p.startsWith('/order/') && get) return handleOrderStatus(request, env, p.slice(7), url, ctx);
    if (p === '/admin/login' && post) return handleAdminLogin(request, env, url);
    if (p === '/admin/do' && post) return handleAdminDo(request, env, url);
    if (p === '/admin' && get) return handleAdmin(request, env, url);
    if (p === '/') return new Response('Vanguard Taiwan API', { headers: { 'content-type': 'text/plain' } });
    return new Response('Not found', { status: 404 });
  },
};
const termsVersion = () => TERMS_VERSION; // 測試用（Worker 只能匯出函式，不能匯出文字）
export { checkMac, ecpayUrlEncode, MODELS, termsVersion, invEncrypt, invDecrypt, invConfig };
