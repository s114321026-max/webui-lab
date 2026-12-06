// =============================================================
// my-event.js — 參加者的活動詳細頁：活動資訊、我的簽到狀態、導航、退出
// 會用到 event-utils.js 的 getStatus()、STATUS_LABEL
// =============================================================
const statusText = document.querySelector("#status");
const eventId = new URLSearchParams(location.search).get("id");

function formatTime(iso) {
  return new Date(iso).toLocaleString("zh-TW", { dateStyle: "medium", timeStyle: "short" });
}

function setText(selector, text) {
  document.querySelector(selector).textContent = text;
}

// 我的簽到狀態：已簽到／可以簽到／還沒開放／已結束沒簽到
function renderMyCheckin(ev, status) {
  const box = document.querySelector("#my-checkin");
  const goBtn = document.querySelector("#go-checkin");

  if (ev.checked_in_at) {
    box.textContent = `✅ 已簽到\n時間：${formatTime(ev.checked_in_at)}\n距離活動地點：約 ${Math.round(ev.distance_m)} 公尺`;
    box.className = "checkin-message success";
  } else if (status === "ended") {
    box.textContent = "活動已結束，你沒有簽到紀錄";
    box.className = "checkin-message error";
  } else {
    // 跟後端一樣：開始前 30 分鐘開放簽到
    const opensAt = new Date(new Date(ev.start_time).getTime() - 30 * 60 * 1000);
    if (new Date() >= opensAt) {
      box.textContent = "尚未簽到，現在可以簽到了";
      box.className = "checkin-message info";
      goBtn.hidden = false;
    } else {
      box.textContent = `尚未開放簽到\n開放時間：${formatTime(opensAt)}`;
      box.className = "checkin-message info";
    }
  }
}

function render(ev) {
  const status = getStatus(ev);
  document.title = ev.name;
  setText("#ev-name", ev.name);
  const tag = document.querySelector("#ev-status");
  tag.textContent = STATUS_LABEL[status];
  tag.className = `status-tag status-${status}`;

  setText("#ev-start", formatTime(ev.start_time));
  setText("#ev-end", formatTime(ev.end_time));
  setText("#ev-location", ev.location_name || "（未填寫）");
  setText("#ev-description", ev.description || "（沒有說明）");
  renderMyCheckin(ev, status);
  renderPromo(document.querySelector("#promo"), document.querySelector("#promo-card"), ev);

  // Google Maps 導航：用經緯度當目的地
  document.querySelector("#nav-link").href =
    `https://www.google.com/maps/dir/?api=1&destination=${ev.latitude},${ev.longitude}`;

  // 只有還沒開始的活動可以退出（跟後端規則一樣）
  if (status === "upcoming" && !ev.checked_in_at) {
    document.querySelector("#leave-area").hidden = false;
    document.querySelector("#leave-btn").addEventListener("click", () => leave(ev));
  }

  statusText.hidden = true;
  document.querySelector("#event").hidden = false;

  // 地圖要在區塊顯示之後才建立，才量得到大小
  const center = [ev.latitude, ev.longitude];
  const map = L.map("map").setView(center, 17);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors",
  }).addTo(map);
  L.marker(center).addTo(map);
  if (ev.radius_m) L.circle(center, { radius: ev.radius_m }).addTo(map); // 不限距離就不畫範圍
}

async function leave(ev) {
  if (!confirm(`確定要退出「${ev.name}」嗎？`)) return;
  const res = await apiFetch(`../api/registrations/${encodeURIComponent(ev.id)}`, { method: "DELETE" });
  if (res.ok) {
    location.href = "./";
  } else {
    const body = await res.json().catch(() => ({}));
    alert(`退出失敗：${body.detail || res.status}`);
  }
}

async function loadEvent() {
  if (!eventId) {
    statusText.textContent = "網址缺少活動編號";
    return;
  }
  try {
    const res = await apiFetch(`../api/registrations/${encodeURIComponent(eventId)}`);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || `HTTP ${res.status}`);
    }
    render(await res.json());
  } catch (err) {
    statusText.textContent = `載入失敗：${err.message}`;
  }
}

initLiff("../")
  .then(loadEvent)
  .catch((err) => {
    statusText.textContent = `LINE 登入失敗：${err.message}`;
  });
