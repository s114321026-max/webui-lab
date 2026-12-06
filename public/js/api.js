// =============================================================
// api.js — 所有頁面共用的 API 呼叫工具
// - 在 LIFF 頁面（已用 LINE 登入）：帶上 Authorization: Bearer <ID Token>
// - 其他頁面（後台、開發測試）：帶上測試帳號標頭 X-Dev-User
// =============================================================

// 網址有 ?as=xxx 就切換測試帳號、?key=xxx 就記住模擬模式金鑰
function getDevUser() {
  const params = new URLSearchParams(location.search);
  const fromUrl = params.get("as");
  const keyFromUrl = params.get("key");
  try {
    if (fromUrl === "line") {          // ?as=line → 退出測試模式，連金鑰一起清掉
      localStorage.removeItem("devUser");
      localStorage.removeItem("devKey");
    } else if (fromUrl) {
      localStorage.setItem("devUser", fromUrl);
    }
    if (keyFromUrl) localStorage.setItem("devKey", keyFromUrl);
    return localStorage.getItem("devUser") || "";
  } catch (e) {
    return fromUrl || "";
  }
}

function getDevKey() {
  try {
    return localStorage.getItem("devKey") || new URLSearchParams(location.search).get("key") || "";
  } catch (e) {
    return new URLSearchParams(location.search).get("key") || "";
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
    if (devUser) {
      headers.set("X-Dev-User", devUser);
      headers.set("X-Dev-Key", getDevKey());
    }
  }
  return fetch(url, { ...options, headers });
}