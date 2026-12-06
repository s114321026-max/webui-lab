# 切換網址筆記：Tunnel ↔ 學校網址

> 2026-11-11（W10）· @YuHUNG

校外開發用 Tunnel，校內展示用學校網址；**程式碼不用改，只改設定**。

## 兩種網址比較

| | Cloudflare Tunnel | 學校網址 |
|---|---|---|
| 網址 | `https://xxxx.trycloudflare.com` | `https://demo.wke.csie.ncnu.edu.tw/s114321026` |
| `.env` 的 `ROOT_PATH` | 留空 | `/s114321026` |
| 校外手機連得到 | 可以 | 不行，要連校網 |
| LINE Webhook 連得到 | 可以 | 很可能不行（LINE 伺服器在校外） |
| 網址會變 | 每次重開 cloudflared 都會變 | 固定 |

## 切換步驟

每次換網址，照這個順序做一遍：

1. 改 `.env` 的 `ROOT_PATH`（Tunnel 留空；學校填 `/s114321026`）
2. **整個關掉再重開** uvicorn（`.env` 只在啟動時讀取）
3. 用 Tunnel 的話，另開一個終端機跑 cloudflared，複製印出來的網址
4. LINE Developers →「點名系統」（LINE Login）→ LIFF → **Endpoint URL** 改成 `<網址>/app/`
5. LINE Developers →「蝦餃」（Messaging API）→ Messaging API → **Webhook URL** 改成 `<網址>/webhook`，按 **Verify**
6. 手機從 `https://liff.line.me/<LIFF ID>` 點進去測試（**不要直接開網址**）

> **檢查重點**：`.env` 的 `LIFF_ID`、LIFF 分頁上的 LIFF ID、`liff.line.me/` 後面的 ID，三個要是同一個。

## 這次遇到的問題

| 看到的錯誤 | 原因 | 解法 |
|---|---|---|
| Webhook Verify 出現 400 | `LINE_CHANNEL_SECRET` 放成另一個 Channel 的 | 用「蝦餃」（Messaging API）的 Channel secret |
| This channel is now developing status | 「點名系統」還在開發中，手機帳號不是開發人員 | 把 Channel 改成 Published |
| 網頁無法使用 | Endpoint URL 的 `trycloudflare.com` 貼了兩次 | 重新貼一次完整網址 |
| HTTP 401：LINE 登入已失效 | `.env` 裡誤貼了一行 Python 程式碼，覆蓋了 `LINE_LOGIN_CHANNEL_ID` | 刪掉那行，`.env` 只放 `名稱=值` |
| Invalid LIFF ID | `.env` 的 `LIFF_ID` 跟實際使用的 LIFF App 不同 | 改成 LIFF 分頁上那個 ID，重開 uvicorn |

> **除錯小技巧**：ID Token 驗證失敗時，uvicorn 終端機會印出 LINE 回傳的原因（`ID Token 驗證失敗：...`）。
