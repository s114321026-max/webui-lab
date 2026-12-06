// =============================================================
// app.js — 活動簽到系統：主介面（Sidebar、活動管理）
// 負責：側邊欄選單、漢堡按鈕、深色模式、儀表板卡片
// 資料路徑為相對路徑，會依 index.html 的 <base href> 自動組合
// =============================================================
 
document.addEventListener("DOMContentLoaded", async () => {
  initMenuToggle();
  initThemeToggle();
  try {
    await initLiff(); // 先用 LINE 登入（測試帳號模式會自動跳過）
  } catch (err) {
    alert(`LINE 登入失敗：${err.message}`);
    return;
  }
  const me = await loadMe(); // 先知道是誰，Sidebar 才知道要顯示哪些群組
  loadSidebar(me); // 選到「我的活動」「活動管理」時才會載入資料（見 showPage）
  
});

// 讀取目前使用者，並把名字顯示在右上角
async function loadMe() {
  try {
    const res = await apiFetch("api/me");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const me = await res.json();
    const btn = document.querySelector(".btn-login");
    if (btn) btn.textContent = me.display_name;
    return me;
  } catch (error) {
    console.error("讀取使用者失敗:", error);
    return null;
  }
}
 
// 建立元素的小工具：用 textContent 填字，不使用 innerHTML，避免 JSON 內容被當成 HTML 執行
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
 
// ---------- 1. 手機版漢堡選單（原本缺少這段，所以按鈕沒有作用） ----------
function initMenuToggle() {
  const menuBtn = document.getElementById("menu-toggle");
  const sidebar = document.getElementById("sidebar");
  if (!menuBtn || !sidebar) return;
 
  menuBtn.addEventListener("click", () => {
    const isOpen = sidebar.classList.toggle("open");
    menuBtn.setAttribute("aria-expanded", String(isOpen));
  });
}
 
function closeSidebarOnMobile() {
  const sidebar = document.getElementById("sidebar");
  const menuBtn = document.getElementById("menu-toggle");
  if (!sidebar) return;
  sidebar.classList.remove("open");
  if (menuBtn) menuBtn.setAttribute("aria-expanded", "false");
}
 
// ---------- 2. 深色模式（記住使用者選擇） ----------
function initThemeToggle() {
  const btn = document.getElementById("theme-toggle");
  if (!btn) return;
 
  const render = () => {
    const isDark = document.body.classList.contains("dark-theme");
    btn.textContent = isDark ? "☀️ 切換淺色" : "🌙 切換深色";
  };
 
  try {
    if (localStorage.getItem("theme") === "dark") {
      document.body.classList.add("dark-theme");
    }
  } catch (e) {
    // 瀏覽器禁用儲存時就略過，不影響功能
  }
  render();
 
  btn.addEventListener("click", () => {
    const isDark = document.body.classList.toggle("dark-theme");
    try {
      localStorage.setItem("theme", isDark ? "dark" : "light");
    } catch (e) {}
    render();
  });
}
 
