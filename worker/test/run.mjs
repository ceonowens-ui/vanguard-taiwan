// 金流＋發票測試：先跑本機後台（npx wrangler dev --config worker/wrangler.toml --local --port 8788 --var OPEN_ASK:1），再 node worker/test/run.mjs
// OPEN_ASK：V14、V24 現在只給 Email 詢問，測訂金和尾款時才在本機打開。「真的有擋」另外用 ask.mjs 測。
// 用的是綠界公開測試帳號，不會扣款；發票開在綠界測試環境，是假發票。
import { checkMac, termsVersion } from '../worker.js';
const API = process.env.API || 'http://localhost:8788', K = 'pwFHCqoQZGmho4w6', IV = 'EkRm7iFT261dpevs', AGREE = termsVersion(), ADMIN = 'local-test-admin';
const sign = async p => { p.CheckMacValue = await checkMac(p, K, IV); return p; };
const post = async (path, p, s = true) => { if (s) await sign(p); const r = await fetch(API + path, { method: 'POST', body: new URLSearchParams(p), redirect: 'manual' }); return { s: r.status, t: await r.text() }; };
const st = async no => (await (await fetch(API + '/order/' + no)).json());
const raw = async (path, f) => (await fetch(API + path, { method: 'POST', body: new URLSearchParams(f) })).text();
const buyer = { name: '測試買家', phone: '0912345678', addr: '台北市信義區測試路 1 號', email: 'test@example.com', back: 'http://localhost:8790/', agree: AGREE, again: '1' }; // again：測試裡重複買同一支，不要被「你已經付過了」擋下
let COOKIE = '';
const adm = async (path, f) => { const r = await fetch(API + path, { method: f ? 'POST' : 'GET', headers: COOKIE ? { Cookie: COOKIE } : {}, body: f && new URLSearchParams(f), redirect: 'manual' }); return { s: r.status, t: await r.text(), c: r.headers.get('set-cookie') }; };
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
ok('尾款 121,700 不能 ATM', (await raw('/checkout-balance', { no: d, pay: 'atm' })).includes('超過 ATM'));
h = await raw('/checkout-balance', { no: d, pay: 'card' }); const b1 = tno(h);
ok('尾款刷卡 121,700', amtOf(h) === '121700' && b1 !== d);
ok('用尾款編號查會得到原訂單', (await st(b1)).no === d);
await post('/ecpay/notify', base(b1, 121700)); s = await waitInv(d, 2);
ok('尾款到帳 → 全部付清＋尾款發票', s.balance.status === 'paid' && s.invoices.length === 2 && s.invoices[1].what === '尾款', JSON.stringify(s.invoices));
ok('付清後不能再付尾款', (await raw('/checkout-balance', { no: d, pay: 'card' })).includes('已付清'));

console.log('— ATM（單筆上限 49,999）');
h = await raw('/checkout', { ...buyer, model: 'V13', pay: 'atm' }); const at = tno(h);
ok('V13 可以 ATM', amtOf(h) === '42800' && choose(h) === 'ATM');
await post('/ecpay/atm-info', atmInfo(at, 42800)); s = await st(at);
ok('取得轉帳帳號', s.status === 'awaiting_atm' && s.atm.account === '5219111913051234');
await post('/ecpay/notify', base(at, 42800, { PaymentType: 'ATM_LAND' })); ok('轉帳到帳', (await st(at)).status === 'paid');
for (const x of ['V1S', 'V14', 'V24']) ok(x + ' 不能 ATM', (await raw('/checkout', { ...buyer, model: x, pay: 'atm' })).includes('超過 ATM'));

