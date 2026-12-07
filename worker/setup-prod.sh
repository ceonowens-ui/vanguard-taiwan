#!/bin/zsh
# Vanguard 正式後台：設定金鑰（只在你自己的終端機跑，金鑰不會出現在對話或檔案裡）
# 綠界金流和電子發票都用 CHANCE 同一個帳號（夏米爾企業社，商店代號 3505977）。
# 金鑰在綠界廠商後台：系統開發管理 → 系統介接設定（金流、電子發票各一組）。
set -e
cd "$(dirname "$0")"
put() { echo; echo "▶ $1（$2）"; npx --yes wrangler@4 secret put "$1" --config wrangler.toml --env production; }
put ECPAY_MERCHANT_ID "金流商店代號，CHANCE 是 3505977"
put ECPAY_HASH_KEY "金流 HashKey"
put ECPAY_HASH_IV "金流 HashIV"
# 信用卡付款面板（綠界站內付 2.0）：先跟綠界申請開通。金鑰和上面金流那組一樣就不用另外設；
# 綠界給你另一組的話，把下面三行前面的 # 拿掉再跑。
# put ECPG_MERCHANT_ID "站內付 2.0 商店代號"
# put ECPG_HASH_KEY "站內付 2.0 HashKey"
# put ECPG_HASH_IV "站內付 2.0 HashIV"
put INV_MERCHANT_ID "電子發票商店代號，通常和金流一樣"
put INV_HASH_KEY "電子發票 HashKey（和金流那組不一樣）"
put INV_HASH_IV "電子發票 HashIV（和金流那組不一樣）"
put ADMIN_KEY "賣家後台密碼，自己取一個長一點的"
# 確認信：App 告訴客人「確認信會寄到你的 Email」，你也靠它收到新訂單通知，所以上線前一定要設。
# Resend（resend.com）要先驗證寄件網域，寄件人才可以寫成那個網域的信箱。
put RESEND_API_KEY "Resend 的 API Key（re_ 開頭）"
put RESEND_FROM "寄件人，例如 Vanguard Taiwan <order@你的網域>，網域要先在 Resend 驗證"
put SELLER_EMAIL "有新訂單時通知你的信箱"
echo
echo "完成。部署：npx wrangler deploy --config worker/wrangler.toml --env production"
