# Web 學習紀錄（web.md）

> 專題：**活動報名與 GPS 驗證簽到系統**（LINE Bot + LIFF + FastAPI）
> 學號：114321026
> 這份紀錄依 **Git commit 日期** 整理每週做了什麼、學到的 Web 觀念、除錯和資安檢查。
> 跟 AI 的互動另外記在 `ai.md`。

## 週次對照

以 W10 = 11/9 那週往前推（每週從星期一算）。commit 訊息裡的 `W01`、`W04` 是**課程單元**，實際做的時間通常晚一週。

| 週次 | 日期 | commit | 主要內容 |
|---|---|---|---|
| W01 | 9/7–9/13 | 0 | 環境安裝 |
| W02 | 9/14–9/20 | 6 | 建立 repo、第一個 commit、GitHub Pages |
| W03 | 9/21–9/27 | 1 | FastAPI `server.py` 部署 |
| W04 | 9/28–10/4 | 0 | — |
| W05 | 10/5–10/11 | 1 | WKE 教務系統版面、mobile first |
| W06 | 10/12–10/18 | 3 | 深色模式、Dashboard 卡片、專題後端骨架 |
| W07 | 10/19–10/25 | 3 | 資料夾重整、資料庫 models、Sidebar 選單 |
| W08 | 10/26–11/1 | 1 | 身分檢查、加入 / 退出活動、新增 / 編輯活動頁 |
| W09 | 11/2–11/8 | 0 | （待補） |
| W10 | 11/9–11/15 | 0 | 接上 LINE 登入、Webhook；現場簽到（動態 QR Code + GPS） |
| W11 | 11/16–11/22 | 1 | commit LINE 登入；讀懂專案架構、準備報告 |
| W12 | 11/23–11/29 | 0 | （待補） |
| W13 | 11/30–12/6 | 0 | 主辦人管理、Rich Menu、行前提醒、公告、模擬模式金鑰 |

---

# W01 Learning Log（9/7–9/13）

## 1. 本週 Project Goal
把開發環境裝好：VSCode、Git、Node.js。

## 2. 本週完成
- [x] 確認 `node --version`、`npm --version`、`git --version`
- [x] 設定 Git 身分（`git config --global user.name / user.email`）
- [ ] 本週沒有 commit

## 4. Web Concept of the Week
- **權限邊界**：msi 安裝程式寫入 `C:\Program Files`（系統目錄，要 admin）；zip 解壓到自己的 `AppData\Local`，Users 權限就能裝。
- **Git vs GitHub**：Git 是本機的版本紀錄，GitHub 是雲端備份。

---

# W02 Learning Log（9/14–9/20）

## 1. 本週 Project Goal
建立 `webui-lab` repo，做出第一個網頁並推上 GitHub。

## 2. 本週完成
- [x] 9/16 `0: initialize project`：`.gitignore`、`README.md`、`index.html`（`.gitignore` 第一個建立）
- [x] 9/20 `W01: finalize index.html and setup github pages`：開 GitHub Pages
- [x] 9/20 在 GitHub 網頁上建立又刪除 `_config.yml`
- [x] 9/20 `Merge branch 'main' of https://github.com/s114321026-max/webui-lab`
- [x] 9/20 `W01: update index.html content for deployment`

## 4. Web Concept of the Week
- **`.gitignore` 要最先寫**：`node_modules/`、`.env` 一旦 commit 進去就永遠留在歷史裡。
- **語意化 HTML**：`<header>`、`<nav>`、`<main>`、`<aside>`、`<section>`、`<article>`、`<footer>`。只為了排版才用 `<div>`。（詳細比較在 `W04.md` 的 W02 Learning Log）

## 5. Debugging Record
- **Problem**：push 時出現需要 merge 的狀況，多了一個 merge commit。
- **Root cause**：在 GitHub 網頁上直接建立 / 刪除了 `_config.yml`，遠端多了本機沒有的 commit。
- **Fix**：先 `git pull` 把遠端的變更合併進來，再 push。
- **學到**：盡量只在本機改檔案；如果在 GitHub 上改過，要先 pull。

## 6. Security Check
- `.gitignore` 從第一個 commit 就排除了 `.env`，避免把密鑰推上公開 repo。

