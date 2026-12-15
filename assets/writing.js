const chapterLinks = [...document.querySelectorAll(".chapters > a")];
const sections = chapterLinks.map(link => document.querySelector(link.hash));
const header = document.querySelector(".site-header");
const backLink = document.querySelector(".to-contents");
let lastChapter = -1;

function updateChapter() {
  const edge = header.getBoundingClientRect().bottom + 48;
  const current = sections.reduce((index, section, i) =>
    section.getBoundingClientRect().top <= edge ? i : index, 0);
  backLink.hidden = sections[1].getBoundingClientRect().top > edge;
  if (current === lastChapter) return;
  lastChapter = current;
  chapterLinks.forEach((link, i) => {
    if (i === current) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}
window.addEventListener("scroll", updateChapter, { passive: true });
window.addEventListener("resize", updateChapter);
const guide = document.body.dataset.guide;
const fields = makePractice(guide);
const form = document.querySelector("#checklist");
const boxes = [...form.querySelectorAll("input")];
const progress = form.querySelector("progress");
const output = form.querySelector("output");
const account = document.querySelector("#account");
const accountStatus = document.querySelector("#account-status");
const retry = document.querySelector("#retry");
const importButton = document.querySelector("#import-guest");
const noteStatus = [...document.querySelectorAll(".note-status")];
const clearGuest = document.createElement("button");
clearGuest.type = "button";
clearGuest.textContent = "清除本機進度";
document.querySelector(".account-line").append(clearGuest);
const guestKey = "guide-" + guide + "-115";
const host = "https://codinglu.tw";
const frame = document.createElement("iframe");
const onlineSite = location.origin === "https://high-school-essays.codinglu.tw";
frame.hidden = true;
frame.title = "CodingLu 會員連線";
progress.max = boxes.length;
form.querySelector(".progress-row").hidden = false;
const blank = () => ({ notes: fields.map(() => ""), reviewed: fields.map(() => false), checks: [] });
let guest = blank();
let session = "";
let revision = 0;
let name = "";
let pending = null;
let counter = 0;
let dirty = false;
let ready = false;
let blocked = false;
let debounce, timeout, initialTimeout;

function tell(text, warning = false) {
  for (const status of [accountStatus, ...noteStatus]) {
    status.textContent = text;
    status.classList.toggle("sync-warning", warning);
  }
}
function snapshot() {
  return {
    notes: fields.map(f => f.note.value),
    reviewed: fields.map(f => f.reviewed.checked),
    checks: boxes.filter(box => box.checked).map(box => box.name),
  };
}
function filled(data) {
  return data.notes.some(Boolean) || data.reviewed.some(Boolean) || data.checks.length > 0;
}
function valid(data) {
  return Array.isArray(data?.notes) && data.notes.length === fields.length &&
    data.notes.every(n => typeof n === "string" && n.length <= 4000) &&
    Array.isArray(data.reviewed) && data.reviewed.length === fields.length &&
    data.reviewed.every(v => typeof v === "boolean") && Array.isArray(data.checks);
}
function update() {
  const data = snapshot();
  clearGuest.hidden = Boolean(session) || !filled(data);
  progress.value = data.checks.length;
  output.value = `已檢查 ${progress.value} / ${boxes.length} 項`;
  fields.forEach(({ link, size }, i) => {
    link.classList.toggle("reviewed", data.reviewed[i]);
    size.textContent = data.notes[i].length + " / 4000";
  });
  document.querySelector("#reviewed-count").textContent =
    `已自查 ${data.reviewed.filter(Boolean).length} / ${fields.length} 章`;
}
function show(data) {
  fields.forEach(({ note, reviewed }, i) => {
    note.value = data.notes[i];
    reviewed.checked = data.reviewed[i];
  });
  boxes.forEach(box => { box.checked = data.checks.includes(box.name); });
  update();
}
function lock(value) {
  for (const input of document.querySelectorAll("#checklist input, #checklist button, .chapter-notes textarea, .chapter-notes input")) {
    input.disabled = value;
  }
}
function edit() {
  update();
  if (!session) {
    guest = snapshot();
    try {
      localStorage.setItem(guestKey, JSON.stringify(guest));
      tell("已儲存在此瀏覽器");
    } catch {
      tell("瀏覽器無法儲存，離開前請下載筆記", true);
    }
    return;
  }
  dirty = true;
  if (blocked) return;
  tell(name + " · 尚未同步");
  clearTimeout(debounce);
  debounce = setTimeout(save, 650);
}
function fail(conflict = false) {
  clearTimeout(initialTimeout);
  clearTimeout(timeout);
  pending = null;
  if (!session) {
    show(guest);
    lock(false);
  }
  blocked = conflict;
  retry.hidden = false;
  retry.textContent = conflict ? "載入雲端新版" : "重新連線";
  if (conflict) tell("另一分頁或裝置已有新版。此處尚未存入，請先下載筆記再載入新版。", true);
  else tell(session ? "無法同步。請重試，離開前請下載未儲存的筆記。" : "無法連上會員服務，目前使用本機筆記", true);
}
function request(type) {
  if (!session || pending) return;
  const message = { channel: "writing-1", session, id: ++counter, type, guide, revision };
  if (type === "save") message.data = snapshot();
  pending = message;
  timeout = setTimeout(fail, 20000);
  retry.hidden = true;
  frame.contentWindow.postMessage(message, host);
}
function save() {
  if (dirty && ready && !pending && !blocked && session) {
    tell(name + " · 儲存中…");
    request("save");
  }
}
function changeSession(next, display) {
  clearTimeout(initialTimeout);
  clearTimeout(timeout);
  clearTimeout(debounce);
  pending = null;
  blocked = dirty = ready = false;
  session = next;
  name = display || "CodingLu 會員";
  importButton.hidden = retry.hidden = true;
  account.textContent = session ? "會員中心 ↗" : "登入 CodingLu ↗";
  lock(Boolean(session));
  show(session ? blank() : guest);
  if (session) {
    tell(name + " · 正在載入…");
    request("load");
  } else tell("訪客 · 使用本機筆記");
}
function connect() {
  clearTimeout(initialTimeout);
  lock(true);
  retry.hidden = true;
  clearGuest.hidden = true;
  tell("正在確認 CodingLu 登入狀態…");
  initialTimeout = setTimeout(fail, 12000);
  frame.src = host + "/writing-session.html";
  if (!frame.isConnected) document.body.append(frame);
}
window.addEventListener("message", event => {
  const m = event.data;
  if (event.origin !== host || event.source !== frame.contentWindow || m?.channel !== "writing-1") return;
  if (m.type === "session") return changeSession(m.session, m.name);
  if (m.type === "error") return fail();
  if (m.type !== "result" || !pending || m.session !== session || m.id !== pending.id) return;
  clearTimeout(timeout);
  if (m.status !== 200 || !Number.isSafeInteger(m.revision)) return fail(m.status === 409);
  const completed = pending;
  pending = null;
  revision = m.revision;
  if (completed.type === "load") {
    if (m.data !== null && !valid(m.data)) return fail();
    show(m.data || blank());
    ready = true;
    lock(false);
    importButton.hidden = !filled(guest);
  } else {
    dirty = JSON.stringify(snapshot()) !== JSON.stringify(completed.data);
    if (dirty) return save();
  }
  tell(name + (completed.type === "load" ? " · 已連線至個人帳號" : " · 已存到個人帳號"));
});

clearGuest.onclick = () => {
  if (session || !confirm("確定清除這份指南在此瀏覽器的訪客筆記和勾選？帳號資料不受影響。")) return;
  try {
    if (guide === "essay") localStorage.removeItem("writing-checklist-115");
    localStorage.removeItem(guestKey);
    guest = blank();
    show(guest);
    tell("已清除此指南的本機進度");
  } catch { tell("無法清除資料，請檢查瀏覽器的儲存設定", true); }
};
retry.onclick = () => {
  if (!session) return connect();
  if (blocked) {
    if (confirm("載入雲端新版會取代目前未儲存的變更。已備份筆記並確定繼續？")) changeSession(session, name);
  } else if (ready) save();
  else request("load");
};
importButton.onclick = () => {
  if (!session || !ready || blocked || !confirm("確認這台裝置的訪客筆記屬於你？將合併勾選進度，只填入空白章節，原有帳號筆記會保留。")) return;
  const data = snapshot();
  data.notes = data.notes.map((n, i) => n || guest.notes[i]);
  data.reviewed = data.reviewed.map((v, i) => v || guest.reviewed[i]);
  data.checks = [...new Set([...data.checks, ...guest.checks])];
  show(data);
  edit();
  save();
};
document.querySelector("#download-notes").onclick = () => {
  const lines = fields.map(({ link, note, reviewed }) =>
    (reviewed.checked ? "☑ " : "☐ ") + link.textContent + "\n" + note.value);
  lines.push("投稿檢查", ...boxes.map(b => (b.checked ? "☑ " : "☐ ") + b.parentElement.textContent));
  const url = URL.createObjectURL(new Blob(["\uFEFF", lines.join("\r\n\r\n")], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = (guide === "essay" ? "小論文" : "閱讀心得") + "寫作筆記.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
};
try {
  const saved = JSON.parse(localStorage.getItem(guestKey));
  if (valid(saved)) guest = saved;
  else if (guide === "essay") {
    const legacy = JSON.parse(localStorage.getItem("writing-checklist-115"));
    if (Array.isArray(legacy)) guest.checks = legacy;
  }
} catch { /* Users may disable browser storage. Keep editing available. */ }
show(onlineSite ? blank() : guest);
fields.forEach(({ note, reviewed }) => {
  note.addEventListener("input", edit);
  note.addEventListener("blur", save);
  reviewed.addEventListener("change", edit);
});
form.addEventListener("change", edit);
form.addEventListener("reset", event => {
  event.preventDefault();
  boxes.forEach(b => { b.checked = false; });
  edit();
});
window.addEventListener("beforeunload", event => {
  if (dirty) { save(); event.preventDefault(); event.returnValue = true; }
});
document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
if (onlineSite) connect();
else tell("訪客 · 使用本機筆記");
updateChapter();
