# VANGUARD 台灣 — 手機購買 App

- `index.html` `style.css` `app.js`：手機網頁 App（封面、列表、產品頁、試聽、聯絡、下單）
- `worker/`：綠界金流後台（Cloudflare Worker），負責算檢查碼、收付款通知、記訂單

## 在這台電腦測試

1. App：`python3 -m http.server 8790 --bind 0.0.0.0`（在這個資料夾）
2. 後台：`npx wrangler dev --config worker/wrangler.toml --ip 0.0.0.0 --port 8788 --local`
3. 手機連同一個 Wi-Fi，開 `http://這台電腦的IP:8790`

本機測試用綠界官方公開的**測試**特店（`worker/.dev.vars`），不會扣款。
測試卡號 4311-9522-2222-2222，安全碼 222，有效期限填未來日期，3D 驗證碼 1234。

自動測試（先開後台，再跑）：

- `node worker/test/ask.mjs`：V14、V24 有沒有擋下來、現貨三支能不能買。後台照上面第 2 步開。
- `node worker/test/run.mjs`、`node worker/test/ecpg.mjs`：付款、發票、後台、訂金尾款。後台要多加 `--var OPEN_ASK:1`（只在本機打開 V14、V24 下單，正式後台設了也沒用）。
- 後台開在別的 port 時，前面加 `API=http://127.0.0.1:8789`。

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
- 現在只賣現貨：V13、V1、V1S（CÉON 2026-12-25）。V14、V24 只能用 Email 詢問，App 和後台 `MODELS` 都標了 `ask: true`，直接送單後台也會擋。
- 之後要恢復 V14、V24 線上付訂金：App 和後台一起拿掉 `ask`、把訂金規則寫回購買須知、兩邊的 `TERMS_VERSION` 一起改。訂金程式和測試都還在：V14 三成（NT$52,200，尾款 121,700）、V24 四成（NT$123,600，尾款 185,300；綠界刷卡單筆最多 199,999）。
- 黑貓：超過 2 萬要用「報值宅急便」，一件最多報 5 萬。所以 V1S 分兩箱寄（`boxes: 2`），賣家後台有兩格單號；每筆要報值多少，後台和通知信會寫。
- 綠界 ATM 單筆上限 NT$49,999：只有 V13、V1 可以選 ATM。
- 不記住卡片（`RememberCard: 0`）：App 沒有登入，每次都重新輸入卡號。
- 付款結果不清楚時一律先問綠界（`checkTrade`，查詢訂單 API），問到之前不叫客人再付一次。同一個人 2 天內買同一個型號會先問一聲；真的付了兩次，後台會標紅字。
- 付款前一定要勾「購買須知」「隱私權政策」；後台會檢查版本 `TERMS_VERSION`，改條款內容時 App 和後台的版本日期要一起改。
- 不分期：只送「信用卡一次付清」和「ATM 轉帳」。
- 賣家後台：`後台網址/admin`，輸入 `ADMIN_KEY`。可以看訂單、填現貨數量、通知付尾款、填單號寄出、記錄取消退款、補開／作廢發票、重寄信。退刷本身要到綠界廠商後台做。
- 電子發票：每收到一筆錢開一張（全額一張；訂金、尾款各一張），付款成功後自動開。手機條碼／統編／捐贈碼被退回會自動改寄 Email。開失敗後台會顯示紅字，按「補開」。
