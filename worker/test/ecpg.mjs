// 信用卡付款面板（綠界站內付 2.0）測試：先跑本機後台（npx wrangler dev --config worker/wrangler.toml --local --port 8788 --var OPEN_ASK:1），再 node worker/test/ecpg.mjs
// 拿 Token 會真的連綠界「測試環境」（公開測試帳號，不會扣款）；付款結果用公開測試金鑰自己加密，模擬綠界送來的通知。
import { invEncrypt, termsVersion } from '../worker.js';
const API = process.env.API || 'http://localhost:8788', AGREE = termsVersion();
const CFG = { merchantId: '3002607', hashKey: 'pwFHCqoQZGmho4w6', hashIV: 'EkRm7iFT261dpevs' }; // 綠界官方公開的測試特店
const buyer = { name: '測試買家', phone: '0912345678', addr: '台北市信義區測試路 1 號', email: 'test@example.com', back: 'http://localhost:8790/', agree: AGREE, again: '1' };
const post = async (path, obj) => { const r = await fetch(API + path, { method: 'POST', headers: { 'content-type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(obj) }); return { s: r.status, j: await r.json().catch(() => null) }; };
const q = async no => (await (await fetch(API + '/ecpg/query?no=' + no)).json());
const st = async no => (await (await fetch(API + '/order/' + no)).json());
const result = (no, amt, code = 1, c4 = '2222') => ({ RtnCode: code, RtnMsg: code === 1 ? 'Success' : 'Fail', MerchantID: CFG.merchantId, OrderInfo: { MerchantTradeNo: no, TradeNo: '2412071234567890', TradeAmt: amt, TradeDate: '2026/12/07 10:00:00', PaymentType: 'Credit', ChargeFee: 0, TradeStatus: code === 1 ? '1' : '0' }, CardInfo: { Card6No: '431195', Card4No: c4 } });
const notify = async d => { const r = await fetch(API + '/ecpg-notify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ MerchantID: CFG.merchantId, RpHeader: { Timestamp: 1 }, TransCode: 1, TransMsg: '', Data: await invEncrypt(CFG, d) }) }); return { s: r.status, t: await r.text() }; };
const back3d = async d => { const r = await fetch(API + '/ecpg-result', { method: 'POST', body: new URLSearchParams({ ResultData: JSON.stringify({ MerchantID: CFG.merchantId, TransCode: 1, Data: await invEncrypt(CFG, d) }) }), redirect: 'manual' }); return r.text(); };
let pass = 0, fail = 0; const ok = (n, c, i) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (i ? ' — ' + i : '')); };

console.log('— 拿 Token 前的檢查');
ok('沒同意條款被擋', (await post('/ecpg/token', { ...buyer, agree: '', kind: 'order', model: 'V13' })).s === 400);
ok('不存在的型號被擋', (await post('/ecpg/token', { ...buyer, kind: 'order', model: 'V99' })).s === 404);
ok('資料不完整被擋', (await post('/ecpg/token', { ...buyer, phone: '123', kind: 'order', model: 'V13' })).s === 400);
ok('發票格式錯被擋', (await post('/ecpg/token', { ...buyer, kind: 'order', model: 'V13', invT: 'ubn', invV: '1' })).s === 400);

console.log('— 一次付清（V13）');
let r = await post('/ecpg/token', { ...buyer, kind: 'order', model: 'V13', amount: 1 });
ok('綠界測試環境給 Token', r.j && r.j.ok && !!r.j.ecpg.token, JSON.stringify(r.j).slice(0, 160));
const a = r.j && r.j.ecpg && r.j.ecpg.no;
ok('金額由後台決定（前端亂傳 1 元沒用）', r.j && r.j.ecpg && r.j.ecpg.amount === 42800);
ok('付款前查詢＝還沒付', a && (await q(a)).paid === false);
ok('別人的 Email 不能付這筆', (await post('/ecpg/pay', { no: a, payToken: 'x', email: 'other@example.com' })).s === 404);
ok('假通知（亂加密）被拒', (await fetch(API + '/ecpg-notify', { method: 'POST', body: JSON.stringify({ Data: 'AAAA' }) })).status === 400);
ok('金額不符的通知不算付款', (await notify(result(a, 1)), (await q(a)).paid === false));
let n = await notify(result(a, 42800));
ok('綠界通知回 1|OK', n.t === '1|OK');
let s = await q(a);
ok('通知後＝已付款、記卡號末四碼', s.paid && /2222$/.test(s.method), JSON.stringify(s));
ok('重送通知不出錯', (await notify(result(a, 42800))).t === '1|OK');
ok('完成頁查得到', (await st(a)).status === 'paid');

console.log('— 現貨型號付全額');
for (const [mm, amt] of [['V1S', 69900], ['V1', 36900]]) { const x = await post('/ecpg/token', { ...buyer, kind: 'order', model: mm }); ok(`${mm} 現貨付全額 ${amt}`, x.j && x.j.ecpg && x.j.ecpg.amount === amt && !x.j.ecpg.deposit, JSON.stringify(x.j).slice(0, 120)); }
ok('V24 叫貨先付 40% = 123,600', (await post('/ecpg/token', { ...buyer, kind: 'order', model: 'V24' })).j.ecpg.amount === 123600);

console.log('— 3D 驗證回來（失敗）');
r = await post('/ecpg/token', { ...buyer, kind: 'order', model: 'V1' });
const c = r.j && r.j.ecpg && r.j.ecpg.no;
let h = await back3d(result(c, 36900, 0));
ok('3D 失敗 → 回 App 帶 ecpg_fail', h.includes('ecpg_no=' + c) && h.includes('ecpg_fail=1'));
ok('訂單記成失敗', (await q(c)).status === 'failed');
ok('失敗後綠界又說成功 → 照樣算付款', (await notify(result(c, 36900)), (await q(c)).paid));

console.log('— 訂金＋尾款（V14）');
r = await post('/ecpg/token', { ...buyer, kind: 'order', model: 'V14' });
const d = r.j && r.j.ecpg && r.j.ecpg.no;
ok('訂金 30% = 52,200', r.j && r.j.ecpg && r.j.ecpg.amount === 52200);
ok('訂金還沒付不能付尾款', (await post('/ecpg/token', { kind: 'balance', parent: d })).s === 409);
h = await back3d(result(d, 52200));
ok('3D 成功 → 回 App 不帶失敗', h.includes('ecpg_no=' + d) && !h.includes('ecpg_fail'));
r = await post('/ecpg/token', { kind: 'balance', parent: d });
const e = r.j && r.j.ecpg && r.j.ecpg.no;
ok('尾款 Token、金額 121,700', r.j && r.j.ok && r.j.ecpg.amount === 121700, JSON.stringify(r.j).slice(0, 160));
ok('尾款在別支手機也能付（不用 Email）', (await post('/ecpg/pay', { no: e, payToken: 'bad-token', email: '' })).s !== 404);
await notify(result(e, 121700, 1, '4242'));
s = await st(d);
ok('尾款付清 → 整筆全部付清', s.status === 'paid' && s.balance.status === 'paid', JSON.stringify(s.balance));
ok('已付清不能再付', (await post('/ecpg/token', { kind: 'balance', parent: d })).s === 409);

console.log('— Apple Pay');
r = await post('/ecpg/token', { ...buyer, kind: 'order', model: 'V1' });
const ap = r.j && r.j.ecpg && r.j.ecpg.no;
ok('信用卡＋Apple Pay 一起要 Token，綠界接受', !!ap, JSON.stringify(r.j).slice(0, 120));
{ const d = result(ap, 36900, 1, '5678'); d.OrderInfo.PaymentType = 'ApplePay'; await notify(d); }
s = await q(ap);
ok('Apple Pay 通知 → 已付款、顯示 Apple Pay', s.paid && /^Apple Pay/.test(s.method), JSON.stringify(s));
ok('完成頁標 Apple Pay', (await st(ap)).applePay === true);

console.log('— 直接問綠界這筆付了沒');
const ask = async no => (await (await fetch(API + '/ecpg/query?check=1&no=' + no)).json());
r = await post('/ecpg/token', { ...buyer, kind: 'order', model: 'V13' });
s = await ask(r.j.ecpg.no);
ok('沒送出的 → unsent，不算付款', s.state === 'unsent' && !s.paid, JSON.stringify(s));
s = await (await fetch(API + '/order/' + r.j.ecpg.no + '?check=1')).json();
ok('完成頁也問得到', s.ok && s.state === 'unsent' && s.status === 'pending');
const bp = await post('/ecpg/pay', { no: r.j.ecpg.no, payToken: 'bad-token', email: 'test@example.com' });
ok('付款被退 → 中文訊息、請 App 換新編號', bp.j.renew === true && !/[a-z]{4,}/i.test(bp.j.message), JSON.stringify(bp.j));
ok('同一個編號不能再用', (await post('/ecpg/pay', { no: r.j.ecpg.no, payToken: 'x', email: 'test@example.com' })).j.renew === true);
const me = { ...buyer, again: '', email: `ec${Date.now()}@example.com`, kind: 'order', model: 'V13' };
r = await post('/ecpg/token', me); await notify(result(r.j.ecpg.no, 42800));
const dd = await post('/ecpg/token', me);
ok('付過了再按付款 → 先問，不開面板', dd.s === 409 && dd.j.dup === 'paid' && dd.j.no === r.j.ecpg.no, JSON.stringify(dd.j));
ok('說要再買一支 → 可以', (await post('/ecpg/token', { ...me, again: '1' })).j.ok);
r = await post('/ecpg/token', { ...me, email: 'w' + me.email }); await notify({ ...result(r.j.ecpg.no, 42800, 10300066) });
ok('綠界說「待確認」→ 不算失敗', (await q(r.j.ecpg.no)).status === 'pending');

console.log(`\n${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
