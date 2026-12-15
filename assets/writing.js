const chapterLinks = [...document.querySelectorAll(".chapters > a")];
const sections = chapterLinks.map(link => document.querySelector(link.hash));
const header = document.querySelector(".site-header");
const backLink = document.querySelector(".to-contents");
let lastChapter = -1;

function updateChapter() {
  const edge = header.getBoundingClientRect().bottom + 48;
  const current = sections.reduce((index, section, i) =>
    section.getBoundingClientRect().top <= edge ? i : index, 0);
  backLink.hidden = sections[0].getBoundingClientRect().top > edge;
  if (current === lastChapter) return;
  lastChapter = current;
  chapterLinks.forEach((link, i) => {
    if (i === current) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}
window.addEventListener("scroll", updateChapter, { passive: true });
window.addEventListener("resize", updateChapter);
updateChapter();

const form = document.querySelector("#checklist");
const boxes = [...form.querySelectorAll("input")];
const progress = form.querySelector("progress");
const output = form.querySelector("output");
const storageKey = "writing-checklist-115";
progress.max = boxes.length;

function updateProgress() {
  const checked = boxes.filter(box => box.checked).map(box => box.name);
  progress.value = checked.length;
  output.value = `已檢查 ${checked.length} / ${boxes.length} 項`;
  try {
    localStorage.setItem(storageKey, JSON.stringify(checked));
  } catch {
    document.querySelector("#check .lead").textContent = "瀏覽器無法儲存進度，請在離開本頁前完成檢查。";
  }
}

try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (Array.isArray(saved)) boxes.forEach(box => { box.checked = saved.includes(box.name); });
} catch {
  // Keep the form usable when storage is blocked or contains invalid data.
}
form.addEventListener("change", updateProgress);
// Native reset clears the checkboxes and the output after the event handler.
form.addEventListener("reset", () => setTimeout(updateProgress, 0));
form.querySelector(".progress-row").hidden = false;
updateProgress();
