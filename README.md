# VANGUARD 台灣 — 手機預購 App

- `index.html` `style.css` `app.js`：手機網頁 App（封面、列表、產品頁、試聽、聯絡、預購）
- `worker/`：綠界金流後台（Cloudflare Worker），負責算檢查碼、收付款通知、記訂單

## 在這台電腦測試

1. App：`python3 -m http.server 8790 --bind 0.0.0.0`（在這個資料夾）
2. 後台：`npx wrangler dev --config worker/wrangler.toml --ip 0.0.0.0 --port 8788 --local`
3. 手機連同一個 Wi-Fi，開 `http://這台電腦的IP:8790`

本機測試用綠界官方公開的**測試**特店（`worker/.dev.vars`），不會扣款。
測試卡號 4311-9522-2222-2222，安全碼 222，有效期限填未來日期，3D 驗證碼 1234。

## 網址

- App：https://ceonowens-ui.github.io/vanguard-taiwan/（GitHub Pages，PR 合併後才開）
- 正式後台：https://vanguard-tw-api.anthonywen0693.workers.dev
- 測試後台：https://vanguard-tw-api-test.anthonywen0693.workers.dev（App 網址加 `?api=test` 就會用它，綠界測試環境、不扣款、假發票）
- 訂單記事本（Cloudflare KV）：測試 `vanguard-tw-orders-test`、正式 `vanguard-tw-orders`，已建好、id 已填進 `worker/wrangler.toml`

## 上線前要做（等 CÉON 說可以再做）

金流和電子發票都用 CHANCE 同一個綠界帳號：夏米爾企業社（統編 38472654，商店代號 3505977）。

1. 測試後台：`npx wrangler deploy --config worker/wrangler.toml`，再在 `worker/` 跑 `npx wrangler secret put ECPAY_MERCHANT_ID` 等（填綠界公開測試帳號 3002607，值在 `worker/.dev.vars.example`）＋ `ADMIN_KEY`
2. 正式金鑰：在自己的終端機跑 `worker/setup-prod.sh`，它會一個一個問（金流三個、發票三個、後台密碼），金鑰不會寫進檔案
3. 部署正式後台：`npx wrangler deploy --config worker/wrangler.toml --env production`
4. 合併 PR，GitHub 設定 → Pages → 從 main 發佈
5. 先用 `?api=test` 在手機上跑一次測試付款，再用正式網址自己買一筆小額：付款 → 完成頁 → 綠界廠商後台看得到交易和發票 → 作廢發票、退刷

## 規則

- 金額只看後台 `worker.js` 的 `MODELS`，App 上的價格只是顯示。改價格兩邊都要改。
- 超過 NT$100,000（V14、V24）先付總價 30% 訂金（V14 NT$52,200、V24 NT$92,700），到貨通知後 7 天內付尾款（同一筆訂單，完成頁有「付尾款」按鈕）。付訂金後 24 小時內取消全額退；之後已向原廠下單（Custom Shop 售出不退），因個人因素取消或尾款逾期沒付，訂金不退；原廠或海關延遲可以取消全額退（CÉON 2026-12-05 改成 30%）。App 的 `DEPOSIT_OVER`／`DEPOSIT` 和後台要一致。
- 綠界 ATM 單筆有上限 NT$200,000：V24 的訂金可以 ATM，尾款只能刷卡。
- 付款前一定要勾「購買須知」「隱私權政策」；後台會檢查版本 `TERMS_VERSION`，改條款內容時 App 和後台的版本日期要一起改。
- 上線前要把 `app.js` 的 `SELLER`（公司名稱、統編、地址、電話、Email、客服時間、保固期間、物流公司）填好，現在畫面上是黃色「待補」。
- 不分期：只送「信用卡一次付清」和「ATM 轉帳」。
- 賣家後台：`後台網址/admin?key=ADMIN_KEY`（看訂單、發票號碼；退款時按「作廢」發票，退刷要到綠界廠商後台做）
- 電子發票：每收到一筆錢開一張（全額一張；訂金、尾款各一張），付款成功後自動開。手機條碼／統編／捐贈碼被退回會自動改寄 Email。開失敗後台會顯示紅字，按「補開」。
