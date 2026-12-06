// =============================================================
// my-events.js — 我的活動：列出已加入的活動、狀態、排序、退出（已結束的另外放）
// 會用到 app.js 的 el() 和 formatTime()，所以要在 app.js 之後載入
// =============================================================

let myEventsCache = []; // 從後端拿到的資料存在這裡，切換排序時不用重新呼叫 API

// STATUS_LABEL、getStatus()、sortEvents()、renderEventSections() 都在 event-utils.js

async function loadMyEvents() {
  const container = document.querySelector("#my-events");
  if (!container) return;

  try {
    const res = await apiFetch("api/registrations/me");
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || `HTTP ${res.status}`); // 顯示後端的原因，例如「模擬模式金鑰錯誤」
    }
    myEventsCache = await res.json();
    renderMyEvents();
  } catch (err) {
    container.replaceChildren(el("p", "", `讀取失敗：${err.message}`));
  }
}

function renderMyEvents() {
  const container = document.querySelector("#my-events");
  if (myEventsCache.length === 0) {
    container.replaceChildren(el("p", "", "還沒有加入任何活動，可以到「加入活動」輸入邀請碼"));
    return;
  }
  const mode = document.querySelector("#my-events-sort")?.value ?? "status";
  renderEventSections(container, myEventsCache, mode, renderMyEventCard);
}

function renderMyEventCard(item) {
  const status = getStatus(item);
  const article = el("article", status === "ended" ? "card is-ended" : "card");

  const header = el("div", "card-header");
  header.append(el("h3", "", item.name), el("span", `status-tag status-${status}`, STATUS_LABEL[status]));
  article.append(header, el("div", "card-value", formatTime(item.start_time)));

  if (item.location_name) article.append(el("p", "", `📍 ${item.location_name}`));
  article.append(el("p", "", `結束：${formatTime(item.end_time)}`));
  if (item.description) article.append(el("p", "card-desc", item.description));

  // 只有還沒開始的活動可以退出（跟後端規則一致）
  if (status === "upcoming") {
    const leaveBtn = el("button", "btn-leave", "退出活動");
    leaveBtn.type = "button";
    leaveBtn.addEventListener("click", (e) => {
      e.stopPropagation(); // 不要觸發卡片本身的點擊（進詳細頁）
      leaveEvent(item, leaveBtn);
    });
    article.append(leaveBtn);
  }

  // 點卡片 → 參加者的活動詳細頁
  article.addEventListener("click", () => {
    location.href = `app/my-event.html?id=${item.id}`;
  });
  return article;
}

async function leaveEvent(item, button) {
  if (!confirm(`確定要退出「${item.name}」嗎？`)) return;

  button.disabled = true;
  try {
    const res = await apiFetch(`api/registrations/${item.id}`, { method: "DELETE" });
    if (!res.ok) {
      const body = await res.json();
      throw new Error(body.detail);
    }
    loadMyEvents(); // 退出成功，重新載入清單
  } catch (err) {
    alert(`退出失敗：${err.message}`);
    button.disabled = false;
  }
}

// 切換排序：用快取的資料重新排列，不呼叫 API
document.querySelector("#my-events-sort")?.addEventListener("change", renderMyEvents);
// 不在這裡呼叫 loadMyEvents()：要等 app.js 完成 LINE 登入後再載入，不然會用錯身分
