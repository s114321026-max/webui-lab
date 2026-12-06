// =============================================================
// theme.js — 獨立頁面（活動詳細、編輯活動）共用的深色模式
// 跟後台首頁存在同一個 localStorage 設定，切換後每一頁都會一致
// =============================================================
(function initTheme() {
  try {
    if (localStorage.getItem("theme") === "dark") document.body.classList.add("dark-theme");
  } catch (e) {}

  const btn = document.querySelector("#theme-toggle");
  if (!btn) return;

  const render = () => {
    const isDark = document.body.classList.contains("dark-theme");
    btn.textContent = isDark ? "☀️ 切換淺色" : "🌙 切換深色";
  };
  render();

  btn.addEventListener("click", () => {
    const isDark = document.body.classList.toggle("dark-theme");
    try { localStorage.setItem("theme", isDark ? "dark" : "light"); } catch (e) {}
    render();
  });
})();