console.log('— V24（訂金四成，尾款刷卡刷得過）');
h = await raw('/checkout', { ...buyer, model: 'V24', pay: 'card' }); const v = tno(h);
ok('V24 訂金 40% = 123,600', amtOf(h) === '123600');
await post('/ecpay/notify', base(v, 123600));
ok('V24 訂金到帳', (await st(v)).status === 'paid');
ok('V24 尾款 185,300 不能 ATM', (await raw('/checkout-balance', { no: v, pay: 'atm' })).includes('超過 ATM'));
h = await raw('/checkout-balance', { no: v, pay: 'card' }); const b2 = tno(h);
r = await post('/ecpay/result', base(b2, 185300, { RtnCode: '10100058', RtnMsg: '授權失敗' })); s = await st(v);
ok('尾款失敗 → 未付＋原因，帶回原訂單', s.balance.status === 'unpaid' && s.balance.failMsg === '授權失敗' && r.t.includes('#/done/' + v));
const b3 = tno(await raw('/checkout-balance', { no: v, pay: 'card' })); const b4 = tno(await raw('/checkout-balance', { no: v, pay: 'card' }));
await post('/ecpay/notify', base(b3, 185300)); ok('舊付款頁付成功也算付清', (await st(v)).balance.status === 'paid');
await post('/ecpay/notify', base(b4, 185300));

console.log('— 其他發票方式、後台');
h = await raw('/checkout', { ...buyer, model: 'V1S', pay: 'card', invT: 'love', invV: '168001' }); const e = tno(h);
await post('/ecpay/result', base(e, 69900)); ok('捐贈發票開立', (await waitInv(e, 1)).invoices.length === 1);
h = await raw('/checkout', { ...buyer, model: 'V1', pay: 'card', invT: 'bar', invV: '/ABC1234' }); const c = tno(h);
await post('/ecpay/result', base(c, 36900)); ok('手機條碼發票開立', (await waitInv(c, 1)).invoices.length === 1);

console.log('— 重複付款');
const one = { ...buyer, again: '', email: `dup${Date.now()}@example.com` };
const p1 = tno(await raw('/checkout', { ...one, model: 'V1', pay: 'card' }));
await post('/ecpay/notify', base(p1, 36900));
h = await raw('/checkout', { ...one, model: 'V1', pay: 'card' });
ok('同一個人再買同一支 → 先問', h.includes('已經付過款') && h.includes(p1) && !h.includes('MerchantTradeNo'));
ok('買別支不擋', !!amtOf(await raw('/checkout', { ...one, model: 'V13', pay: 'card' })));
const two = { ...one, email: `dup2${Date.now()}@example.com` };
const q1 = tno(await raw('/checkout', { ...two, model: 'V1', pay: 'card' })), q2 = tno(await raw('/checkout', { ...two, model: 'V1', pay: 'card' }));
await post('/ecpay/notify', base(q1, 36900)); await post('/ecpay/notify', base(q2, 36900));

console.log('— 賣家後台');
ok('沒密碼打不開', (await adm('/admin')).s === 401);
ok('密碼放網址沒用', (await adm('/admin?key=' + ADMIN)).s === 401);
ok('沒登入不能動', (await adm('/admin/do', { act: 'void', no: a })).s === 401);
ok('錯的密碼', (await adm('/admin/login', { key: 'x' })).s === 401);
r = await adm('/admin/login', { key: ADMIN }); COOKIE = (r.c || '').split(';')[0];
ok('對的密碼進得去', r.s === 303 && /HttpOnly/.test(r.c) && (await adm('/admin')).s === 200);
r = await adm('/admin/do', { act: 'void', no: a });
ok('作廢發票', r.t.includes('已作廢') && (await st(a)).invoices.length === 0);
await adm('/admin/do', { act: 'issue', no: a }); s = await st(a);
ok('作廢後可重開新號碼', s.invoices.length === 1 && s.invoices[0].no !== inv1, JSON.stringify(s.invoices));
let page = (await adm('/admin')).t;
ok('看得到發票號碼和統編', page.includes(s.invoices[0].no) && page.includes('統編 22099131'));
ok('重複付尾款會標「請退款」', page.includes('尾款重複付款'));
ok('重複買會標紅字', page.includes('可能重複付款') && page.includes(q1));
ok('沒付款的預設不顯示', !page.includes(f1) && (await adm('/admin?all=1')).t.includes(f1));
ok('尾款沒付不能寄出', (await adm('/admin/do', { act: 'ship', no: tno(await raw('/checkout', { ...buyer, model: 'V14', pay: 'card' })), track: '123456789' })).t.includes('還沒付款'));
await adm('/admin/do', { act: 'ship', no: a, track: '905512345678' }); s = await st(a);
ok('填單號寄出 → 客人看得到', s.ship && s.ship.no === '905512345678' && s.ship.by === '黑貓宅急便');
const v2 = tno(await raw('/checkout', { ...buyer, model: 'V14', pay: 'card' })); await post('/ecpay/notify', base(v2, 52200));
await adm('/admin/do', { act: 'due', no: v2 }); s = await st(v2);
ok('通知付尾款 → 有期限', s.balance.due && /^\d{4}\/\d\d\/\d\d$/.test(s.balance.due.by));
await adm('/admin/do', { act: 'cancel', no: v2 }); s = await st(v2);
ok('取消退款 → 不能再付尾款', s.cancel === 'refund' && (await raw('/checkout-balance', { no: v2, pay: 'card' })).includes('已經取消'));

