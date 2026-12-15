// Tabs, the 日常清单 Excel buttons, and start-up. Loaded last: everything else is defined by now.
"use strict";

// ---------- tabs and buttons ----------
const PAGE_V = (document.currentScript && document.currentScript.src.match(/\?v=[^&]+/) || [""])[0];
function tab(name) {
  document.body.dataset.tab = name;
  try { localStorage.setItem("journal-tab", name); } catch (e) {}
  if (name === "todo") renderTodo();
  if (name === "eval") renderEval();
  const erpFrame = document.getElementById("erpFrame");
  if (name === "erp" && !erpFrame.src) erpFrame.src = "erp.html" + PAGE_V;
  const sizesFrame = document.getElementById("sizesFrame");
  if (name === "sizes" && !sizesFrame.src) sizesFrame.src = "sizes.html" + PAGE_V;
}
document.getElementById("tabJournal").addEventListener("click", () => { tab("journal"); render(); });
document.getElementById("tabTodo").addEventListener("click", () => tab("todo"));
document.getElementById("xlsxOut").addEventListener("click", () => downloadXlsx().catch(e => toast("下载失败：" + e.message)));
document.getElementById("xlsxIn").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    const r = await importXlsx(f), td = TD();
    const open = r.items.filter(x => status(x) !== "OK").length;
    if (!confirm(`读到 ${r.items.length} 条记录（未结 ${open} 条）。用这个文件替换现在的日常清单？（这个文件也会成为以后下载的样子）`)) return;
    let id;
    try { id = await storeTemplate(r.bytes); } catch (err) { toast("浏览器存不下这个文件，没有导入：" + err.message); return; }
    td.items = r.items; td.tally = r.items.length; td.fsheets = r.fsheets; td.templateId = id; td.hasBoss = r.hasBoss;
    // the imported file's name without its date part becomes the file name
    const m = f.name.replace(/\.xlsx$/i, "").match(/^(.*?)-\d{6,8}(-\d+)?$/); if (m) td.fileBase = m[1];
    IMAGES = null; openFolds = {};
    save(); renderTodo(); render(); refresh(); toast("已导入 " + r.items.length + " 条");   // render: the form shows the boss line
  } catch (err) { toast("读不了这个文件：" + err.message); }
});

let startTab = "journal"; try { startTab = localStorage.getItem("journal-tab") || "journal"; } catch (e) {}
S = upgrade(S);      // data saved by an older page: brought up to date once, before anything is drawn
render();
tab(startTab);
