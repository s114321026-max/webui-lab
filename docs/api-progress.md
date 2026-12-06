# API 進度與簽到功能紀錄（api-progress.md）

> 專題：**活動報名與 GPS 驗證簽到系統**（LINE Bot + LIFF + FastAPI）
> 更新日期：2026-11-11（W10）
> 依照目前的程式碼和開發過程中的決定整理。✅ 完成　🟡 部分完成　⬜ 還沒做

---

## 1. 整體進度

| 功能 | 狀態 | 說明 |
|---|---|---|
| 主辦人新增 / 編輯活動 | ✅ | Leaflet 地圖選點，後端自動產生邀請碼 |
| 參加者用邀請碼加入 / 退出活動 | ✅ | 已開始或已簽到就不能退出 |
| 主辦人查看報名名單 | ✅ | |
| 身分驗證（LIFF 登入） | 🟡 | 後端驗證 ID Token 已完成；LIFF 頁面目前只有登入測試頁 |
| LINE Bot Webhook | 🟡 | 簽章驗證完成；目前只會歡迎訊息和鸚鵡回覆 |
| **現場簽到（GPS + QR Code）** | ⬜ | 資料表已建好，API 和計算邏輯還沒寫 |
| 主辦人查看簽到名單 | ⬜ | |
| 申請成為主辦人 | ⬜ | 資料表有預留 `pending` 角色 |
| LINE 推播通知、圖文選單 | ⬜ | |

---

## 2. 時間線

| 日期 | 週次 | 進度 |
|---|---|---|
| 10/14 | W06 | 建立後端骨架：`app/`、`routers/`、`services/`（`checkin.py`、`geo.py`、`qr_token.py` 先建空檔） |
| 10/21 | W07 | `app/models.py`：`User`、`Event`、`Registration`、`Checkin` 四張表 |
| 10/25 | W07 | 加入活動（`join.js`）、新增活動（`event-new.js`）、`registrations.py`、`users.py` |
| 10/30 | W08 | `auth.py`：`get_current_user()`、`require_organizer()`（先用測試帳號）；活動 API、編輯活動、退出活動 |
| 11/10 | W10 | 接上 LINE：`.env` 設定、Webhook 簽章驗證、LIFF ID Token 驗證、LIFF 登入測試頁 |

> 10/30 之後的程式碼還沒 commit。

---

## 3. API 一覽

所有 API 都在 `/api` 底下（Webhook 除外）。

| Method | 路徑 | 誰可以用 | 功能 | 狀態 |
|---|---|---|---|---|
| GET | `/api/me` | 登入者 | 目前使用者資料 | ✅ |
| GET | `/api/liff-config` | 任何人 | 回傳 LIFF ID（不是密鑰） | ✅ |
| GET | `/api/events` | 主辦人 | 自己建立的活動列表 | ✅ |
| GET | `/api/events/{id}` | 主辦人（限自己的活動） | 活動詳細 | ✅ |
| GET | `/api/events/{id}/registrations` | 主辦人（限自己的活動） | 報名名單 | ✅ |
| POST | `/api/events` | 主辦人 | 新增活動 → 201 | ✅ |
| PUT | `/api/events/{id}` | 主辦人（限自己的活動） | 編輯活動 | ✅ |
| POST | `/api/registrations/join` | 登入者 | 用邀請碼加入 → 201 | ✅ |
| GET | `/api/registrations/me` | 登入者 | 我加入的活動 | ✅ |
| DELETE | `/api/registrations/{event_id}` | 登入者 | 退出活動 → 204 | ✅ |
| POST | `/webhook` | LINE 伺服器 | 接收 Bot 事件 | 🟡 |
| POST | `/api/checkin` | 登入者 | 現場簽到 | ⬜ |
| GET | `/api/events/{id}/checkins` | 主辦人 | 簽到名單 | ⬜ |
| GET | `/api/events/{id}/qr-token` | 主辦人 | 產生現場顯示的動態 QR Code | ⬜ |

### 錯誤代碼