// ---------- 3. 讀取選單 json，依角色產生分群組的 Sidebar ----------
async function loadSidebar(me) {
  const list = document.getElementById("sidebar-items");
  if (!list) return;

  try {
    const response = await fetch("json/admin_menu.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`admin_menu.json 讀取失敗 (${response.status})`);

    const groups = await response.json();
    const isAdmin = me?.role === "admin";                    // 系統管理員
    const isOrganizer = me?.role === "organizer" || isAdmin; // 管理員也能做主辦人的事
    const visibleItems = [];

    const tabBar = document.getElementById("tab-bar");
    list.replaceChildren();
    tabBar?.replaceChildren();
    groups.forEach((group) => {
      if (group.organizerOnly && !isOrganizer) return; // 不是主辦人就跳過整個群組
      if (group.adminOnly && !isAdmin) return;         // 不是系統管理員就跳過

      list.appendChild(el("li", "nav-group-title", group.group));
      group.items.forEach((item) => {
        const li = el("li", "nav-item");
        li.dataset.id = item.id;
        li.append(el("span", "nav-icon", item.icon ?? ""), el("span", "nav-text", item.title ?? ""));
        li.addEventListener("click", () => {
          selectItem(item);
          closeSidebarOnMobile();
        });
        list.appendChild(li);
        visibleItems.push(item);

        // 有 tab 欄位的項目，也放進手機版底部分頁列
        if (item.tab && tabBar) {
          const tab = el("button", "tab-item");
          tab.type = "button";
          tab.dataset.id = item.id;
          tab.append(el("span", "tab-icon", item.icon ?? ""), el("span", "tab-text", item.tab));
          tab.addEventListener("click", () => selectItem(item));
          tabBar.appendChild(tab);
        }
      });
    });
    // 網址有 ?invite= 就直接打開「加入活動」；有 ?view=checkin 這類就打開那個畫面；否則選第一個
    const params = new URLSearchParams(location.search);
    // 從 Rich Menu 打開時，LINE 會先把參數包在 liff.state 裡（例如 liff.state=?view=qr），
    // 有時候還沒轉成 ?view=qr 程式就先跑到這裡了，所以兩種都要看
    const state = params.get("liff.state");
    if (state) new URLSearchParams(state.split("?")[1] ?? "").forEach((v, k) => params.set(k, v));
    const wanted = params.has("invite") ? "join" : params.get("view");
    const startItem = visibleItems.find((i) => i.id === wanted) ?? visibleItems[0];
    if (startItem) selectItem(startItem);

    // 「管理」頁裡的捷徑按鈕（data-goto="畫面 id"）
    document.querySelectorAll("[data-goto]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = visibleItems.find((i) => i.id === btn.dataset.goto);
        if (target) selectItem(target);
      });
      // 沒有權限看的畫面（例如一般主辦人的「主辦人審核」），捷徑按鈕也藏起來
      if (!visibleItems.some((i) => i.id === btn.dataset.goto)) btn.hidden = true;
    });

  } catch (error) {
    console.error("載入側邊欄錯誤:", error);
    list.replaceChildren(el("li", "nav-item", "無法載入選單"));
  }

  // 標示目前選取的項目，並切換到對應的 view
  function selectItem(item) {
    list.querySelectorAll(".nav-item").forEach((n) => {
      n.classList.toggle("active", n.dataset.id === item.id);
    });
    // 底部分頁列：新增活動、主辦人審核也算在「管理」底下
    const tabId = ["create-event", "admins", "qr"].includes(item.id) ? "dashboard" : item.id;
    document.querySelectorAll(".tab-item").forEach((t) => {
      t.classList.toggle("active", t.dataset.id === tabId);
    });
    window.scrollTo(0, 0);
    showPage(item);
  }

    function showPage(item) {
    document.querySelector(".page-title").textContent = item.title;
    document.querySelectorAll(".view").forEach((view) => {
      view.hidden = view.id !== `view-${item.id}`;
    });

    // 每次切換到列表畫面都重新抓一次，加入／新增活動後回來就會看到最新的
    if (item.id === "my-events" && typeof loadMyEvents === "function") loadMyEvents();
    if (item.id === "dashboard") loadDashboardCards();
    if (item.id === "admins") loadAdminUsers();
    if (item.id === "qr") loadQrPicker();

    // 地圖建立時區塊是隱藏的，顯示後要讓 Leaflet 重新量一次大小
    if (item.id === "create-event" && typeof map !== "undefined") map.invalidateSize();
  }
}
// ---------- 4. Dashboard 卡片選取（W05 互動） ----------
// Event：使用者 click 某一張 .card
// Function：setSelectedCard(card)
// DOM：先移除所有卡片的 is-selected，再替被點的那張加上 is-selected（一次只有一張）
function setSelectedCard(card) {
  document
    .querySelectorAll("#card-container .card")
    .forEach((item) => item.classList.remove("is-selected"));
 
  card.classList.add("is-selected");
}
 
// ---------- 5. 讀取 /api/events，產生活動卡片（W06） ----------
function formatTime(isoString) {
  return new Date(isoString).toLocaleString("zh-TW", { dateStyle: "short", timeStyle: "short" });
}

