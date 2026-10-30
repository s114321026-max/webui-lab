// =============================================================
// join.js — 輸入邀請碼加入活動
// =============================================================
const joinForm = document.querySelector("#join-form");
const joinMessage = document.querySelector("#join-message");

// 分享連結 ?code=XXXXXX：自動填入邀請碼
const codeFromUrl = new URLSearchParams(location.search).get("code");
if (codeFromUrl) joinForm.code.value = codeFromUrl;

joinForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const code = joinForm.code.value.trim();
  const button = joinForm.querySelector('button[type="submit"]');
  button.disabled = true;
  joinMessage.textContent = "加入中…";
if (typeof loadMyEvents === "function") loadMyEvents(); // 更新「我的活動」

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
  } catch (err) {
    joinMessage.textContent = `加入失敗：${err.message}`;
  } finally {
    button.disabled = false;
  }
});