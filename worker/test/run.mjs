// 金流＋發票測試：先跑本機後台（npx wrangler dev --config worker/wrangler.toml --local --port 8788），再 node worker/test/run.mjs
// 用的是綠界公開測試帳號，不會扣款；發票開在綠界測試環境，是假發票。
import { checkMac } from '../worker.js';
const API = process.env.API || 'http://localhost:8788', K = 'pwFHCqoQZGmho4w6', IV = 'EkRm7iFT261dpevs', AGREE = '2026-12-08', ADMIN = 'local-test-admin';
const sign = async p => { p.CheckMacValue = await checkMac(p, K, IV); return p; };
const post = async (path, p, s = true) => { if (s) await sign(p); const r = await fetch(API + path, { method: 'POST', body: new URLSearchParams(p), redirect: 'manual' }); return { s: r.status, t: await r.text() }; };
const st = async no => (await (await fetch(API + '/order/' + no)).json());
const raw = async (path, f) => (await fetch(API + path, { method: 'POST', body: new URLSearchParams(f) })).text();
const buyer = { name: '測試買家', phone: '0912345678', addr: '台北市信義區測試路 1 號', email: 'test@example.com', back: 'http://localhost:8790/', agree: AGREE };
const tno = h => (h.match(/name="MerchantTradeNo" value="(VG\d{6}[A-Z0-9]{8})"/) || [])[1] || (h.match(/VG\d{6}[A-Z0-9]{8}/) || [])[0];
const amtOf = h => (h.match(/name="TotalAmount" value="(\d+)"/) || [])[1];
const choose = h => (h.match(/name="ChoosePayment" value="(\w+)"/) || [])[1];
const base = (no, amt, x = {}) => ({ MerchantID: '3002607', MerchantTradeNo: no, RtnCode: '1', RtnMsg: 'paid', TradeNo: '2412031234567890', TradeAmt: String(amt), PaymentDate: '2026/12/04 10:30:00', PaymentType: 'Credit_CreditCard', PaymentTypeChargeFee: '0', TradeDate: '2026/12/04 10:20:00', SimulatePaid: '0', CustomField1: '', CustomField2: '', CustomField3: '', CustomField4: '', StoreID: '', ...x });
const atmInfo = (no, amt) => ({ MerchantID: '3002607', MerchantTradeNo: no, RtnCode: '2', RtnMsg: 'Get VirtualAccount Succeeded', TradeNo: '2412031234567891', TradeAmt: String(amt), PaymentType: 'ATM_LAND', TradeDate: '2026/12/04 10:20:00', BankCode: '005', vAccount: '5219111913051234', ExpireDate: '2099/12/31', StoreID: '', CustomField1: '', CustomField2: '', CustomField3: '', CustomField4: '' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const waitInv = async (no, n) => { for (let i = 0; i < 20; i++) { const s = await st(no); if ((s.invoices || []).length >= n) return s; await sleep(1000); } return st(no); };
let pass = 0, fail = 0; const ok = (n, c, i) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (i ? ' — ' + i : '')); };

console.log('— 下單檢查');
ok('沒同意條款被擋', (await raw('/checkout', { ...buyer, agree: '', model: 'V13', pay: 'card' })).includes('請先同意'));
ok('舊版條款被擋', (await raw('/checkout', { ...buyer, agree: '2025-01-01', model: 'V13', pay: 'card' })).includes('請先同意'));
ok('不存在的型號被擋', (await raw('/checkout', { ...buyer, model: 'V99', pay: 'card' })).includes('找不到'));
ok('資料不完整被擋', (await raw('/checkout', { ...buyer, name: '', phone: '123', model: 'V13', pay: 'card' })).includes('不完整'));
ok('手機條碼格式錯被擋', (await raw('/checkout', { ...buyer, model: 'V13', pay: 'card', invT: 'bar', invV: 'ABC' })).includes('手機條碼格式不對'));
ok('統編不是 8 碼被擋', (await raw('/checkout', { ...buyer, model: 'V13', pay: 'card', invT: 'ubn', invV: '123' })).includes('統一編號要 8 碼'));
const evil = await raw('/checkout', { ...buyer, back: 'https://evil.example/', model: 'V13', pay: 'card' });
ok('陌生網址不能當付款後回跳', !evil.includes('evil.example'));

console.log('— 一次付清＋發票');
let h = await raw('/checkout', { ...buyer, model: 'V13', pay: 'card' }); const a = tno(h);
ok('V13 全額 42,800', amtOf(h) === '42800');
let r = await post('/ecpay/notify', base(a, 42800), false); r.t = r.t; // 沒簽章
ok('假簽章被拒絕', r.s === 400 && (await st(a)).status === 'pending');
r = await post('/ecpay/notify', base(a, 1)); ok('金額不符不算付款', (await st(a)).status === 'pending');
r = await post('/ecpay/result', base(a, 42800)); let s = await waitInv(a, 1);
ok('刷卡成功 → 已付、帶回完成頁', s.status === 'paid' && r.t.includes('#/done/' + a));
ok('自動開 1 張發票', s.invoices.length === 1 && /^[A-Z]{2}\d{8}$/.test(s.invoices[0].no), JSON.stringify(s.invoices));
const inv1 = s.invoices[0] && s.invoices[0].no; await post('/ecpay/notify', base(a, 42800)); await sleep(2500);
ok('重送通知不重開發票', (await st(a)).invoices[0].no === inv1);
ok('查訂單不含個資', !/0912345678|test@example|信義區|測試買家/.test(JSON.stringify(await st(a))));
h = await raw('/checkout', { ...buyer, model: 'V13', pay: 'card' }); const f1 = tno(h);
r = await post('/ecpay/result', base(f1, 42800, { RtnCode: '10100058', RtnMsg: '授權失敗' }));
ok('刷卡失敗 → 失敗、帶回完成頁', (await st(f1)).status === 'failed' && r.t.includes('#/done/' + f1));