---

# W03 Learning Log（9/21–9/27）

## 1. 本週 Project Goal
用 FastAPI + uvicorn 把網站跑起來，透過學校的 IIS 反向代理公開上線。

## 2. 本週完成
- [x] 9/23 `test`：新增 `server.py`（FastAPI `StaticFiles`）、`css/style.css`、`css/js/app.js`
- [x] 啟動：`uvicorn server:app --reload --host 0.0.0.0 --port 7777`
- [x] 公開網址：`https://demo.wke.csie.ncnu.edu.tw/s114321026/`（要連校網）

## 4. Web Concept of the Week
- **ASGI / uvicorn**：ASGI 是 Python 網站程式和伺服器溝通的規格，uvicorn 是實作它的伺服器。
- **`--host 0.0.0.0`**：綁定所有網路介面，別台電腦才連得到；預設的 `127.0.0.1` 只有自己連得到。
- **反向代理**：使用者連 IIS 的 `https://demo…/s114321026/`，IIS 再轉給我電腦上的 uvicorn。
- **SSL Offloading**：HTTPS 由 IIS 處理，IIS 到 uvicorn 之間用 HTTP，我不用自己弄憑證。
- **子路徑要用相對路徑**：`href="/css/style.css"` 會跑到 IIS 根目錄，要寫 `href="css/style.css"`。

## 5. Debugging Record
- **Problem**：`app.js` 被放在 `css/js/` 裡，位置不合理。
- **Fix**：W05 重構時搬到 `site/js/app.js`（10/6 commit）。

## 6. Security Check
- `0.0.0.0` 會讓同網路的人都連得到，開發時要注意不要放敏感資料。
- commit 訊息只寫 `test`，看不出做了什麼 → 之後改用 `W<週次>: <做了什麼>` 格式。

---

# W04 Learning Log（9/28–10/4）

## 2. 本週完成
- [ ] 本週沒有 commit（待補：這週有沒有做什麼沒 commit 的東西？）

---

# W05 Learning Log（10/5–10/11）

## 1. 本週 Project Goal
把 open webui 範例改成「WKE 教務系統」版面，遵循 mobile first，手機、平板、桌機都不跑版。

## 2. 本週完成
- [x] 10/6 `W04: Refactor layout to WKE dashboard with mobile-first RWD`
  - 網站檔案搬進 `site/`（`site/index.html`、`site/css/style.css`、`site/js/app.js`）
  - 版面：Header（登入靠右）、Sidebar、Main

## 4. Web Concept of the Week
- **Grid 和 Flex 的分工**：整頁結構（Sidebar + Main）是二維排版，用 Grid；一排按鈕、圖示是一維排列，用 Flex；卡片自動換行用 Grid 的 `auto-fill` + `minmax()`。
- **mobile first**：先寫手機版樣式，再用 `@media (min-width: ...)` 往大螢幕加東西。
- **避免用 `margin` 硬推位置**，間距用 `gap`。

---

# W06 Learning Log（10/12–10/18）

## 1. 本週 Project Goal
完成 Dashboard（Sidebar 讀 JSON、卡片、深色模式），並開始建立 LINE 簽到專題的後端結構。

## 2. 本週完成
- [x] 10/14 `W04: dashboard layout and dark mode`：新增 `json/teacher_ops.json`、`json/dashboard_cards.json`，Sidebar 和卡片從 JSON 讀取
- [x] 10/14 `Add dashboard card selection interaction`：點卡片的互動
- [x] 10/14 `W05: add Python project config (.gitignore, .env.example, requirements)`
  - 建立 `app/`：`main.py`、`config.py`、`db.py`、`models.py`
  - `app/routers/`：`admin.py`、`checkin.py`、`events.py`、`webhook.py`
  - `app/services/`：`geo.py`、`line_api.py`、`qr_token.py`
  - `tests/test_geo.py`、`requirements.txt`、`.env.example`
  - 刪除用不到的 `package.json`、`package-lock.json`（不用 npx 了）