async function loadDashboardCards() {
  const container = document.getElementById("card-container");
  if (!container) return;

  // 第 1 層：網路錯誤（伺服器沒開、斷線），fetch 根本拿不到回應
  let response;
  try {
    response = await apiFetch("api/events");
  } catch (error) {
    console.error("無法連線:", error);
    container.replaceChildren(el("p", "", "無法連線到伺服器，請稍後再試"));
    return;
  }

  // 第 2 層：HTTP 錯誤（有回應，但狀態碼不是 200 系列）
  if (!response.ok) {
    container.replaceChildren(el("p", "", `讀取活動失敗（HTTP ${response.status}）`));
    return;
  }

  // 第 3 層：JSON 格式錯誤
  let items;
  try {
    items = await response.json();
  } catch (error) {
    console.error("JSON 格式錯誤:", error);
    container.replaceChildren(el("p", "", "活動資料格式錯誤"));
    return;
  }

  // 第 4 層：空資料
  if (items.length === 0) {
    container.replaceChildren(el("p", "", "目前沒有活動"));
    return;
  }

  // 都沒問題：存起來，切換排序時不用重新呼叫 API
  dashboardCache = items;
  renderDashboard();
}

let dashboardCache = [];

function renderDashboard() {
  const container = document.getElementById("card-container");
  const mode = document.getElementById("dashboard-sort")?.value ?? "status";
  renderEventSections(container, dashboardCache, mode, renderDashboardCard);
}

// 主辦人的活動卡片：點了進入活動詳細頁
function renderDashboardCard(item) {
  const status = getStatus(item);
  const article = el("article", status === "ended" ? "card is-ended" : "card");

  const header = el("div", "card-header");
  header.append(el("h3", "", item.name), el("span", `status-tag status-${status}`, STATUS_LABEL[status]));

  article.append(header, el("div", "card-value", formatTime(item.start_time)));
  if (item.location_name) article.append(el("p", "", `📍 ${item.location_name}`));
  article.append(el("p", "", `結束：${formatTime(item.end_time)}`));
  const range = item.radius_m ? `半徑 ${item.radius_m}m` : "不限距離";
  const limit = item.max_participants ? `・上限 ${item.max_participants} 人` : "";
  article.append(el("p", "", `🎟️ 邀請碼 ${item.invite_code}・${range}${limit}`));

  article.addEventListener("click", () => {
    location.href = `app/event-new.html?id=${item.id}`; // 直接進編輯頁（邀請碼、QR Code、報名名單也在這頁）
  });
  return article;
}

// ---------- 6. 顯示簽到 QR Code（Rich Menu 主辦人選單的「顯示 QR」按鈕會開這裡） ----------
// 快開始或進行中的活動只有一場 → 直接打開 QR Code 頁；不只一場或都還沒到 → 列出來讓主辦人選
const QR_EARLY_MINUTES = 30; // 跟後端 CHECKIN_EARLY_MINUTES 一樣：開始前 30 分鐘就算「可以簽到」

async function loadQrPicker() {
  const box = document.getElementById("qr-event-list");
  box.replaceChildren(el("p", "", "載入中..."));

  let items;
  try {
    const res = await apiFetch("api/events");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    items = await res.json();
  } catch (error) {
    box.replaceChildren(el("p", "", `讀取活動失敗：${error.message}`));
    return;
  }

  const now = Date.now();
  const active = items.filter((x) => getStatus(x) !== "ended");
  const canCheckin = active.filter(
    (x) => new Date(x.start_time).getTime() - QR_EARLY_MINUTES * 60 * 1000 <= now
  );

  if (canCheckin.length === 1) {
    // replace：按返回鍵不會又回到這頁、再被跳走一次
    location.replace(`app/checkin-qr.html?id=${canCheckin[0].id}`);
    return;
  }
  if (active.length === 0) {
    box.replaceChildren(el("p", "empty-text", "目前沒有進行中或即將開始的活動"));
    return;
  }

  const grid = el("div", "card-grid");
  sortEvents(active, "status").forEach((item) => {
    const status = getStatus(item);
    const card = el("article", "card");
    const header = el("div", "card-header");
    header.append(el("h3", "", item.name), el("span", `status-tag status-${status}`, STATUS_LABEL[status]));
    card.append(header, el("div", "card-value", formatTime(item.start_time)));
    if (item.location_name) card.append(el("p", "", `📍 ${item.location_name}`));
    card.addEventListener("click", () => {
      location.href = `app/checkin-qr.html?id=${item.id}`;
    });
    grid.append(card);
  });
  box.replaceChildren(el("p", "checkin-hint", "選擇要顯示 QR Code 的活動"), grid);
}

// 切換排序：用快取的資料重新排列
document.getElementById("dashboard-sort")?.addEventListener("change", renderDashboard);
