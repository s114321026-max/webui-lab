// =============================================================
// checkin-qr.js — 主辦人的簽到 QR Code 頁：每 30 秒向後端拿新的簽到碼
// =============================================================
const eventId = new URLSearchParams(location.search).get("id");
const secondsText = document.querySelector("#qr-seconds");
const codeText = document.querySelector("#qr-code-text");
const qrStatus = document.querySelector("#qr-status");

let qr = null;          // QRCode 物件（第一次拿到 token 才建立）
let secondsLeft = 0;
let fixedQr = false;    // 主辦人選「固定不更換」時不用倒數

function showQrError(text) {
  qrStatus.textContent = text;
  qrStatus.hidden = false;
}

// 向後端拿目前的簽到碼，畫成 QR Code
async function refreshToken() {
  try {
    const res = await apiFetch(`../api/events/${encodeURIComponent(eventId)}/checkin-token`);
    if (!res.ok) throw new Error((await res.json()).detail || `HTTP ${res.status}`);
    const data = await res.json();

    if (!qr) {
      qr = new QRCode(document.querySelector("#qr-box"), { text: data.token, width: 320, height: 320 });
    } else {
      qr.makeCode(data.token);
    }
    codeText.textContent = `${data.code.slice(0, 3)} ${data.code.slice(3)}`; // 482913 → 482 913，比較好念
    fixedQr = data.period === 0;
    if (fixedQr) {
      document.querySelector("#qr-countdown").textContent = "固定 QR Code，不會更換";
      return;
    }
    secondsLeft = data.expires_in;
    qrStatus.hidden = true;
  } catch (err) {
    showQrError(`無法取得簽到碼：${err.message}`);
    secondsLeft = 5; // 5 秒後再試
  }
}

// 每秒倒數，到 0 就換新的
function tick() {
  if (fixedQr) return;
  secondsLeft -= 1;
  if (secondsLeft <= 0) {
    refreshToken();
  }
  secondsText.textContent = Math.max(secondsLeft, 0);
}

async function start() {
  if (!eventId) {
    showQrError("網址缺少活動編號");
    return;
  }
  document.querySelector("#back-link").href = `event-new.html?id=${eventId}`;

  // 顯示活動名稱
  const res = await apiFetch(`../api/events/${encodeURIComponent(eventId)}`);
  if (!res.ok) {
    document.querySelector("#qr-event-name").textContent = "找不到這個活動";
    return;
  }
  const ev = await res.json();
  document.querySelector("#qr-event-name").textContent = ev.name;
  document.title = `簽到：${ev.name}`;

  await refreshToken();
  secondsText.textContent = secondsLeft;
  setInterval(tick, 1000);
}

initLiff("../")
  .then(start)
  .catch((err) => showQrError(`LINE 登入失敗：${err.message}`));