## 4. Web Concept of the Week
- **CSS 變數 + 深色模式**：顏色寫在 `:root`，切換深色模式只要換變數的值。
- **`fetch()` 讀 JSON**：畫面內容從 JSON 讀進來，改內容不用改 HTML。
- **後端分層**：`routers/` 放 API 路由，`services/` 放計算邏輯（GPS 距離、LINE API、QR Token），各管一件事。

## 5. Debugging Record
- **Problem**：Sidebar 的功能列表沒出現，Dashboard 也沒有卡片。
- **Error / symptom**：畫面空白，但沒有明顯錯誤訊息。
- **Root cause**：
  1. 網站在子路徑 `/s114321026/` 下，JS 讀 JSON 的路徑組錯
  2. 自訂的 `HtmlCssOnlyStaticFiles` 白名單只允許 `.css`、`.html`，`js/`、`json/` 被擋掉
- **How I found it**：`F12` → Network 看哪些檔案載入失敗。
- **Fix**：`index.html` 加 `<base href="...">`；白名單加上 `js`、`json` 目錄和 `.svg`。

## 6. Security Check
- **靜態檔案白名單**：只開放前端需要的檔案類型，避免 `.py`、`.env`、`.db` 被下載。
- **`.env` vs `.env.example`**：`.env` 放真正的密鑰（不 commit）；`.env.example` 只列欄位名稱，給別人知道要設定什麼。

---

# W07 Learning Log（10/19–10/25）

## 1. 本週 Project Goal
把資料夾改成專題結構，建立資料庫，W04 的版面改成主辦人後台。

## 2. 本週完成
- [x] 10/20 `W05: before reorganizing folders`：`site/` 搬到 `public/admin/`，新增 `public/index.html`
- [x] 10/21 `W05: add database models`：`app/db.py`、`app/models.py`
- [x] 10/21 `W04: CSS layout, RWD (mobile first), sidebar from JSON`：Sidebar 改讀 `admin_menu.json`（取代 `teacher_ops.json`）
- [x] 10/25 寫好 `public/js/api.js`、`join.js`、`event-new.js`、`app/routers/registrations.py`、`users.py`（10/30 才 commit）

## 4. Web Concept of the Week
- **資料表設計**（`app/models.py`）：

  | 資料表 | 用途 |
  |---|---|
  | `User` | LINE User ID、顯示名稱、角色（organizer / user） |
  | `Event` | 活動名稱、時間、地點經緯度、允許距離、邀請碼 |
  | `Registration` | 誰加入了哪個活動 |
  | `Checkin` | 簽到紀錄 |

- **前後端分開**：`app/` 是後端 API，`public/` 是前端頁面。
- **啟動指令改變**：`python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 7777`（入口從 `server.py` 改成 `app/main.py`）

## 5. Debugging Record
- **Problem**：改了 JS / CSS，按 F5 畫面還是舊的，uvicorn 的 log 也沒有請求。
- **Root cause**：伺服器回應沒有 `Cache-Control`，瀏覽器自己判斷檔案還能用（啟發式快取），直接用舊檔案。
- **How I found it**：uvicorn 終端機完全沒有出現那個檔案的請求，表示瀏覽器根本沒問伺服器。
- **Fix**：
  - 暫時：`Ctrl + F5`，或 `F12` → Network 勾 Disable cache
  - 根本解法：在 `app/main.py` 加 middleware，回應加上 `Cache-Control: no-cache`（**目前還沒加進程式碼**）
- **學到**：`no-cache` ≠ 不快取，是「用之前先確認」；不存的是 `no-store`。

## 6. Security Check
- `.gitignore` 加上 `*.db`、`checkin.db`：資料庫裡有使用者資料，不能推上公開 repo。
- `.gitignore` 加上 `__pycache__/`，但 `__pycache__/server.cpython-314.pyc` 之前已經被 commit 過，**還在 repo 裡**（待處理：`git rm --cached`）。

---

# W08 Learning Log（10/26–11/1）

## 1. 本週 Project Goal
完成各角色的主要畫面和 API：主辦人新增 / 編輯活動，參加者用邀請碼加入 / 退出活動。先用測試帳號，最後再接 LIFF。

