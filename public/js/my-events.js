// =============================================================
// my-events.js — 我的活動：列出已加入的活動、狀態、排序、退出
// 會用到 app.js 的 el() 和 formatTime()，所以要在 app.js 之後載入
// =============================================================

let myEventsCache = []; // 從後端拿到的資料存在這裡，切換排序時不用重新呼叫 API

const STATUS_LABEL = { upcoming: "未開始", ongoing: "進行中", ended: "已結束" };
const STATUS_ORDER = { ongoing: 0, upcoming: 1, ended: 2 };

// 依目前時間判斷活動狀態
function getStatus(item, now = new Date()) {
  if (now > new Date(item.end_time)) return "ended";
  if (now >= new Date(item.start_time)) return "ongoing";
  return "upcoming";
}

// 依選擇的方式排序（複製一份再排，不改動原本的資料）
function sortEvents(items, mode) {
  const list = [...items];
  const start = (x) => new Date(x.start_time).getTime();

  if (mode === "start-asc") return list.sort((a, b) => start(a) - start(b));
  if (mode === "start-desc") return list.sort((a, b) => start(b) - start(a));
  if (mode === "name") return list.sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"));

  // 預設：依狀態，同狀態再依時間
  return list.sort((a, b) => {
    const diff = STATUS_ORDER[getStatus(a)] - STATUS_ORDER[getStatus(b)];
    if (diff !== 0) return diff;
    return getStatus(a) === "ended" ? start(b) - start(a) : start(a) - start(b);
  });
}

async function loadMyEvents() {
  const container = document.querySelector("#my-events");
  if (!container) return;

  try {
    const res = await apiFetch("api/registrations/me");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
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
  container.replaceChildren(...sortEvents(myEventsCache, mode).map(renderMyEventCard));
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
    leaveBtn.addEventListener("click", () => leaveEvent(item, leaveBtn));
    article.append(leaveBtn);
  }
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

loadMyEvents();