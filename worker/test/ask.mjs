// V14、V24 先用 Email 詢問：確認後台真的不收這兩支的訂單。
// 先跑本機後台（npx wrangler dev --config worker/wrangler.toml --local --port 8788，不要加 OPEN_ASK），再 node worker/test/ask.mjs
import { termsVersion } from '../worker.js';
const API = process.env.API || 'http://localhost:8788';
const buyer = { name: '測試買家', phone: '0912345678', addr: '台北市信義區測試路 1 號', email: `ask${Date.now()}@example.com`, back: 'http://localhost:8790/', agree: termsVersion() };
const form = async f => { const r = await fetch(API + '/checkout', { method: 'POST', body: new URLSearchParams({ ...buyer, ...f }) }); return { s: r.status, t: await r.text() }; };
const card = async f => { const r = await fetch(API + '/ecpg/token', { method: 'POST', headers: { 'content-type': 'text/plain;charset=UTF-8' }, body: JSON.stringify({ ...buyer, kind: 'order', ...f }) }); return { s: r.status, j: await r.json() }; };
let pass = 0, fail = 0; const ok = (n, c, i) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (i ? ' — ' + i : '')); };

for (const model of ['V14', 'V24']) {
  console.log('— ' + model);
  const c = await card({ model });
  ok('付款面板不給開', c.s === 409 && !c.j.ok && !c.j.ecpg && c.j.message.includes('Email 詢問'), c.j.message);
  ok('舊版 App 送來也一樣擋，講的是 Email 詢問', (await card({ model, agree: '2026-12-24' })).j.message.includes('Email 詢問'));
  ok('說「再買一支」也繞不過去', (await card({ model, again: '1' })).s === 409);
  for (const pay of ['card', 'atm']) {
    const h = await form({ model, pay });
    ok(`綠界付款頁不給開（${pay}）`, h.t.includes('Email 詢問') && !h.t.includes('MerchantTradeNo') && h.t.includes('#/p/' + model));
  }
}
console.log('— 現貨三支照常');
for (const [model, amt] of [['V13', 42800], ['V1', 36900], ['V1S', 69900]]) {
  const h = await form({ model, pay: 'card' });
  ok(`${model} 付全額 ${amt}`, h.t.includes(`name="TotalAmount" value="${amt}"`) && h.t.includes('MerchantTradeNo'));
}
const stock = await (await fetch(API + '/stock')).json();
ok('現貨清單沒有 V14、V24', stock.ok && !stock.soldOut.some(x => x === 'V14' || x === 'V24'));
console.log(`\n${pass} 項通過，${fail} 項沒過`); process.exit(fail ? 1 : 0);