console.log('— V1S 分兩箱寄');
const w = tno(await raw('/checkout', { ...buyer, model: 'V1S', pay: 'card' })); await post('/ecpay/notify', base(w, 69900));
page = (await adm('/admin')).t;
ok('後台寫兩箱、每箱報值 34,950', page.includes('分 2 箱寄') && page.includes('每箱報值 NT$34,950') && page.includes('name="track2"'));
ok('V13 寫一箱報值 42,800', page.includes('用黑貓「報值宅急便」，報值 NT$42,800'));
ok('兩箱單號一樣會擋', (await adm('/admin/do', { act: 'ship', no: w, track: '905512345671', track2: '905512345671' })).t.includes('兩箱的單號一樣'));
ok('第二箱單號亂填會擋', (await adm('/admin/do', { act: 'ship', no: w, track: '905512345671', track2: '12' })).t.includes('單號請填') && !(await st(w)).ship);
await adm('/admin/do', { act: 'ship', no: w, track: '905512345671', track2: '905512345672' });
ok('兩個單號客人都看得到', (await st(w)).ship.no === '905512345671、905512345672');
await adm('/admin/do', { act: 'ship', no: w, track: '905512345673', track2: '' });
ok('只寄一箱、只填一個單號也可以', (await st(w)).ship.no === '905512345673');

console.log('— 現貨數量');
await adm('/admin/do', { act: 'stock', model: 'V1', n: '1' });
const left = async () => (await (await fetch(API + '/stock')).json()).soldOut;
ok('有 1 支可以買', !(await left()).includes('V1'));
const k1 = tno(await raw('/checkout', { ...buyer, model: 'V1', pay: 'card' })), k2 = tno(await raw('/checkout', { ...buyer, model: 'V1', pay: 'card' }));
await post('/ecpay/notify', base(k1, 36900)); await post('/ecpay/notify', base(k1, 36900));
ok('賣掉 1 支 → 賣完', (await left()).includes('V1'));
ok('賣完不能再下單', (await raw('/checkout', { ...buyer, model: 'V1', pay: 'card' })).includes('賣完了'));
await post('/ecpay/notify', base(k2, 36900));
ok('兩人同時買最後一支 → 標紅字', (await adm('/admin')).t.includes('現貨不夠'));
await adm('/admin/do', { act: 'cancel', no: k2 }); await adm('/admin/do', { act: 'cancel', no: k1 });
ok('取消後加回來', !(await left()).includes('V1'));
await adm('/admin/do', { act: 'stock', model: 'V1', n: '' });
console.log(`\n${pass} 項通過，${fail} 項沒過`); process.exit(fail ? 1 : 0);
