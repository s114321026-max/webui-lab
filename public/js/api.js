// =============================================================
// api.js — 所有頁面共用的 API 呼叫工具
// - 在 LIFF 頁面（已用 LINE 登入）：帶上 Authorization: Bearer <ID Token>
// - 其他頁面（後台、開發測試）：帶上測試帳號標頭 X-Dev-User
// =============================================================

// 網址有 ?as=xxx 就切換測試帳號，並記在瀏覽器裡
function getDevUser() {
  const fromUrl = new URLSearchParams(location.search).get("as");
  try {
    if (fromUrl === "line") localStorage.removeItem("devUser"); // ?as=line → 退出測試模式，改用 LINE 登入
    else if (fromUrl) localStorage.setItem("devUser", fromUrl);
    return localStorage.getItem("devUser") || "";
  } catch (e) {
    return fromUrl || "";
  }
}

// 用法跟 fetch 一樣，只是會自動加上身分標頭
function apiFetch(url, options = {}) {
  const headers = new Headers(options.headers);

  // 頁面有載入 LIFF SDK，而且已經登入 → 用真的 LINE 身分
  // 測試帳號模式不會執行 liff.init()，這時呼叫 liff.isLoggedIn() 會出錯，所以要包在 try 裡
  let idToken = null;
  try {
    if (typeof liff !== "undefined" && liff.isLoggedIn()) idToken = liff.getIDToken();
  } catch (e) {
    idToken = null; // LIFF 還沒初始化 → 當作沒有登入
  }
  if (idToken) {
    headers.set("Authorization", `Bearer ${idToken}`);
  } else {
    const devUser = getDevUser();
    if (devUser) headers.set("X-Dev-User", devUser);
  }
  return fetch(url, { ...options, headers });
}