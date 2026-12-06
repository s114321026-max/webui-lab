// =============================================================
// promo.js — 顯示主辦人自訂的宣傳內容：公告、連結、活動流程
// 用在參加者的活動詳細頁（my-event.html）
//
// 資安：所有文字都用 textContent，不用 innerHTML，主辦人寫 <script> 也只會顯示成文字；
//       連結再檢查一次 https://（後端已經擋過，這裡是第二道保險）
// =============================================================

function renderPromo(container, card, ev) {
  const links = (ev.links || []).filter((l) => /^https:\/\//i.test(l.url));
  const agenda = ev.agenda || [];
  const parts = [];

  // 1. 公告
  if (ev.announcement) {
    const box = document.createElement("div");
    box.className = "promo-announcement";
    const title = document.createElement("strong");
    title.textContent = "📢 公告";
    const text = document.createElement("p");
    text.textContent = ev.announcement;
    box.append(title, text);
    parts.push(box);
  }

  // 2. 連結：按鈕上顯示名稱，下面小字顯示網域，讓人點之前知道會去哪裡
  if (links.length) {
    const list = document.createElement("div");
    list.className = "promo-links";
    links.forEach((link) => {
      const a = document.createElement("a");
      a.className = "promo-link";
      a.href = link.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";

      const label = document.createElement("span");
      label.className = "promo-link-label";
      label.textContent = link.label;
      const domain = document.createElement("span");
      domain.className = "promo-link-domain";
      domain.textContent = new URL(link.url).hostname;

      a.append(label, domain);
      a.addEventListener("click", (e) => openLink(e, link.url));
      list.append(a);
    });
    parts.push(list);
  }

  // 3. 活動流程
  if (agenda.length) {
    const title = document.createElement("h3");
    title.className = "promo-subtitle";
    title.textContent = "活動流程";
    const ol = document.createElement("ol");
    ol.className = "promo-agenda";
    agenda.forEach((item) => {
      const li = document.createElement("li");
      const time = document.createElement("span");
      time.className = "agenda-time";
      time.textContent = item.time;
      const what = document.createElement("span");
      what.textContent = item.title;
      li.append(time, what);
      ol.append(li);
    });
    parts.push(title, ol);
  }

  container.replaceChildren(...parts);
  card.hidden = parts.length === 0; // 主辦人沒填任何宣傳內容，整張卡片就不顯示
}

// 在 LINE 裡打開外部連結：用 liff.openWindow，才不會把整個 LIFF 頁面換掉
function openLink(e, url) {
  try {
    if (typeof liff !== "undefined" && liff.isInClient()) {
      e.preventDefault();
      liff.openWindow({ url, external: false });
    }
  } catch (err) {
    // 測試帳號模式沒有初始化 LIFF：照一般連結開新分頁
  }
}
