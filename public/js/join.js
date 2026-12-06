// =============================================================
// join.js — 輸入邀請碼加入活動
// =============================================================
const joinForm = document.querySelector("#join-form");
const joinMessage = document.querySelector("#join-message");

// 分享連結 ?invite=XXXXXX：自動填入邀請碼
// 注意：不能用 ?code=，LINE 登入完導回來時，網址會自帶 ?code=（LINE 的登入授權碼）
const codeFromUrl = new URLSearchParams(location.search).get("invite");
if (codeFromUrl) joinForm.code.value = codeFromUrl;

joinForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const code = joinForm.code.value.trim();
  const button = joinForm.querySelector('button[type="submit"]');
  button.disabled = true;
  joinMessage.textContent = "加入中…";

  try {
    const res = await apiFetch("api/registrations/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const body = await res.json();

    if (!res.ok) {
      // 422 是格式錯誤（例如太短），其他狀態碼直接顯示後端的訊息
      throw new Error(Array.isArray(body.detail) ? "邀請碼格式不正確" : body.detail);
    }

    joinMessage.textContent = `已加入「${body.name}」`;
    joinForm.reset();
    if (typeof loadMyEvents === "function") loadMyEvents(); // 加入成功「之後」才更新「我的活動」
  } catch (err) {
    joinMessage.textContent = `加入失敗：${err.message}`;
  } finally {
    button.disabled = false;
  }
});