## 2. 本週完成
- [x] 10/30 `Add auth, registrations, users and event pages`
  - `app/auth.py`：`get_current_user()`（目前用 `X-Dev-User` 標頭切換測試帳號）、`require_organizer()`
  - API：

    | Method | 路徑 | 功能 |
    |---|---|---|
    | GET | `/events` | 活動列表 |
    | GET | `/events/{id}` | 活動詳細 |
    | GET | `/events/{id}/registrations` | 報名名單 |
    | POST | `/events` | 新增活動（201） |
    | PUT | `/events/{id}` | 編輯活動 |
    | POST | `/registrations/join` | 用邀請碼加入（201） |
    | GET | `/registrations/me` | 我加入的活動 |
    | DELETE | `/registrations/{id}` | 退出活動（204） |
    | GET | `/users/me` | 目前使用者 |

  - 頁面：`public/admin/event-new.html`（新增活動，**Leaflet 地圖選點**）、`public/admin/event.html`（活動詳細）
  - JS 拆檔：`api.js`、`event-detail.js`、`event-new.js`、`join.js`、`my-events.js`
  - CSS、JS 從 `public/admin/` 搬到 `public/css/`、`public/js/` 共用
- [x] 10/30 之後還沒 commit 的變更（11 個檔案）：
  - `public/js/event-utils.js`：判斷活動狀態（未開始 / 進行中 / 已結束）、排序
  - `public/js/theme.js`：各頁共用深色模式，用 `localStorage` 記住設定
  - `public/css/event-detail.css`、`event-form.css`：CSS 依頁面拆檔
  - Sidebar 分群組：使用者功能 + 主辦人群組

## 4. Web Concept of the Week
- **REST API**：用 HTTP method 表示動作（GET 讀、POST 新增、PUT 修改、DELETE 刪除），用 status code 表示結果（201 已建立、204 成功但沒有內容、401 未登入、403 沒權限）。
- **Authentication vs Authorization**：
  - `get_current_user()` 是 **Authentication**（你是誰）
  - `require_organizer()` 是 **Authorization**（你能不能做這件事）
- **把身分檢查集中在一個地方**：之後接 LIFF 只要改 `app/auth.py`，其他 API 不用動。
- **`localStorage`**：存在瀏覽器裡、關掉也還在，適合存深色模式這種偏好設定。

## 6. Security Check
- ⚠️ **`X-Dev-User` 標頭任何人都能偽造**，現在只適合開發測試；上線前一定要換成**後端驗證 LIFF ID Token**。
- 權限檢查做在**後端**（`require_organizer()` 回 403），不是只在前端把按鈕藏起來。
- 參加者只能用邀請碼加入、只看得到自己的活動，不公開活動列表。
- `localStorage` 只存主題設定，**不存身分或 token**（會被 XSS 讀走）。

---

# W09 Learning Log（11/2–11/8）

## 2. 本週完成
- [ ] 本週沒有 commit，檔案也沒有修改紀錄（待補）

---

# W10 Learning Log（11/9–11/15）

## 1. 本週 Project Goal
整理課程要求的紀錄文件，把 10/30 之後的變更 commit。

## 2. 本週完成
- [x] 確認老師要求：`README.md`、每週的 `web.md` 和 `ai.md`
- [x] 補完 `W04.md`（W02 Project Milestone、W02 Learning Log、W04 學習心得）
- [x] 整理 `ai.md`、`web.md`
- [ ] commit 10/30 之後的 11 個檔案變更
- [ ] 更新 `README.md`（目前還寫著 GitHub Pages 和 `npm run dev`，已經不是現在的做法）

- [x] 接上 LINE：Webhook 簽章驗證、LIFF ID Token 驗證、LIFF 登入測試頁（11/10）
- [x] 整理 Tunnel ↔ 學校網址的切換步驟（`docs/url-switch.md`）
- [x] 現場簽到（11/12）：動態 QR Code（HMAC 簽章）+ 6 位數簽到碼 + GPS 距離（Haversine），出席紀錄可匯出 CSV
- [x] 系統管理員角色、活動公告 / 連結 / 流程、刪除活動、移除參加者（11/12）
- [x] 頁面從 `public/admin/` 搬到 `public/app/`，手機版加底部分頁列（11/12）
- [x] 修正：沒登入的請求被當成主辦人（11/12）
- （11/11–11/17 的詳細變更在 `docs/week-1111-1117.md`）