| 代碼 | 什麼時候 | 例子 |
|---|---|---|
| 400 | 資料不合規則 | 活動已結束、活動已開始無法退出、已簽到無法退出 |
| 401 | 沒登入 / 登入失效 | `請先用 LINE 登入`、`LINE 登入已失效，請重新開啟` |
| 403 | 有登入但沒權限 | `只有主辦人可以執行這個操作`、`只能編輯自己建立的活動` |
| 404 | 找不到 | `邀請碼不正確`、`找不到這個活動` |
| 409 | 重複 | `你已經加入這個活動` |
| 422 | 欄位格式錯 | 結束時間早於開始時間、經緯度超出範圍（Pydantic 自動檢查） |

---

## 4. 身分驗證流程

```text
參加者在 LINE 開啟 LIFF 頁面
   │
   ├─ liff-init.js：跟後端拿 LIFF ID → liff.init() → 沒登入就 liff.login()
   │
   ├─ api.js 的 apiFetch()：自動加上 Authorization: Bearer <ID Token>
   │
   └─ 後端 auth.py 的 get_current_user()
        1. 有 Bearer Token → line_api.verify_id_token() 請 LINE 驗證
             → 成功：用 sub（LINE User ID）找使用者，第一次登入自動建立（角色 user）
             → 失敗：401
        2. 沒有 Token、DEV_MODE=1 → 用 X-Dev-User 測試帳號（網址加 ?as=dev-user）
        3. 都沒有 → 401
```

**測試帳號**（只有 `DEV_MODE=1` 時能用）

| 帳號 | 名稱 | 角色 |
|---|---|---|
| `dev-owner`（預設） | 測試主辦人 | organizer |
| `dev-user` | 測試參加者 | user |
| `dev-user2` | 測試參加者2 | user |

**學到的觀念**
- **Authentication（你是誰）** = `get_current_user()`；**Authorization（你能做什麼）** = `require_organizer()` 和「只能改自己的活動」。
- 不能直接相信前端傳來的 User ID，要把 ID Token 送去 LINE 驗證；`client_id` 要填 LINE Login Channel ID，確認 token 是發給這個 App 的。
- 身分檢查集中在 `auth.py`，從測試帳號換成 LIFF 時，其他 API 都不用改。

---

## 5. 簽到功能

### 5.1 已完成：資料表 `Checkin`

| 欄位 | 用途 |
|---|---|
| `event_id`、`user_id` | 誰簽到哪個活動（兩個一起設 `UniqueConstraint`，同一人只能簽一次） |
| `latitude`、`longitude` | 簽到當下的 GPS 位置 |
| `distance_m` | 離活動地點多遠（查紀錄、除錯用） |
| `checked_in_at` | 簽到時間 |

活動表 `Event` 也已經有地理圍欄需要的欄位：`latitude`、`longitude`、`radius_m`（預設 100 公尺，最大 1000）。

退出活動的 API 已經會檢查 `Checkin`：簽到過就不能退出。

### 5.2 還沒做：簽到 API

目前是空檔案：`app/routers/checkin.py`、`app/services/geo.py`、`app/services/qr_token.py`、`tests/test_geo.py`

依專題需求規格，`POST /api/checkin` 要依序檢查：

| 順序 | 檢查 | 失敗回傳 |
|---|---|---|
| 1 | 有沒有登入 | 401 |
| 2 | 有沒有報名這個活動 | 403 |
| 3 | 現在是不是在簽到時間內 | 400 |
| 4 | QR Code 的 Token 是不是有效、沒過期 | 400 |
| 5 | GPS 距離 ≤ `radius_m`（Haversine 公式） | 400，並告訴使用者距離多遠 |
| 6 | 有沒有簽到過 | 409 |
| ✅ | 寫入 `Checkin` | 201 |

**還需要決定的事**

- [ ] 簽到時間：用活動的開始到結束時間，還是另外加「簽到開放時段」欄位（例如開始前 30 分鐘）？
- [ ] 動態 QR Code：多久換一次（例如 30 秒）、用什麼方式產生（例如用伺服器密鑰對「活動 ID + 時間區段」做 HMAC）
- [ ] GPS 誤差：手機定位在室內可能差幾十公尺，半徑要設多大
- [ ] 失敗的簽到要不要記錄下來，給主辦人看「異常簽到」

