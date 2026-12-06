// =============================================================
// checkin.js — 參加者「現場簽到」：掃 QR Code → 取得 GPS → 送給後端驗證
// =============================================================
const checkinMessage = document.querySelector("#checkin-message");
const checkinScanBtn = document.querySelector("#checkin-scan");
const checkinForm = document.querySelector("#checkin-form");

function showCheckinMessage(text, type) {
  checkinMessage.textContent = text;
  checkinMessage.className = `checkin-message ${type}`; // info / success / error
  checkinMessage.hidden = false;
}

// 取得目前位置（包成 Promise，才能用 await）
function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("這個瀏覽器不支援定位"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(pos.coords),
      (err) => {
        const reasons = {
          1: "沒有定位權限，請允許 LINE 使用位置資訊後再試一次",
          2: "目前無法取得位置，請到空曠處或開啟 GPS 後再試",
          3: "定位逾時，請再試一次",
        };
        reject(new Error(reasons[err.code] || "定位失敗"));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  });
}

// 拿到簽到碼之後的共同流程；payload 是 { token } 或 { code }
async function submitCheckin(payload) {
  try {
    showCheckinMessage("📍 正在確認你的位置…", "info");
    const coords = await getPosition();

    showCheckinMessage("簽到中…", "info");
    const res = await apiFetch("api/checkins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        latitude: coords.latitude,
        longitude: coords.longitude,
      }),
    });
    const body = await res.json();
    if (!res.ok) {
      throw new Error(Array.isArray(body.detail) ? "簽到碼格式不正確" : body.detail);
    }

    const time = new Date(body.checked_in_at).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" });
    showCheckinMessage(
      `✅ 簽到成功！\n活動：${body.event_name}\n時間：${time}\n距離活動地點：約 ${Math.round(body.distance_m)} 公尺`,
      "success",
    );
    checkinForm.reset();
  } catch (err) {
    showCheckinMessage(`❌ ${err.message}`, "error");
  }
}

// 方法 1：用 LINE 內建的掃描器（只有在 LINE App 裡打開時能用）
checkinScanBtn.addEventListener("click", async () => {
  let canScan = false;
  try {
    canScan = typeof liff !== "undefined" && liff.isInClient() && liff.isApiAvailable("scanCodeV2");
  } catch (e) {
    canScan = false; // 測試帳號模式沒有初始化 LIFF
  }
  if (!canScan) {
    showCheckinMessage("這裡無法使用相機掃描（要在手機的 LINE 裡打開），請用下方的「手動輸入簽到碼」。", "info");
    checkinForm.closest("details").open = true;
    return;
  }

  try {
    const result = await liff.scanCodeV2();
    if (!result.value) return; // 使用者按了取消
    await submitCheckin({ token: result.value });
  } catch (err) {
    showCheckinMessage(`❌ 掃描失敗：${err.message}`, "error");
  }
});

// 方法 2：手動輸入（電腦測試、或相機無法使用時）
checkinForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const button = checkinForm.querySelector('button[type="submit"]');
  button.disabled = true;
  await submitCheckin({ code: checkinForm.code.value });
  button.disabled = false;
});
