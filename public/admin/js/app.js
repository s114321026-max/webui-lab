// =============================================================
// app.js — WKE 教務系統
// 負責：側邊欄選單、漢堡按鈕、深色模式、儀表板卡片
// 資料路徑為相對路徑，會依 index.html 的 <base href> 自動組合
// =============================================================
 
document.addEventListener("DOMContentLoaded", () => {
  initMenuToggle();
  initThemeToggle();
  loadSidebar();
  loadDashboardCards();
});
 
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
 
// ---------- 3. 讀取 teacher_ops.json，產生 Sidebar ----------
async function loadSidebar() {
  const list = document.getElementById("sidebar-items");
  if (!list) return;
 
  try {
    const response = await fetch("json/admin_menu.json");
    if (!response.ok) throw new Error(`admin_menu.json 讀取失敗 (${response.status})`);
 
    const items = await response.json();
    list.replaceChildren();
 
    items.forEach((item) => {
      const li = el("li", item.active ? "nav-item active" : "nav-item");
      li.append(el("span", "nav-icon", item.icon ?? ""), el("span", "nav-text", item.title ?? ""));
 
      li.addEventListener("click", () => {
        list.querySelectorAll(".nav-item").forEach((n) => n.classList.remove("active"));
        li.classList.add("active");
        closeSidebarOnMobile();
        showPage(item);
      });
 
      list.appendChild(li);
    });
  } catch (error) {
    console.error("載入側邊欄錯誤:", error);
    list.replaceChildren(el("li", "nav-item", "無法載入選單"));
  }

    function showPage(item) {
    document.querySelector(".page-title").textContent = item.title;

    // 只顯示 id 是 view-{item.id} 的區塊，其他全部隱藏
    document.querySelectorAll(".view").forEach((view) => {
      view.hidden = view.id !== `view-${item.id}`;
    });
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
    response = await fetch("../api/events");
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

    article.append(
      header,
      el("div", "card-value", formatTime(item.start_time)),
      el("p", "", `結束：${formatTime(item.end_time)}`)
    );
    article.addEventListener("click", () => setSelectedCard(article));
    container.appendChild(article);
  });
}