### 5.3 簽到要做的檔案（建議順序）

1. `app/services/geo.py`：Haversine 計算兩點距離（公尺）
2. `tests/test_geo.py`：用已知距離的兩個點測試 `geo.py` 算得對不對
3. `app/services/qr_token.py`：產生和驗證動態 Token
4. `app/routers/checkin.py`：`POST /api/checkin`，並在 `main.py` 註冊
5. `public/liff/` 簽到頁：`navigator.geolocation` 取得位置 + `html5-qrcode` 掃碼
6. 主辦人頁面：顯示動態 QR Code、簽到名單

---

## 6. LINE Bot / 部署設定

- 同一個 Provider 下建了兩個 channel：**Messaging API**（Bot）和 **LINE Login**（含 LIFF App），金鑰放在 `.env`
- LIFF 入口要是**參加者頁面**，不讓使用者一點進來就到後台
- Webhook（`/webhook`）：用 Channel Secret 做 HMAC-SHA256 驗證 `X-Line-Signature`；驗證要用**原始 bytes**，轉成 JSON 再轉回來會對不上
- 公開網址 `https://demo.wke.csie.ncnu.edu.tw/s114321026/` 要連校網才打得開 → 校外開發用 **Cloudflare Tunnel**
- 部署前綴放 `.env` 的 `ROOT_PATH`：本機和 Tunnel 留空，走學校 IIS 改成 `/s114321026`；`config.py` 會檢查格式

**`.env` 欄位**（範本在 `.env.example`）

| 欄位 | 從哪裡拿 |
|---|---|
| `ROOT_PATH` | 部署前綴 |
| `LINE_CHANNEL_SECRET` | Messaging API channel → Basic settings |
| `LINE_CHANNEL_ACCESS_TOKEN` | Messaging API channel → Messaging API |
| `LINE_LOGIN_CHANNEL_ID` | LINE Login channel → Basic settings |
| `LIFF_ID` | LINE Login channel → LIFF |
| `DEV_MODE` | 1 = 可用測試帳號；正式上線改 0 |

---

## 7. Security Check

| 項目 | 現況 |
|---|---|
| 密鑰不進 Git | ✅ `.env` 在 `.gitignore`，前端只拿得到 LIFF ID（不是密鑰） |
| 後端驗證 LINE 身分 | ✅ ID Token 送 LINE 驗證，不相信前端傳的 User ID |
| 權限檢查在後端 | ✅ 主辦人才能建立活動，且只能看 / 改自己的活動 |
| 不洩漏別人的活動 | ✅ 查別人的活動回 404，不讓人知道活動存在 |
| 邀請碼難猜 | ✅ 用 `secrets` 產生，排除 0/O、1/I/L |
| Webhook 來源驗證 | ✅ 驗證簽章，用 `hmac.compare_digest` 比對 |
| ⚠️ `DEV_MODE` 預設是 1 | 忘了改的話，任何人加上 `X-Dev-User: dev-owner` 就變成主辦人。**正式上線前一定要改 0** |
| ⚠️ Channel Secret 沒設定時 | `verify_signature` 會用空字串當密鑰，別人也算得出簽章。建議 secret 是空的就直接拒絕 |
| ⬜ GPS 可能被偽造 | 所以要搭配動態 QR Code，兩個都通過才算簽到 |
| ⬜ GPS 是個人資料 | 只在按下簽到時取得，只存簽到需要的欄位 |

---

## 8. 下一步

- [ ] commit 10/30 和 11/10 的變更（LIFF、Webhook 這批很適合分成獨立的 commit）
- [ ] 決定 5.2 的「還需要決定的事」
- [ ] 依 5.3 的順序做簽到功能，先從 `geo.py` + 測試開始
- [ ] `verify_signature` 在 secret 是空的時候直接回傳 `False`
- [ ] LIFF 測試頁換成正式的參加者頁面（我的活動、加入活動、簽到）
