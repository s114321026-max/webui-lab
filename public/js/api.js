// =============================================================
// api.js — 所有頁面共用的 API 呼叫工具
// 現在：帶上測試帳號標頭 X-Dev-User
// 之後：改成帶上 LIFF 的 ID Token（只要改這個檔案）
// =============================================================

// 網址有 ?as=xxx 就切換測試帳號，並記在瀏覽器裡
function getDevUser() {
  const fromUrl = new URLSearchParams(location.search).get("as");
  try {
    if (fromUrl) localStorage.setItem("devUser", fromUrl);
    return localStorage.getItem("devUser") || "";
  } catch (e) {
    return fromUrl || "";
  }
}

// 用法跟 fetch 一樣，只是會自動加上身分標頭
function apiFetch(url, options = {}) {
  const headers = new Headers(options.headers);
  const devUser = getDevUser();
  if (devUser) headers.set("X-Dev-User", devUser);
  return fetch(url, { ...options, headers });
}