## 4. Web Concept of the Week
- **部署前綴 `ROOT_PATH`**：同一份程式放在不同網址下，只改 `.env`，程式碼不用改。
- **`.env` 只在啟動時讀取**：改完一定要整個重開 uvicorn，`--reload` 只會偵測程式碼變更。
- **LIFF 要從 `liff.line.me/<LIFF ID>` 進入**，LINE 才會幫你處理登入，直接開網址不算在 LIFF 裡。

## 5. Debugging Record
- **Problem**：接上 LINE 時連續遇到 Webhook Verify 400、channel developing status、網頁無法使用、HTTP 401、Invalid LIFF ID。
- **Root cause**：幾乎都是**設定錯**，不是程式錯：Channel secret 放成另一個 Channel 的、Endpoint URL 貼了兩次網址、`.env` 誤貼一行 Python 程式碼、`LIFF_ID` 跟實際 LIFF App 不同。
- **How I found it**：看 uvicorn 終端機印出的「ID Token 驗證失敗：...」，以及 LINE Developers 的錯誤訊息。
- **Fix**：逐一對照 `.env` 和 LINE Developers 上的值（完整表格在 `docs/url-switch.md`）。
- **學到**：兩個 Channel（「點名系統」LINE Login、「蝦餃」Messaging API）的值很容易放錯，`.env` 只能放 `名稱=值`。

## 6. Security Check
- Channel secret、Access token 只放 `.env`，不進 Git；前端只拿得到 LIFF ID（不是密鑰）。
- 「點名系統」改成 Published 之後，任何 LINE 使用者都能登入 → 權限要靠後端的角色檢查，新使用者預設是一般使用者。

---

# W11 Learning Log（11/16–11/22）

## 1. 本週 Project Goal
把 W10 接好的 LINE 登入 commit 上去，並且把專題從頭到尾讀懂，準備被老師抽問。

## 2. 本週完成
- [x] 11/17 commit `W10: connect LINE login and webhook`（設定、身分驗證、Webhook、LIFF 初始化）
- [x] 整理 `docs/week-1111-1117.md`（11/11–11/17 的變更）
- [x] 讀懂整個專案：每支 API 怎麼傳、資料被檢查了幾次（完整講解 + 模擬老師抽問）
- [x] 準備報告：「建立活動」和「使用者加入活動」兩個流程
- [x] 逐段讀懂 `app.js`
- [ ] 11/12 寫好的簽到功能還沒 commit
- [ ] 本週只有 1 個 commit，沒達到每週 3 個

## 4. Web Concept of the Week
- **第三方函式庫 vs 自己的程式**：LIFF SDK、Leaflet、qrcodejs 是從 CDN 載入的別人的程式，不在 repo 裡；`public/js/` 裡的 13 個檔案才是專案自己的。
- **`<script>` 的載入順序**：`app.js` 會用到 `api.js` 的 `apiFetch()`、`liff-init.js` 的 `initLiff()`、`event-utils.js` 的工具。這些都是全域函式，要比 `app.js` 先載入。寫成 `typeof loadMyEvents === "function"` 是為了防止那個檔案沒載入時整頁出錯。
- **單頁切換**：一個 HTML 裡放好幾個 `.view`，用 `hidden` 切換。不用換頁、不用重新登入 LINE。
- **401 vs 403**：401 是「不知道你是誰」（沒登入）；403 是「知道你是誰，但你沒權限」（一般使用者想建立活動）。
- **縱深防禦**：前端的 `required`、`maxlength`、藏按鈕是為了使用者體驗；真正的安全是後端的身分驗證、權限、Pydantic、業務規則，最後還有資料庫的 `UNIQUE`。

## 5. Debugging Record
- **Problem**：以為程式都 commit 了，但 `git status` 顯示還有幾十個檔案沒 commit。
- **Error / symptom**：VS Code「原始檔控制」裡看到一些檔案，以為只剩 AI 寫的 `.md`。
- **Root cause**：有些檔案之前 `git add` 過，放在「暫存的變更」區。**暫存不等於 commit**。
- **How I found it**：`git log --oneline -3`，第一行還是 10/30 的 commit。
- **Fix**：`git reset` 清空暫存（程式碼不會被改動）→ 依功能分批 `git add` → `git commit`。
- **學到**：commit 前後都用 `git log --oneline` 確認。

