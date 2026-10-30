// =============================================================
// app.js — WKE 教務系統
// 負責：側邊欄選單、漢堡按鈕、深色模式、儀表板卡片
// 資料路徑為相對路徑，會依 index.html 的 <base href> 自動組合
// =============================================================
 
document.addEventListener("DOMContentLoaded", async () => {
  initMenuToggle();
  initThemeToggle();
  const me = await loadMe(); // 先知道是誰，Sidebar 才知道要顯示哪些群組
  loadSidebar(me);
  loadDashboardCards();
  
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
    const response = await fetch("json/admin_menu.json");
    if (!response.ok) throw new Error(`admin_menu.json 讀取失敗 (${response.status})`);

    const groups = await response.json();
    const isOrganizer = me?.role === "organizer";
    const visibleItems = [];

    list.replaceChildren();
    groups.forEach((group) => {
      if (group.organizerOnly && !isOrganizer) return; // 不是主辦人就跳過整個群組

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
      });
    });
    // 網址有 ?code= 就直接打開「加入活動」，否則選第一個
    const hasCode = new URLSearchParams(location.search).has("code");
    const startItem = visibleItems.find((i) => i.id === "join" && hasCode) ?? visibleItems[0];
    if (startItem) selectItem(startItem);

  } catch (error) {
    console.error("載入側邊欄錯誤:", error);
    list.replaceChildren(el("li", "nav-item", "無法載入選單"));
  }

  // 標示目前選取的項目，並切換到對應的 view
  function selectItem(item) {
    list.querySelectorAll(".nav-item").forEach((n) => {
      n.classList.toggle("active", n.dataset.id === item.id);
    });
    showPage(item);
  }

    function showPage(item) {
    document.querySelector(".page-title").textContent = item.title;
    document.querySelectorAll(".view").forEach((view) => {
      view.hidden = view.id !== `view-${item.id}`;
    });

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

  // 都沒問題：JSON → DOM
  container.replaceChildren();
  items.forEach((item) => {
    const article = el("article", "card");

    const header = el("div", "card-header");
    header.append(el("h3", "", item.name), el("span", "card-tag", `半徑 ${item.radius_m}m`));

    article.append(header, el("div", "card-value", formatTime(item.start_time)));
    if (item.location_name) article.append(el("p", "", `📍 ${item.location_name}`));
    article.append(el("p", "", `結束：${formatTime(item.end_time)}`));
    if (item.description) article.append(el("p", "card-desc", item.description));

    article.addEventListener("click", () => {
    location.href = `admin/event.html?id=${item.id}`;});
    container.appendChild(article);
  });
}