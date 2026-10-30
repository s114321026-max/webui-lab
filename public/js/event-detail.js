const statusText = document.querySelector("#status");
const eventBox = document.querySelector("#event");

// 從網址 ?id=2 取出活動編號
const id = new URLSearchParams(location.search).get("id");

function formatTime(iso) {
  return new Date(iso).toLocaleString("zh-TW", { dateStyle: "medium", timeStyle: "short" });
}

function setText(selector, text) {
  document.querySelector(selector).textContent = text;
}

function render(ev) {
  document.title = ev.name;
  setText("#ev-name", ev.name);
  document.querySelector("#edit-link").href = `event-new.html?id=${ev.id}`;
  setText("#ev-start", formatTime(ev.start_time));
  setText("#ev-end", formatTime(ev.end_time));
  setText("#ev-location", ev.location_name || "（未填寫）");
  setText("#ev-description", ev.description || "（未填寫）");
  setText("#ev-radius", `${ev.radius_m} 公尺`);
  setText("#ev-code", ev.invite_code);
  document.querySelector("#copy-code").addEventListener("click", async (e) => {
    try {
      await navigator.clipboard.writeText(ev.invite_code);
      e.target.textContent = "已複製";
    } catch {
      e.target.textContent = "複製失敗，請手動複製";
    }
  });

  // 先顯示區塊，再建立地圖（地圖放在隱藏的區塊裡會量不到大小）
  statusText.hidden = true;
  eventBox.hidden = false;

  const center = [ev.latitude, ev.longitude];
  const map = L.map("map").setView(center, 17);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors",
  }).addTo(map);
  L.marker(center).addTo(map);
  L.circle(center, { radius: ev.radius_m }).addTo(map);
}

async function loadEvent() {
  if (!id) {
    statusText.textContent = "網址缺少活動編號";
    return;
  }
  try {
    const res = await apiFetch(`../api/events/${encodeURIComponent(id)}`);
    if (res.status === 404) {
      statusText.textContent = "找不到這個活動";
      return;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    render(await res.json());
  } catch (err) {
    statusText.textContent = `載入失敗：${err.message}`;
  }
}

loadEvent();