## 6. Security Check
讀程式時發現的問題：
- CSV 公式注入：LINE 名字開頭是 `=` 時，Excel 可能當成公式執行（W13 修正）
- `DEV_MODE` 預設是 1，上線忘了改，任何人都能冒充主辦人（W13 改善）
- 6 位數簽到碼沒有限制嘗試次數（還沒改）
- Webhook 的 Channel secret 沒設定時，簽章可以被算出來（還沒改）
- 參加者的「我的活動」API 回傳的資料含邀請碼（風險低：本來就是用邀請碼加入的）

---

# W12 Learning Log（11/23–11/29）

## 2. 本週完成
- [ ] 本週沒有 commit，也沒有檔案修改紀錄（待補）

---

# W13 Learning Log（11/30–12/6）

## 1. 本週 Project Goal
把 LINE 的功能接完整：Rich Menu、主辦人直接打開簽到 QR Code、推播通知；並把主辦人權限和測試模式整理成可以上線的樣子。

## 2. 本週完成
程式碼都在 12/5 晚上到 12/6 修改：
- [x] **主辦人管理**：系統管理員輸入 LINE User ID 新增 / 取消主辦人；拿掉一般使用者的申請入口
- [x] **兩套 Rich Menu**：參加者（我的活動 / 現場簽到 / 加入活動）、主辦人（多「顯示 QR」和「活動管理」）；用 `scripts/setup_richmenu.py` 建立
- [x] 主辦人按「顯示 QR」：可以簽到的活動只有一場就直接打開，有好幾場就讓他選
- [x] **行前提醒**：伺服器背景每分鐘檢查，活動開始前 60 分鐘推播，每人每場只發一次
- [x] **主辦人發公告**給所有報名者（主辦人拿不到收件人的 LINE ID）
- [x] 活動**報名人數上限**；簽到半徑設 0 = **不限距離**
- [x] 活動詳細頁併入編輯頁：邀請碼、QR Code、報名名單、公告、匯出 CSV 都在同一頁（`event-manage.js`）
- [x] `DEV_MODE` 預設改成關閉，切換測試帳號要附**金鑰**（`DEV_KEY`）
- [x] 測試資料腳本 `scripts/seed_dev.py`（6 種情境）
- [x] 修正 CSV 公式注入、邀請連結參數 `?code=` 改成 `?invite=`
- [x] 移除 Bot 的鸚鵡回覆
- [x] 網站根目錄自動轉到 `app/`；加上隱私權政策、服務條款
- [x] 讀懂 `app.js` 的完整內容（12/2）
- [ ] 加入活動前檢查是不是官方帳號好友
- [ ] 本週 0 個 commit

## 4. Web Concept of the Week
- **LINE 在專案裡的三個角色**：入口（LIFF，不用下載 App）、身分證（ID Token，不用自己做註冊）、通知管道（Bot 推播）。LINE 證明「你是誰」，我的後端決定「你能做什麼」。
- **LIFF 跟我寫的前端的關係**：網頁是我寫的；LIFF 是我在網頁裡載入的 LINE 工具包，讓網頁在 LINE 裡打開，還能拿登入資料、用相機掃碼。用一般瀏覽器打開就沒有這些功能。
- **背景工作**：`asyncio.create_task()` 在伺服器啟動時開一個每分鐘跑一次的工作；會卡住的程式（查資料庫、呼叫 LINE）用 `asyncio.to_thread()` 丟到別的執行緒，不影響 API 回應。
- **推播 push vs multicast**：push 發給一個人；multicast 一次發給很多人（每次最多 500 人），每個收到的人都算一則額度。
- **OAuth 授權碼**：LINE 登入完成後導回網站，網址會自帶 `?code=` 和 `?state=`。自己取的網址參數要避開這些名字。
- **預設最安全（secure by default）**：安全相關的設定沒寫時要是「關閉」，要用的人自己明確打開。
- **下載檔案要帶身分**：`<a href>` 下載不會帶 `Authorization` 標頭，所以改用 `fetch` 拿內容，再在瀏覽器產生下載。
- **個資法告知**：LINE User ID、GPS 位置都算個資，要用隱私權政策說明蒐集什麼、做什麼用、存多久。

