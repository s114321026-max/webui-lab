// =============================================================
// event-utils.js — 活動列表共用工具（主辦人「活動管理」、參加者「我的活動」都會用）
// 負責：判斷活動狀態、排序、把「已結束」的活動分開放
// =============================================================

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

  // 預設：依狀態，同狀態再依時間（已結束的活動：最近結束的在前）
  return list.sort((a, b) => {
    const diff = STATUS_ORDER[getStatus(a)] - STATUS_ORDER[getStatus(b)];
    if (diff !== 0) return diff;
    return getStatus(a) === "ended" ? start(b) - start(a) : start(a) - start(b);
  });
}

// 把活動分成「進行中＋未開始」和「已結束」兩區顯示
// renderCard：產生一張卡片的函式（主辦人、參加者的卡片長得不一樣，所以由外面傳進來）
function renderEventSections(container, items, mode, renderCard) {
  const sorted = sortEvents(items, mode);
  const active = sorted.filter((x) => getStatus(x) !== "ended");
  const ended = sorted.filter((x) => getStatus(x) === "ended");

  // 區塊 1：進行中、未開始
  const activeGrid = document.createElement("div");
  activeGrid.className = "card-grid";
  if (active.length === 0) {
    const p = document.createElement("p");
    p.className = "empty-text";
    p.textContent = "目前沒有進行中或即將開始的活動";
    activeGrid.append(p);
  } else {
    activeGrid.append(...active.map(renderCard));
  }

  const parts = [activeGrid];

  // 區塊 2：已結束（可以展開／收合，預設收合）
  if (ended.length > 0) {
    const details = document.createElement("details");
    details.className = "ended-section";
    const summary = document.createElement("summary");
    summary.textContent = `已結束的活動（${ended.length}）`;
    const endedGrid = document.createElement("div");
    endedGrid.className = "card-grid";
    endedGrid.append(...ended.map(renderCard));
    details.append(summary, endedGrid);
    parts.push(details);
  }

  container.replaceChildren(...parts);
}
