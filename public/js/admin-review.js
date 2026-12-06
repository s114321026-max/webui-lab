// =============================================================
// admin-review.js — 系統管理員「主辦人管理」
//   上半：輸入 LINE User ID 新增主辦人
//   下半：目前的主辦人（取消資格）
// 用到的 API：GET /api/admin/users、PUT /api/admin/users/{id}/role
// 一般使用者沒有申請入口，主辦人只能由這裡新增
// =============================================================

const addOrganizerForm = document.querySelector("#add-organizer-form");
const addOrganizerMessage = document.querySelector("#add-organizer-message");

async function loadAdminUsers() {
  const box = document.querySelector("#admin-organizers");
  if (!box) return;

  try {
    const res = await apiFetch("api/admin/users");
    if (!res.ok) throw new Error((await res.json()).detail || `HTTP ${res.status}`);
    const users = await res.json();

    document.querySelector("#admin-organizer-count").textContent = `${users.length} 人`;
    box.replaceChildren(...(users.length ? users.map(renderOrganizerRow) : [emptyText("還沒有主辦人")]));
  } catch (err) {
    box.replaceChildren(emptyText(`讀取失敗：${err.message}`));
  }
}

function emptyText(text) {
  const p = document.createElement("p");
  p.className = "empty-text";
  p.textContent = text;
  return p;
}

function renderOrganizerRow(user) {
  const row = document.createElement("div");
  row.className = "review-row";

  const info = document.createElement("div");
  info.className = "review-info";
  const name = document.createElement("strong");
  name.textContent = user.display_name || user.user_id;
  const detail = document.createElement("p");
  detail.textContent = `${user.role === "admin" ? "系統管理員" : "主辦人"}・建立了 ${user.event_count} 個活動`;
  const id = document.createElement("p");
  id.className = "review-id";
  id.textContent = user.user_id;
  info.append(name, detail, id);

  const actions = document.createElement("div");
  actions.className = "review-actions";
  if (user.role !== "admin") { // 系統管理員不能在這裡被取消
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn-remove";
    btn.textContent = "取消主辦人";
    btn.addEventListener("click", () => removeOrganizer(user, btn));
    actions.append(btn);
  }

  row.append(info, actions);
  return row;
}

// 共用：改角色
async function putRole(userId, role) {
  const res = await apiFetch(`api/admin/users/${encodeURIComponent(userId)}/role`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.detail || `HTTP ${res.status}`);
  return body;
}

function showAddMessage(text, type) {
  addOrganizerMessage.textContent = text;
  addOrganizerMessage.className = `checkin-message ${type}`;
  addOrganizerMessage.hidden = false;
}

// 新增主辦人
addOrganizerForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const userId = addOrganizerForm.user_id.value.trim();
  const button = addOrganizerForm.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const user = await putRole(userId, "organizer");
    showAddMessage(`✅ 已將「${user.display_name}」設為主辦人，對方重新打開系統就會看到主辦人功能`, "success");
    addOrganizerForm.reset();
    loadAdminUsers();
  } catch (err) {
    showAddMessage(`❌ ${err.message}`, "error");
  } finally {
    button.disabled = false;
  }
});

// 取消主辦人
async function removeOrganizer(user, button) {
  const ok = confirm(
    `取消「${user.display_name}」的主辦人資格？\n他建立的 ${user.event_count} 個活動會保留，但他將無法再管理這些活動。`,
  );
  if (!ok) return;
  button.disabled = true;
  try {
    await putRole(user.user_id, "user");
    loadAdminUsers();
  } catch (err) {
    alert(`操作失敗：${err.message}`);
    button.disabled = false;
  }
}