## 5. Debugging Record

**問題一**
- **Problem**：從 LINE 打開系統，畫面自動跳到「加入活動」，邀請碼欄位被填了一長串亂碼。
- **Error / symptom**：不是邀請碼的格式，加入時回「邀請碼不正確」。
- **Root cause**：LINE 登入完導回網站時，網址會帶 `?code=一次性授權碼`。剛好邀請連結也用 `?code=`，`app.js` 看到就切到加入活動，`join.js` 再把它填進欄位。
- **How I found it**：看網址列，除了 `code` 還有 `state`、`liffClientId`，是 LINE 加的。
- **Fix**：邀請連結參數改成 `?invite=`。

**問題二**
- **Problem**：按 Rich Menu 的「顯示 QR」，打開的卻是「我的活動」。
- **Root cause**：從 Rich Menu 打開 LIFF 時，LINE 會先把參數包成 `?liff.state=%3Fview%3Dqr`，之後才轉成 `?view=qr`。`app.js` 在轉換完成前就讀網址，找不到 `view`，只好打開第一個畫面。
- **Fix**：`app.js` 讀網址時，`liff.state` 裡的參數也一起讀。

**問題三**
- **Problem**：按「匯出 CSV」，下載到的是 401 錯誤。
- **Root cause**：用 `<a href>` 直接下載，瀏覽器不會帶身分標頭。
- **Fix**：改用 `apiFetch()` 拿檔案內容，再用瀏覽器產生下載。

## 6. Security Check

| 項目 | 狀態 |
|---|---|
| CSV 公式注入 | ✅ 名字開頭是 `=`、`+`、`-`、`@` 等字元時，前面加 `'`；測資有一個叫 `=1+1` 的假參加者驗證 |
| 模擬模式被冒用 | ✅ 預設關閉 + 金鑰（比對用 `hmac.compare_digest`）；上線仍要 `DEV_MODE=0` |
| 用 API 產生系統管理員 | ✅ 擋住：角色只能改成 `organizer` 或 `user`，系統管理員本身也不能被改 |
| 發公告洩漏收件人 ID | ✅ 前端只送文字，後端自己查名單；開頭固定加活動名稱 |
| Bot 被拿來「說話」 | ✅ 移除鸚鵡回覆 |
| 個資告知 | ✅ 隱私權政策、服務條款 |
| 報名名單 API 回傳 `user_id` | ⚠️ 主辦人用 DevTools 看得到；風險低（LINE User ID 只在同一個 Provider 有效） |
| 公告沒有次數限制 | ⚠️ 主辦人可以一直發，耗掉推播額度 |
| 半徑 0 = 不限距離 | ⚠️ 這種活動只剩 QR Code 一關，再搭配固定 QR Code 就擋不住拍照外流 |
| 人數上限的競態 | ⚠️ 先數人數再新增，兩人同時搶最後一個名額可能都成功 |

---

# 待辦清單（還沒做的功能）

- [ ] **commit**：W11 只有 1 個、W12 和 W13 都是 0 個（老師規定每週至少 3 個，格式 `W<週次>: <做了什麼>`）
- [ ] 加好友檢查：LINE 後台設定（連結官方帳號「蝦餃」、Add friend option 選 aggressive）→ 後端加入活動時檢查 → 前端跳出加好友
- [ ] 編輯頁加「複製邀請連結」（`?invite=`，目前只能複製邀請碼）
- [ ] 公告次數限制、6 位數簽到碼限制嘗試次數
- [ ] Webhook：Channel secret 是空的就直接拒絕
- [ ] `tests/test_geo.py` 寫測試
- [ ] 把 `__pycache__/server.cpython-314.pyc` 從 repo 移除
- [ ] 更新 `README.md`
- [ ] Media Queries 調整排版、整體美化；PWA
- [ ] 展示前：`python scripts/seed_dev.py --clear` 清測資、`.env` 改 `DEV_MODE=0`
