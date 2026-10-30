const form = document.querySelector("#event-form");
const message = document.querySelector("#message");
const locationStatus = document.querySelector("#location-status");
// 網址有 ?id= 就是編輯模式，沒有就是新增模式
const editId = new URLSearchParams(location.search).get("id");

// ===== 地圖 =====
const DEFAULT_CENTER = [23.9516, 120.9289]; // 預設顯示暨大附近
const map = L.map("map").setView(DEFAULT_CENTER, 16);

L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: "&copy; OpenStreetMap contributors",
}).addTo(map);

let marker = null; // 活動地點標記
let circle = null; // 簽到範圍圓圈

// 設定活動地點：更新隱藏欄位、標記、圓圈
function setLocation(lat, lng, note) {
  form.latitude.value = lat.toFixed(6);
  form.longitude.value = lng.toFixed(6);
  const radius = Number(form.radius_m.value) || 100;

  if (!marker) {
    marker = L.marker([lat, lng], { draggable: true }).addTo(map);
    circle = L.circle([lat, lng], { radius }).addTo(map);
    marker.on("dragend", () => {
      const p = marker.getLatLng();
      setLocation(p.lat, p.lng, "已拖曳調整地點");
    });
  } else {
    marker.setLatLng([lat, lng]);
    circle.setLatLng([lat, lng]);
  }

  locationStatus.textContent = `${note}（${lat.toFixed(5)}, ${lng.toFixed(5)}）`;
}

// 點地圖 → 放標記
map.on("click", (e) => {
  setLocation(e.latlng.lat, e.latlng.lng, "已在地圖上選擇地點");
});

// 改半徑 → 圓圈跟著變大變小
form.radius_m.addEventListener("input", () => {
  if (circle) circle.setRadius(Number(form.radius_m.value) || 0);
});

// ===== 使用目前位置 =====
document.querySelector("#use-location").addEventListener("click", () => {
  if (!navigator.geolocation) {
    locationStatus.textContent = "這個瀏覽器不支援定位";
    return;
  }
  locationStatus.textContent = "定位中…";
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude, accuracy } = pos.coords;
      setLocation(latitude, longitude, `已使用目前位置，誤差約 ${Math.round(accuracy)} 公尺`);
      map.setView([latitude, longitude], 17);
    },
    () => {
      locationStatus.textContent = "無法取得位置，請確認已允許定位權限";
    },
    { enableHighAccuracy: true }
  );
});

// ===== 送出表單 =====
form.addEventListener("submit", async (e) => {
  e.preventDefault(); // 不讓瀏覽器用傳統方式送出（會換頁）

  // hidden 欄位不會被 required 檢查，所以要自己擋
  if (!form.latitude.value) {
    message.textContent = "請先在地圖上選擇活動地點";
    return;
  }

  const fd = new FormData(form);
  const data = {
    name: fd.get("name").trim(),
    location_name: fd.get("location_name").trim(),
    description: fd.get("description").trim(),
    start_time: fd.get("start_time"),
    end_time: fd.get("end_time"),
    latitude: Number(fd.get("latitude")),
    longitude: Number(fd.get("longitude")),
    radius_m: Number(fd.get("radius_m")),
  };

  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  message.textContent = "送出中…";

  try {
    const res = await apiFetch(editId ? `api/events/${encodeURIComponent(editId)}` : "api/events", {
      method: editId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const body = await res.json();

    if (!res.ok) {
      const detail = Array.isArray(body.detail)
        ? body.detail.map((d) => d.msg).join("、")
        : body.detail;
      throw new Error(detail);
    }

    if (editId) {
     location.href = `admin/event.html?id=${body.id}`; // 編輯完直接回詳細頁
      return;
    }
    message.textContent = `已建立活動「${body.name}」（編號 ${body.id}）`;
    form.reset();
    if (circle) circle.setRadius(Number(form.radius_m.value)); // 半徑恢復預設後，圓圈也同步
        
    if (typeof loadDashboardCards === "function") loadDashboardCards();// 在後台裡新增時，順便更新「活動管理」的卡片
  } catch (err) {
    message.textContent = `建立失敗：${err.message}`;
  } finally {
    button.disabled = false;
  }
});

// ===== 編輯模式：載入原本的活動資料 =====
async function loadForEdit() {
  if (!editId) return;

  document.title = "編輯活動";
  document.querySelector("h1").textContent = "編輯活動";
  form.querySelector('button[type="submit"]').textContent = "儲存變更";

  try {
    const res = await apiFetch(`api/events/${encodeURIComponent(editId)}`);
    if (!res.ok) throw new Error(res.status === 404 ? "找不到這個活動" : `HTTP ${res.status}`);
    const ev = await res.json();

    form.elements["name"].value = ev.name;
    form.location_name.value = ev.location_name;
    form.description.value = ev.description;
    form.start_time.value = ev.start_time.slice(0, 16);
    form.end_time.value = ev.end_time.slice(0, 16);
    form.radius_m.value = ev.radius_m; // 要在 setLocation 之前，圓圈才會用對的半徑

    setLocation(ev.latitude, ev.longitude, "目前的活動地點");
    map.setView([ev.latitude, ev.longitude], 17);
  } catch (err) {
    message.textContent = `載入活動失敗：${err.message}`;
  }
}

loadForEdit();