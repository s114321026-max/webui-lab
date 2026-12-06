// =============================================================
// event-manage.js — 編輯活動頁的「管理」部分（只在 ?id= 編輯既有活動時出現）
//   上方：邀請碼＋複製、顯示簽到 QR Code
//   下方：報名名單＋移除參加者
// 由 event-new.js 載入活動後呼叫 renderManage(ev)
// 這頁有 <base href="../">，所以 API 路徑寫 api/...、頁面路徑寫 app/...
// =============================================================

let manageEventId = null;
let manageLimit = 0;       // 報名人數上限，0 = 不限制
let manageRegCount = 0;

// 名單標題的人數：有上限就顯示「12 / 30 人（已滿）」
function updateRegCount() {
  const full = manageLimit && manageRegCount >= manageLimit;
  document.querySelector("#reg-count").textContent = manageLimit
    ? `${manageRegCount} / ${manageLimit} 人${full ? "（已滿）" : ""}`
    : `${manageRegCount} 人`;
}

function setManageLimit(limit) {
  manageLimit = limit || 0;
  updateRegCount();
}

function renderManage(ev) {
  manageEventId = ev.id;
  manageLimit = ev.max_participants || 0;

  // 1. 邀請碼、QR Code
  document.querySelector("#manage-top").hidden = false;
  document.querySelector("#ev-code").textContent = ev.invite_code;
  document.querySelector("#qr-link").href = `app/checkin-qr.html?id=${ev.id}`;
  document.querySelector("#copy-code").onclick = async (e) => {
    try {
      await navigator.clipboard.writeText(ev.invite_code);
      e.target.textContent = "已複製";
    } catch {
      e.target.textContent = "複製失敗，請手動複製";
    }
  };

  // 2. 報名名單
  document.querySelector("#manage-registrations").hidden = false;
  document.querySelector("#export-csv").onclick = exportCsv;
  loadRegistrations();

  // 3. 發送公告
  document.querySelector("#manage-broadcast").hidden = false;
  document.querySelector("#broadcast-form").onsubmit = sendBroadcast;
}

// 發公告：前端只送文字，收件人由後端依報名名單決定
async function sendBroadcast(e) {
  e.preventDefault();
  const form = e.target;
  const msg = document.querySelector("#broadcast-message");
  const text = form.text.value.trim();
  if (!text) return;
  if (!confirm(`要發給 ${manageRegCount} 位報名者嗎？會用掉 ${manageRegCount} 則免費額度。`)) return;

  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true;
  msg.textContent = "發送中…";
  try {
    const res = await apiFetch(`api/events/${encodeURIComponent(manageEventId)}/broadcast`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
    msg.textContent = `已發送給 ${data.sent} 人`;
    form.reset();
  } catch (err) {
    msg.textContent = `發送失敗：${err.message}`;
  } finally {
    btn.disabled = false;
  }
}

// 匯出出席紀錄 CSV
// 不能直接用 <a href> 下載：那樣不會帶身分標頭（LINE Token／測試帳號），後端會回 401
// 所以用 apiFetch 拿到檔案內容，再在瀏覽器裡產生下載
async function exportCsv(e) {
  const btn = e.currentTarget;
  const original = btn.textContent;
  btn.disabled = true;
  btn.textContent = "匯出中…";
  try {
    const res = await apiFetch(`api/events/${encodeURIComponent(manageEventId)}/checkins?format=csv`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || `HTTP ${res.status}`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `checkins-${manageEventId}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    btn.textContent = original;
  } catch (err) {
    btn.textContent = `匯出失敗：${err.message}`;
  } finally {
    btn.disabled = false;
  }
}

function formatRegTime(iso) {
  return new Date(iso).toLocaleString("zh-TW", { dateStyle: "medium", timeStyle: "short" });
}

async function loadRegistrations() {
  const regStatus = document.querySelector("#reg-status");
  try {
    const res = await apiFetch(`api/events/${encodeURIComponent(manageEventId)}/registrations`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || `HTTP ${res.status}`);
    renderRegistrations(await res.json());
  } catch (err) {
    regStatus.textContent = `名單載入失敗：${err.message}`;
    regStatus.hidden = false;
  }
}

function renderRegistrations(list) {
  const regStatus = document.querySelector("#reg-status");
  const table = document.querySelector("#reg-table");
  const body = document.querySelector("#reg-body");

  manageRegCount = list.length;
  updateRegCount();
  if (list.length === 0) {
    regStatus.textContent = "目前還沒有人報名";
    regStatus.hidden = false;
    table.hidden = true;
    return;
  }

  body.replaceChildren();
  list.forEach((reg, i) => {
    const tr = document.createElement("tr");
    [i + 1, reg.display_name || reg.user_id, formatRegTime(reg.created_at)].forEach((value) => {
      const td = document.createElement("td");
      td.textContent = value;
      tr.appendChild(td);
    });

    // 最後一欄：移除按鈕
    const actionTd = document.createElement("td");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-remove";
    btn.textContent = "移除";
    btn.addEventListener("click", () => removeRegistration(reg, btn));
    actionTd.appendChild(btn);
    tr.appendChild(actionTd);

    body.appendChild(tr);
  });
  regStatus.hidden = true;
  table.hidden = false;
}

async function removeRegistration(reg, btn) {
  const name = reg.display_name || reg.user_id;
  if (!confirm(`確定要把「${name}」從這個活動移除嗎？`)) return;

  btn.disabled = true;
  try {
    const res = await apiFetch(
      `api/events/${encodeURIComponent(manageEventId)}/registrations/${encodeURIComponent(reg.user_id)}`,
      { method: "DELETE" },
    );
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || `HTTP ${res.status}`);
    loadRegistrations();
  } catch (err) {
    alert(`移除失敗：${err.message}`);
    btn.disabled = false;
  }
}
