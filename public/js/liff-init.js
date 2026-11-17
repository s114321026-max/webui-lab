// =============================================================
// liff-init.js — 參加者頁面（public/liff/）共用的 LIFF 初始化
// 用法：const profile = await initLiff();
// =============================================================

async function initLiff(root = "") {
    // 0. 開發測試：有指定測試帳號（?as=dev-owner）就不走 LINE 登入
  if (getDevUser()) return null;
  // 1. 跟後端拿 LIFF ID（寫在 .env，不要寫死在前端）
  const res = await fetch(`${root}api/liff-config`);
  const { liff_id } = await res.json();
  if (!liff_id) throw new Error("後端沒有設定 LIFF_ID");

  // 2. 初始化 LIFF
  await liff.init({ liffId: liff_id });

  // 3. 還沒登入就去登入（在 LINE App 裡打開會自動登入；用一般瀏覽器會跳到 LINE 登入頁）
  if (!liff.isLoggedIn()) {
    liff.login({ redirectUri: location.href });
    return new Promise(() => {}); // 頁面會跳走，後面不用繼續執行
  }

  // 4. 已登入：之後 apiFetch() 會自動帶上 ID Token
  return liff.getDecodedIDToken(); // { sub, name, picture, ... }
}