console.log('— 訂金與尾款＋發票');
h = await raw('/checkout', { ...buyer, model: 'V14', pay: 'card', invT: 'ubn', invV: '22099131', invN: '測試公司' }); const d = tno(h);
ok('V14 只收 30% 訂金 52,200', amtOf(h) === '52200' && h.includes('訂金'));
s = await st(d); ok('總價 173,900、尾款 121,700 未付', s.kind === 'deposit' && s.total === 173900 && s.balance.amount === 121700 && s.balance.status === 'unpaid');
ok('訂金沒付前不能付尾款', (await raw('/checkout-balance', { no: d, pay: 'card' })).includes('訂金還沒付'));
await post('/ecpay/result', base(d, 52200)); s = await waitInv(d, 1);
ok('訂金付清 → 訂金發票（統編）', s.status === 'paid' && s.invoices.length === 1 && s.invoices[0].what === '訂金', JSON.stringify(s.invoices));
h = await raw('/checkout-balance', { no: d, pay: 'atm' }); const b1 = tno(h);
ok('尾款 ATM 121,700', amtOf(h) === '121700' && choose(h) === 'ATM' && b1 !== d);
await post('/ecpay/atm-info', atmInfo(b1, 121700)); s = await st(d);
ok('尾款取得轉帳帳號', s.balance.status === 'awaiting_atm' && s.balance.atm.account === '5219111913051234');
ok('已有帳號不能再開一筆', (await raw('/checkout-balance', { no: d, pay: 'card' })).includes('已經有轉帳帳號'));
ok('用尾款編號查會得到原訂單', (await st(b1)).no === d);
await post('/ecpay/notify', base(b1, 121700, { PaymentType: 'ATM_LAND' })); s = await waitInv(d, 2);
ok('尾款到帳 → 全部付清＋尾款發票', s.balance.status === 'paid' && s.invoices.length === 2 && s.invoices[1].what === '尾款', JSON.stringify(s.invoices));
ok('付清後不能再付尾款', (await raw('/checkout-balance', { no: d, pay: 'card' })).includes('已付清'));

console.log('— V24（訂金可 ATM，尾款只能刷卡）');
h = await raw('/checkout', { ...buyer, model: 'V24', pay: 'atm' }); const v = tno(h);
ok('V24 訂金 92,700 可以 ATM', amtOf(h) === '92700' && choose(h) === 'ATM');
await post('/ecpay/atm-info', atmInfo(v, 92700)); await post('/ecpay/notify', base(v, 92700, { PaymentType: 'ATM_LAND' }));
ok('V24 訂金到帳', (await st(v)).status === 'paid');
ok('V24 尾款 216,200 不能 ATM', (await raw('/checkout-balance', { no: v, pay: 'atm' })).includes('超過 ATM'));
h = await raw('/checkout-balance', { no: v, pay: 'card' }); const b2 = tno(h);
r = await post('/ecpay/result', base(b2, 216200, { RtnCode: '10100058', RtnMsg: '授權失敗' })); s = await st(v);
ok('尾款失敗 → 未付＋原因，帶回原訂單', s.balance.status === 'unpaid' && s.balance.failMsg === '授權失敗' && r.t.includes('#/done/' + v));
const b3 = tno(await raw('/checkout-balance', { no: v, pay: 'card' })); const b4 = tno(await raw('/checkout-balance', { no: v, pay: 'card' }));
await post('/ecpay/notify', base(b3, 216200)); ok('舊付款頁付成功也算付清', (await st(v)).balance.status === 'paid');
await post('/ecpay/notify', base(b4, 216200));

console.log('— 其他發票方式、後台');
h = await raw('/checkout', { ...buyer, model: 'V1S', pay: 'card', invT: 'love', invV: '168001' }); const e = tno(h);
await post('/ecpay/result', base(e, 69900)); ok('捐贈發票開立', (await waitInv(e, 1)).invoices.length === 1);
h = await raw('/checkout', { ...buyer, model: 'V1', pay: 'card', invT: 'bar', invV: '/ABC1234' }); const c = tno(h);
await post('/ecpay/result', base(c, 36900)); ok('手機條碼發票開立', (await waitInv(c, 1)).invoices.length === 1);
r = { t: await raw('/admin/invoice', { key: ADMIN, no: a, act: 'void' }) };
ok('後台作廢發票', r.t.includes('已作廢') && (await st(a)).invoices.length === 0);
await raw('/admin/invoice', { key: ADMIN, no: a, act: 'issue' }); s = await st(a);
ok('作廢後可重開新號碼', s.invoices.length === 1 && s.invoices[0].no !== inv1, JSON.stringify(s.invoices));
ok('沒密碼不能動發票', (await raw('/admin/invoice', { key: 'x', no: a, act: 'void' })).includes('需要密碼'));
ok('後台沒密碼打不開', (await (await fetch(API + '/admin')).text()).includes('需要密碼'));
const adm = await (await fetch(API + '/admin?key=' + ADMIN)).text();
ok('後台看得到發票號碼和統編', adm.includes(s.invoices[0].no) && adm.includes('統編 22099131'));
ok('重複付尾款會標「請退款」', adm.includes('尾款重複付款'));
console.log(`\n${pass} 項通過，${fail} 項沒過`); process.exit(fail ? 1 : 0);
