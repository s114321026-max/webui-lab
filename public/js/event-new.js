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
  const radius = Number(form.radius_m.value) || 0; // 空白（不限距離）就不畫範圍圓圈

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
    radius_m: Number(fd.get("radius_m")) || 0, // 空白 → 0（不限距離）
    qr_period: getQrPeriod(),
    max_participants: Number(fd.get("max_participants")) || 0, // 空白 → 0（不限制）
    announcement: (fd.get("announcement") || "").trim(),
    links: linksEditor.get(),
    agenda: agendaEditor.get(),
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
      message.textContent = `✅ 已儲存（${new Date().toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" })}）`;
      document.title = body.name;
      if (typeof setManageLimit === "function") setManageLimit(body.max_participants); // 名單的「x / 上限」跟著更新
      return; // 編輯完留在這一頁，可以繼續改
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

// ===== 宣傳內容：連結、活動流程（可以新增／刪除的列） =====
// fields 決定每一列有哪些輸入框，例如連結是「名稱＋網址」、流程是「時間＋內容」
function makeRowEditor(editorId, fields) {
  const editor = form.querySelector(`#${editorId}`);
  const rows = editor.querySelector(".rows");
  const addBtn = editor.querySelector(".btn-add-row");
  const max = Number(editor.dataset.max);

  function updateAddButton() {
    addBtn.disabled = rows.children.length >= max; // 到上限就不能再加
  }

  function addRow(values = {}) {
    if (rows.children.length >= max) return;
    const row = document.createElement("div");
    row.className = "editor-row";

    fields.forEach((f) => {
      const input = document.createElement("input");
      input.dataset.key = f.key;           // 不設 name，避免混進 FormData
      input.type = f.type || "text";
      input.placeholder = f.placeholder;
      input.maxLength = f.maxLength;
      input.value = values[f.key] ?? "";
      if (f.className) input.className = f.className;
      row.append(input);
    });

    const del = document.createElement("button");
    del.type = "button";
    del.className = "btn-del-row";
    del.textContent = "✕";
    del.setAttribute("aria-label", "刪除這一列");
    del.addEventListener("click", () => {
      row.remove();
      updateAddButton();
    });
    row.append(del);

    rows.append(row);
    updateAddButton();
  }

  addBtn.addEventListener("click", () => addRow());

  return {
    // 讀出所有列；整列都空白的直接略過
    get() {
      return [...rows.children]
        .map((row) => Object.fromEntries(
          [...row.querySelectorAll("input")].map((i) => [i.dataset.key, i.value.trim()]),
        ))
        .filter((item) => Object.values(item).some((v) => v));
    },
    // 編輯時載入原本的資料
    set(list) {
      rows.replaceChildren();
      list.forEach((item) => addRow(item));
      updateAddButton();
    },
  };
}

const linksEditor = makeRowEditor("links-editor", [
  { key: "label", placeholder: "名稱，例如：加入官方帳號", maxLength: 30 },
  { key: "url", placeholder: "https://…", maxLength: 300, type: "url" },
]);
const agendaEditor = makeRowEditor("agenda-editor", [
  { key: "time", placeholder: "14:00", maxLength: 20, className: "input-time" },
  { key: "title", placeholder: "內容，例如：開場致詞", maxLength: 50 },
]);
// 新增完活動、表單清空時，連結和流程也一起清空
form.addEventListener("reset", () => setTimeout(() => {
  linksEditor.set([]);
  agendaEditor.set([]);
}));

// ===== QR Code 更新秒數：常用選項＋自訂 =====
const QR_PRESETS = ["0", "15", "30", "60"];
const qrCustomLabel = form.querySelector(".qr-custom");

// 選「自訂秒數…」才顯示輸入框
function toggleQrCustom() {
  const isCustom = form.qr_period.value === "custom";
  qrCustomLabel.hidden = !isCustom;
  form.qr_custom.required = isCustom;
}
form.qr_period.addEventListener("change", toggleQrCustom);
form.addEventListener("reset", () => setTimeout(toggleQrCustom)); // 表單清空後也要同步

// 送出時：選項就用選項的值，自訂就用輸入的值
function getQrPeriod() {
  return form.qr_period.value === "custom" ? Number(form.qr_custom.value) : Number(form.qr_period.value);
}

// 編輯時：秒數是常用選項就選它，不是就切到「自訂」並填入
function setQrPeriod(seconds) {
  const value = String(seconds);
  if (QR_PRESETS.includes(value)) {
    form.qr_period.value = value;
  } else {
    form.qr_period.value = "custom";
    form.qr_custom.value = value;
  }
  toggleQrCustom();
}

// ===== 編輯模式：載入原本的活動資料 =====
async function loadForEdit() {
  if (!editId) return;

  document.title = "編輯活動";
  document.querySelector("h1").textContent = "編輯活動";
  document.querySelector(".form-actions a").textContent = "回到首頁"; // 編輯時「取消」改成比較準確的說法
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
    form.radius_m.value = ev.radius_m || ""; // 0（不限距離）顯示成空白；要在 setLocation 之前，圓圈才會用對的半徑
    setQrPeriod(ev.qr_period);
    form.max_participants.value = ev.max_participants || ""; // 0（不限制）顯示成空白
    form.announcement.value = ev.announcement ?? "";
    linksEditor.set(ev.links ?? []);
    agendaEditor.set(ev.agenda ?? []);

    setLocation(ev.latitude, ev.longitude, "目前的活動地點");
    map.setView([ev.latitude, ev.longitude], 17);

    document.title = ev.name;
    if (typeof renderManage === "function") renderManage(ev); // 邀請碼、QR Code、報名名單
  } catch (err) {
    message.textContent = `載入活動失敗：${err.message}`;
  }
}

// event-new.js 有兩個地方在用：
// - 主頁面的「新增活動」：app.js 已經登入過了，這裡不用再登入
// - 單獨打開的編輯頁：要先登入，再載入活動資料
if (typeof loadMe === "undefined") {
  initLiff()
    .then(loadForEdit)
    .catch((err) => alert(`LINE 登入失敗：${err.message}`));
}