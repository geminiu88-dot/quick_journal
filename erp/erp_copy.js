// 复制本页: copies one old ERP page: every box you can edit (e.g. on
// 订单款式货号) and every table with its column titles (e.g. 客户总表).
// Clicking enters pick mode (click fields to toggle, 上次选的, 全选/清空,
// 复制, 取消) and still copies the entire form + tables underneath, attaching
// picked when a subset is selected so 粘贴表单 only pastes those fields.
// One copy, many uses: 粘贴表单 (erp_paste.js, same folder) fills the
// boxes on another ERP page; our own pages (the journal's 粘贴系统数量...)
// pick out what they need from the tables. Runs as a bookmark:
// comments only on lines of their own. Changes nothing on the page.
// The copy goes to two places: this browser's storage for the ERP's site
// (粘贴表单 runs on the same site and reads it there; this PC only) and the
// clipboard (the only way to another site, such as the journal).
function erpCopy() {
  // The day this script last changed: bump it with every change. Shown in
  // its box and on the install page, to tell an old bookmark from a new one.
  var UPDATED = "2026-12-08";
  var KEY = "smolFormCopy";
  var PICK_KEY = "smolFormPicked";

  if (window.__smolCopyCleanup) {
    window.__smolCopyCleanup();
    return;
  }

  var oldDone = document.getElementById("smol-copy-box");
  if (oldDone) oldDone.remove();

  // Grey boxes (color Gray on WhiteSmoke) are the ERP's read-only look even
  // without the read-only flag: 编辑者/编辑日期, 已出数量... The ERP fills them.
  function greyed(el) {
    return /whitesmoke/i.test(el.style.backgroundColor);
  }

  // The ERP fills these itself, correctly (owner, 2026-10-29).
  var SKIP = ["guest_date"];

  function skipped(el) {
    for (var s = 0; s < SKIP.length; s++) {
      if (el.name.slice(-SKIP[s].length - 1) === "_" + SKIP[s]) return true;
    }
    return false;
  }

  // Boxes a person can change: no greyed-out/locked ones, no buttons,
  // no hidden ASP.NET state, no file upload (a script can't pick files).
  function editable(el) {
    if (!el.name || el.disabled || el.readOnly || greyed(el) || skipped(el)) return false;
    return !/^(hidden|submit|button|reset|image|file)$/.test(el.type);
  }

  // Tables: only the innermost ones (the ERP lays out the page with tables
  // around tables), with at least 2 rows and 2 columns: row 1 = the titles.
  // Cell text with spaces squeezed; an input inside a cell gives its value.
  function cellText(td) {
    var ins = td.querySelectorAll("input[type=text], input:not([type]), select, textarea");
    var t = td.textContent;
    for (var k = 0; k < ins.length; k++) t += " " + ins[k].value;
    return t.replace(/\s+/g, " ").trim();
  }

  function doCopy(pickedNames, isSubset) {
    var boxes = {};
    var all = document.querySelectorAll("input, select, textarea");
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (!editable(el)) continue;
      if (el.type === "radio") boxes[el.name + "=" + el.value] = el.checked;
      else if (el.type === "checkbox") boxes[el.name] = el.checked;
      else boxes[el.name] = el.value;
    }

    var tables = [];
    var tbs = document.querySelectorAll("table");
    for (var t = 0; t < tbs.length; t++) {
      var tb = tbs[t];
      if (tb.querySelector("table") || tb.rows.length < 2 || tb.rows[0].cells.length < 2) continue;
      var rows = [];
      for (var r = 0; r < tb.rows.length; r++) {
        var row = [];
        for (var c = 0; c < tb.rows[r].cells.length; c++) row.push(cellText(tb.rows[r].cells[c]));
        rows.push(row);
      }
      tables.push({ id: tb.id || "", heads: rows[0], rows: rows.slice(1) });
    }

    var count = Object.keys(boxes).length;
    var copy = { kind: "erp-page-v1", page: location.pathname, from: location.search, title: document.title.trim(),
      at: new Date().toLocaleString(), boxes: boxes, tables: tables };
    if (isSubset) copy.picked = pickedNames;
    var stored = true;
    try {
      localStorage.setItem(KEY, JSON.stringify(copy));
    } catch (e) {
      stored = false;
    }

    var old = document.getElementById("smol-copy-box");
    if (old) old.remove();
    var box = document.createElement("div");
    box.id = "smol-copy-box";
    box.style.cssText = "position:fixed;top:8px;right:8px;z-index:99999;background:#fff;border:2px solid #2b8a3e;padding:8px 12px;font:14px sans-serif;box-shadow:0 2px 8px #0004";
    var summary = isSubset
      ? "已复制全部 <b>" + count + "</b> 个框（已标 <b>" + pickedNames.length + "</b> 个用于粘贴）、<b>" + tables.length + "</b> 个表格"
      : "已复制 <b>" + count + "</b> 个框、<b>" + tables.length + "</b> 个表格";
    box.innerHTML = summary + "<br>" +
      "<small>ERP的页面：打开要填的页面，点 粘贴表单。<br>日志等我们自己的页面：在那里按 粘贴。</small><br><small id='smol-copy-clip'></small>" +
      "<br><small style='color:#888'>复制本页 版本 " + UPDATED + "</small>";
    document.body.appendChild(box);

    // the clipboard: a bookmark click counts as the person's own action, so the
    // old copy command works even on the ERP's plain http page
    var ta = document.createElement("textarea");
    ta.value = JSON.stringify(copy);
    ta.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    var clip = false;
    try { clip = document.execCommand("copy"); } catch (e) {}
    ta.remove();
    document.getElementById("smol-copy-clip").textContent = (clip ? "已复制到剪贴板。" : "没能复制到剪贴板。") +
      (stored ? "" : " 浏览器不让保存：粘贴表单这次用不了。");
    box.onclick = function () { box.remove(); };
  }

  var fields = [];
  var uniqueNames = [];
  var byName = {};
  var scan = document.querySelectorAll("input, select, textarea");
  for (var i = 0; i < scan.length; i++) {
    var f = scan[i];
    if (!editable(f)) continue;
    fields.push(f);
    if (!byName[f.name]) {
      byName[f.name] = [];
      uniqueNames.push(f.name);
    }
    byName[f.name].push(f);
  }

  if (uniqueNames.length === 0) {
    doCopy([], false);
    return;
  }

  var picked = {};
  var css = document.createElement("style");
  css.id = "smol-pick-css";
  css.textContent = "[data-smol-pickable]{cursor:pointer !important}[data-smol-pickable]:hover{outline:2px dashed #2b8a3e !important}";
  document.head.appendChild(css);

  for (var j = 0; j < fields.length; j++) {
    var el = fields[j];
    el.setAttribute("data-smol-pick-look", el.style.outline + "|" + el.style.background);
    el.setAttribute("data-smol-pickable", "1");
  }

  function paint(name) {
    var list = byName[name] || [];
    for (var k = 0; k < list.length; k++) {
      var el = list[k];
      if (picked[name]) {
        el.style.outline = "3px solid #2b8a3e";
        el.style.background = "#d3f9d8";
      } else {
        var look = (el.getAttribute("data-smol-pick-look") || "|").split("|");
        el.style.outline = look[0];
        el.style.background = look[1];
      }
    }
  }

  function paintAll() {
    for (var k = 0; k < uniqueNames.length; k++) paint(uniqueNames[k]);
  }

  function pickedList() {
    var out = [];
    for (var k = 0; k < uniqueNames.length; k++) {
      if (picked[uniqueNames[k]]) out.push(uniqueNames[k]);
    }
    return out;
  }

  function loadLast() {
    try {
      var map = JSON.parse(localStorage.getItem(PICK_KEY) || "{}");
      var arr = map && map[location.pathname];
      if (!Array.isArray(arr)) return [];
      var out = [];
      for (var k = 0; k < arr.length; k++) {
        if (byName[arr[k]]) out.push(arr[k]);
      }
      return out;
    } catch (e) {
      return [];
    }
  }

  function saveLast(names) {
    try {
      var map = JSON.parse(localStorage.getItem(PICK_KEY) || "{}");
      if (!map || typeof map !== "object") map = {};
      map[location.pathname] = names;
      localStorage.setItem(PICK_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  var bar = document.createElement("div");
  bar.id = "smol-copy-bar";
  bar.style.cssText = "position:fixed;top:8px;right:8px;z-index:99999;background:#fff;border:2px solid #2b8a3e;padding:8px 12px;font:14px sans-serif;box-shadow:0 2px 8px #0004;color:#222;max-width:360px";

  var info = document.createElement("div");
  info.innerHTML = "已选 <b id='smol-pick-n'>0</b> / " + uniqueNames.length + " 个框<br><small style='color:#555'>点表单框勾选，不选则复制全部</small>";
  bar.appendChild(info);

  var btns = document.createElement("div");
  btns.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 4px";
  bar.appendChild(btns);

  var btnStyle = "padding:4px 9px;border:1px solid #888;border-radius:4px;background:#f8f9fa;color:#222;cursor:pointer;font:13px sans-serif";
  function makeBtn(id, text, extraStyle) {
    var b = document.createElement("button");
    b.type = "button";
    b.id = id;
    b.textContent = text;
    b.style.cssText = btnStyle + (extraStyle || "");
    btns.appendChild(b);
    return b;
  }

  var btnLast = makeBtn("smol-btn-last", "上次选的");
  var btnAll = makeBtn("smol-btn-all", "全选");
  var btnGo = makeBtn("smol-btn-go", "复制全部", ";background:#2b8a3e;border-color:#2b8a3e;color:#fff;font-weight:bold");
  var btnCancel = makeBtn("smol-btn-cancel", "取消");

  var ver = document.createElement("div");
  ver.innerHTML = "<small style='color:#888'>复制本页 版本 " + UPDATED + "</small>";
  bar.appendChild(ver);
  document.body.appendChild(bar);

  var countEl = document.getElementById("smol-pick-n");
  var lastNames = loadLast();
  if (lastNames.length === 0) {
    btnLast.disabled = true;
    btnLast.style.opacity = "0.5";
    btnLast.style.cursor = "not-allowed";
    btnLast.title = "本页还没有上次记录";
  }

  function updateBar() {
    var n = pickedList().length;
    countEl.textContent = n;
    btnAll.textContent = n === uniqueNames.length ? "清空" : "全选";
    btnGo.textContent = (n === 0 || n === uniqueNames.length) ? "复制全部" : "复制 (" + n + ")";
  }

  function resolveField(target) {
    if (!target || bar.contains(target)) return null;
    if (target.nodeType !== 1) target = target.parentElement;
    if (!target) return null;
    if (target.hasAttribute("data-smol-pickable")) return target;
    var lbl = target.closest ? target.closest("label") : null;
    if (lbl) {
      if (lbl.htmlFor) {
        var forEl = document.getElementById(lbl.htmlFor);
        if (forEl && forEl.hasAttribute("data-smol-pickable")) return forEl;
      }
      var inner = lbl.querySelector("[data-smol-pickable]");
      if (inner) return inner;
    }
    return null;
  }

  function onMouseDown(e) {
    if (resolveField(e.target)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  function onClick(e) {
    var f = resolveField(e.target);
    if (!f) return;
    e.preventDefault();
    e.stopPropagation();
    if (picked[f.name]) delete picked[f.name];
    else picked[f.name] = true;
    paint(f.name);
    updateBar();
  }

  function onKeyDown(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      cleanup();
    } else if (e.key === "Enter") {
      var active = document.activeElement;
      if (active && bar.contains(active) && active !== btnGo) return;
      e.preventDefault();
      executeCopy();
    }
  }

  function cleanup() {
    document.removeEventListener("mousedown", onMouseDown, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("keydown", onKeyDown, true);
    for (var k = 0; k < fields.length; k++) {
      var el = fields[k];
      var look = (el.getAttribute("data-smol-pick-look") || "|").split("|");
      el.style.outline = look[0];
      el.style.background = look[1];
      el.removeAttribute("data-smol-pick-look");
      el.removeAttribute("data-smol-pickable");
    }
    if (bar.parentNode) bar.parentNode.removeChild(bar);
    if (css.parentNode) css.parentNode.removeChild(css);
    delete window.__smolCopyCleanup;
  }

  function executeCopy() {
    var names = pickedList();
    var isSubset = names.length > 0 && names.length < uniqueNames.length;
    if (isSubset) saveLast(names);
    cleanup();
    doCopy(names, isSubset);
  }

  btnLast.onclick = function () {
    var names = loadLast();
    if (!names.length) return;
    picked = {};
    for (var k = 0; k < names.length; k++) picked[names[k]] = true;
    paintAll();
    updateBar();
  };

  btnAll.onclick = function () {
    var selectAll = pickedList().length !== uniqueNames.length;
    picked = {};
    if (selectAll) {
      for (var k = 0; k < uniqueNames.length; k++) picked[uniqueNames[k]] = true;
    }
    paintAll();
    updateBar();
  };

  btnGo.onclick = executeCopy;
  btnCancel.onclick = cleanup;

  document.addEventListener("mousedown", onMouseDown, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKeyDown, true);
  window.__smolCopyCleanup = cleanup;
  updateBar();
}
