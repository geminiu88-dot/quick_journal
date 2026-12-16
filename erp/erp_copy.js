// 复制本页: copies one old ERP page: every box you can edit (e.g. on
// 订单款式货号) and every table with its column titles (e.g. 客户总表).
// Clicking enters pick mode:
// - Click form fields to toggle (绿框=已选, 上次选的, 全选/清空, 复制).
// - Data tables get a checkbox row on top of their header so you can pick
//   columns, filter by 最近 X 天 (default 7), copy clean LLM-ready text, or
//   open 舒适查看 (reader mode with color-coded symbols and dates).
// - Selecting nothing and clicking 复制全部 copies the entire form + tables
//   as erp-page-v1 JSON, same as before.
// Runs as a bookmark: comments only on lines of their own. Changes nothing
// permanently on the page.
function erpCopy() {
  // The day this script last changed: bump it with every change. Shown in
  // its box and on the install page, to tell an old bookmark from a new one.
  var UPDATED = "2026-12-16";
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

  // Cell text with spaces squeezed; an input inside a cell gives its value.
  function cellText(td) {
    var ins = td.querySelectorAll("input[type=text], input:not([type]), select, textarea");
    var t = td.textContent;
    for (var k = 0; k < ins.length; k++) t += " " + ins[k].value;
    return t.replace(/\s+/g, " ").trim();
  }

  // Cell text preserving explicit line breaks (<br>, block children) for reader mode.
  function cellLines(td) {
    var clone = td.cloneNode(true);
    var brs = clone.querySelectorAll("br");
    for (var i = 0; i < brs.length; i++) brs[i].replaceWith("\n");
    var blocks = clone.querySelectorAll("p, div, li");
    for (var j = 0; j < blocks.length; j++) blocks[j].appendChild(document.createTextNode("\n"));
    var ins = td.querySelectorAll("input[type=text], input:not([type]), select, textarea");
    var t = clone.textContent || "";
    for (var k = 0; k < ins.length; k++) {
      if (ins[k].value) t += (t ? " " : "") + ins[k].value;
    }
    return t.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  function copyTextToClipboard(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) {}
    ta.remove();
    return ok;
  }

  function showToast(html, borderColor) {
    var old = document.getElementById("smol-copy-box");
    if (old) old.remove();
    var box = document.createElement("div");
    box.id = "smol-copy-box";
    box.style.cssText = "position:fixed;top:8px;right:8px;z-index:99999;background:#fff;border:2px solid " +
      (borderColor || "#2b8a3e") + ";padding:8px 12px;font:14px sans-serif;box-shadow:0 2px 8px #0004;color:#222;max-width:360px";
    box.innerHTML = html;
    document.body.appendChild(box);
    box.onclick = function () { box.remove(); };
    return box;
  }

  function todayMidnight() {
    var now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function validYMD(y, m, d) {
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    var dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    return dt;
  }

  // Extract all calendar dates from text: YYYY-MM-DD, YYYY/MM/DD, YYYYMMDD, or MMDD.
  function findDates(text, refToday) {
    var out = [];
    if (!text) return out;
    var re = /(?:^|[^\d])((?:20\d{2})[-/.](?:0?[1-9]|1[0-2])[-/.](?:0?[1-9]|[12]\d|3[01])|(?:20\d{2})(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])|(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))(?!\d)/g;
    var m;
    while ((m = re.exec(text)) !== null) {
      var tok = m[1];
      var dt = null;
      var sep = tok.match(/^(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})$/);
      if (sep) {
        dt = validYMD(+sep[1], +sep[2], +sep[3]);
      } else if (tok.length === 8) {
        dt = validYMD(+tok.slice(0, 4), +tok.slice(4, 6), +tok.slice(6, 8));
      } else if (tok.length === 4) {
        var mm = +tok.slice(0, 2);
        var dd = +tok.slice(2, 4);
        var y = refToday.getFullYear();
        dt = validYMD(y, mm, dd);
        if (dt && (dt - refToday) / 86400000 > 15) {
          dt = validYMD(y - 1, mm, dd);
        }
      }
      if (dt) out.push(dt);
    }
    return out;
  }

  function rowMatchesDays(rowAllText, days, refToday) {
    if (!(days > 0)) return true;
    var dates = findDates(rowAllText, refToday);
    for (var i = 0; i < dates.length; i++) {
      var diff = Math.round((refToday - dates[i]) / 86400000);
      if (diff >= 0 && diff <= days) return true;
    }
    return false;
  }

  // Recognize real data tables (including ASP.NET GridViews with a nested
  // pager <table> or cell mini-table) while skipping outer layout tables.
  function isDataTable(tb) {
    if (tb.rows.length < 2 || tb.rows[0].cells.length < 2) return false;
    var thCount = tb.rows[0].querySelectorAll("th").length;
    var inner = tb.querySelectorAll("table");
    if (thCount >= 2) {
      for (var i = 0; i < inner.length; i++) {
        if (inner[i].rows.length >= 2 && inner[i].rows[0].querySelectorAll("th").length >= 2) return false;
      }
      return true;
    }
    for (var j = 0; j < inner.length; j++) {
      if (inner[j].rows.length >= 2 && inner[j].rows[0].cells.length >= 2) return false;
    }
    return true;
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
      if (!isDataTable(tb)) continue;
      var rows = [];
      for (var r = 0; r < tb.rows.length; r++) {
        if (tb.rows[r].hasAttribute("data-smol-col-row")) continue;
        if (r > 0 && tb.rows[r].cells.length < 2) continue;
        var row = [];
        for (var c = 0; c < tb.rows[r].cells.length; c++) row.push(cellText(tb.rows[r].cells[c]));
        rows.push(row);
      }
      if (rows.length >= 2 && rows[0].length >= 2) {
        tables.push({ id: tb.id || "", heads: rows[0], rows: rows.slice(1) });
      }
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

    var summary = isSubset
      ? "已复制全部 <b>" + count + "</b> 个框（已标 <b>" + pickedNames.length + "</b> 个用于粘贴）、<b>" + tables.length + "</b> 个表格"
      : "已复制 <b>" + count + "</b> 个框、<b>" + tables.length + "</b> 个表格";
    showToast(summary + "<br>" +
      "<small>ERP的页面：打开要填的页面，点 粘贴表单。<br>日志等我们自己的页面：在那里按 粘贴。</small><br><small id='smol-copy-clip'></small>" +
      "<br><small style='color:#888'>复制本页 版本 " + UPDATED + "</small>");

    var clip = copyTextToClipboard(JSON.stringify(copy));
    document.getElementById("smol-copy-clip").textContent = (clip ? "已复制到剪贴板。" : "没能复制到剪贴板。") +
      (stored ? "" : " 浏览器不让保存：粘贴表单这次用不了。");
  }

  // Scan editable form fields.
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

  // Scan pickable data tables (>= 2 rows, >= 2 cols).
  var pickTables = [];
  var allTbs = document.querySelectorAll("table");
  for (var ti = 0; ti < allTbs.length; ti++) {
    var tb = allTbs[ti];
    if (!isDataTable(tb)) continue;
    var headerRow = tb.rows[0];
    var heads = [];
    for (var hc = 0; hc < headerRow.cells.length; hc++) {
      heads.push(cellText(headerRow.cells[hc]) || ("列" + (hc + 1)));
    }
    var dataRows = [];
    for (var dr = 1; dr < tb.rows.length; dr++) {
      var tr = tb.rows[dr];
      if (tr.cells.length < 2) continue;
      var vals = [];
      var allParts = [];
      for (var dc = 0; dc < tr.cells.length; dc++) {
        var ln = cellLines(tr.cells[dc]);
        vals.push(ln);
        if (ln) allParts.push(ln);
      }
      if (allParts.length > 0) {
        dataRows.push({ cells: vals, allText: allParts.join(" ") });
      }
    }
    if (dataRows.length > 0) {
      pickTables.push({
        idx: pickTables.length,
        el: tb,
        headerRow: headerRow,
        heads: heads,
        rows: dataRows,
        checkRow: null,
        checks: []
      });
    }
  }

  if (uniqueNames.length === 0 && pickTables.length === 0) {
    doCopy([], false);
    return;
  }

  var picked = {};
  var pickedCols = {};
  var css = document.createElement("style");
  css.id = "smol-pick-css";
  css.textContent =
    "[data-smol-pickable]{cursor:pointer !important}[data-smol-pickable]:hover{outline:2px dashed #2b8a3e !important}" +
    "tr[data-smol-col-row] th{background:#edf7ed !important;border:1px solid #b2dfb6 !important;border-bottom:2px solid #2b8a3e !important;padding:3px 4px !important;text-align:center !important;vertical-align:middle !important;cursor:pointer !important;user-select:none !important;transition:background .12s}" +
    "tr[data-smol-col-row] th:hover{background:#d3f9d8 !important}" +
    "tr[data-smol-col-row] th.smol-col-on{background:#2b8a3e !important;color:#fff !important;border-color:#2b8a3e !important}" +
    "tr[data-smol-col-row] label{display:inline-flex;align-items:center;justify-content:center;gap:4px;cursor:pointer;font:bold 12px sans-serif;color:inherit;margin:0;white-space:nowrap;pointer-events:none}" +
    "tr[data-smol-col-row] .smol-cb{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;border:1.5px solid #2b8a3e;border-radius:3px;background:#fff;color:transparent;font:bold 11px/1 sans-serif;box-sizing:border-box}" +
    "tr[data-smol-col-row] th.smol-col-on .smol-cb{background:rgba(255,255,255,.22);border-color:#fff;color:#fff}" +
    "[data-smol-col-head]{cursor:pointer !important}[data-smol-col-head]:hover{outline:2px dashed #2b8a3e !important;outline-offset:-2px}";
  document.head.appendChild(css);

  for (var j = 0; j < fields.length; j++) {
    var el = fields[j];
    el.setAttribute("data-smol-pick-look", el.style.outline + "|" + el.style.background);
    el.setAttribute("data-smol-pickable", "1");
  }

  // Inject the pretty checkbox row above each table's header row.
  var touchedCells = [];
  function saveCellLook(cell) {
    if (!cell.hasAttribute("data-smol-cell-look")) {
      cell.setAttribute("data-smol-cell-look", cell.style.outline + "|" + cell.style.background);
      touchedCells.push(cell);
    }
  }

  for (var pt = 0; pt < pickTables.length; pt++) {
    var tInfo = pickTables[pt];
    var checkTr = document.createElement("tr");
    checkTr.setAttribute("data-smol-col-row", String(pt));
    var hCells = tInfo.headerRow.cells;
    for (var hc2 = 0; hc2 < hCells.length; hc2++) {
      var hCell = hCells[hc2];
      hCell.setAttribute("data-smol-col-head", pt + ":" + hc2);
      var th = document.createElement("th");
      if (hCell.colSpan > 1) th.colSpan = hCell.colSpan;
      th.setAttribute("data-smol-col-pick", pt + ":" + hc2);
      th.title = "点击勾选「" + tInfo.heads[hc2] + "」列";
      var lbl = document.createElement("label");
      var cb = document.createElement("span");
      cb.className = "smol-cb";
      cb.setAttribute("aria-hidden", "true");
      cb.textContent = "✓";
      var sp = document.createElement("span");
      sp.textContent = "选";
      lbl.appendChild(cb);
      lbl.appendChild(sp);
      th.appendChild(lbl);
      checkTr.appendChild(th);
      tInfo.checks.push({ th: th, cb: cb, span: sp });
    }
    tInfo.headerRow.parentNode.insertBefore(checkTr, tInfo.headerRow);
    tInfo.checkRow = checkTr;
  }

  function colKey(tIdx, cIdx) {
    return tIdx + ":" + cIdx;
  }

  function paintCol(tIdx, cIdx) {
    var tInfo = pickTables[tIdx];
    if (!tInfo) return;
    var on = !!pickedCols[colKey(tIdx, cIdx)];
    var chk = tInfo.checks[cIdx];
    if (chk) {
      chk.th.className = on ? "smol-col-on" : "";
      chk.th.setAttribute("aria-checked", on ? "true" : "false");
      chk.span.textContent = on ? "已选" : "选";
    }
    var hCell = tInfo.headerRow.cells[cIdx];
    if (hCell) {
      saveCellLook(hCell);
      if (on) {
        hCell.style.outline = "2px solid #2b8a3e";
        hCell.style.background = "#d3f9d8";
      } else {
        var hl = (hCell.getAttribute("data-smol-cell-look") || "|").split("|");
        hCell.style.outline = hl[0];
        hCell.style.background = hl[1];
      }
    }
    var rows = tInfo.el.rows;
    for (var r = 0; r < rows.length; r++) {
      var tr = rows[r];
      if (tr === tInfo.checkRow || tr === tInfo.headerRow || tr.cells.length < 2) continue;
      var cell = tr.cells[cIdx];
      if (!cell) continue;
      saveCellLook(cell);
      if (on) {
        cell.style.background = "#ebfbee";
      } else {
        var cl = (cell.getAttribute("data-smol-cell-look") || "|").split("|");
        cell.style.outline = cl[0];
        cell.style.background = cl[1];
      }
    }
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

  function pickedColsList() {
    var out = [];
    for (var pt = 0; pt < pickTables.length; pt++) {
      var tInfo = pickTables[pt];
      var cols = [];
      for (var c = 0; c < tInfo.heads.length; c++) {
        if (pickedCols[colKey(pt, c)]) cols.push(c);
      }
      if (cols.length > 0) out.push({ table: tInfo, cols: cols });
    }
    return out;
  }

  function totalPickedCols() {
    var n = 0;
    for (var k in pickedCols) {
      if (pickedCols[k]) n++;
    }
    return n;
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

  function getDaysValue() {
    var raw = daysInput ? daysInput.value.trim() : "7";
    if (!raw) return 0;
    var n = parseInt(raw, 10);
    return isNaN(n) || n <= 0 ? 0 : n;
  }

  function collectTableData(days) {
    var groups = pickedColsList();
    var refToday = todayMidnight();
    var items = [];
    var totalRows = 0;
    for (var g = 0; g < groups.length; g++) {
      var tInfo = groups[g].table;
      var cols = groups[g].cols;
      for (var r = 0; r < tInfo.rows.length; r++) {
        totalRows++;
        var row = tInfo.rows[r];
        if (!rowMatchesDays(row.allText, days, refToday)) continue;
        var fieldsOut = [];
        var hasContent = false;
        for (var ci = 0; ci < cols.length; ci++) {
          var cIdx = cols[ci];
          var val = row.cells[cIdx] || "";
          if (val) hasContent = true;
          fieldsOut.push({ head: tInfo.heads[cIdx], val: val });
        }
        if (hasContent) {
          items.push({ fields: fieldsOut, allText: row.allText });
        }
      }
    }
    return { items: items, totalRows: totalRows, colCount: totalPickedCols() };
  }

  function formatLLMText(title, items, totalRows, days) {
    var scope = days > 0 ? ("最近 " + days + " 天") : "全部日期";
    var lines = ["# " + (title || "ERP表格摘录") + "（" + scope + " · " + items.length + "/" + totalRows + " 条）", ""];
    for (var i = 0; i < items.length; i++) {
      lines.push("[" + (i + 1) + "]");
      var flds = items[i].fields;
      for (var j = 0; j < flds.length; j++) {
        if (!flds[j].val) continue;
        if (flds[j].val.indexOf("\n") >= 0) {
          lines.push(flds[j].head + ":\n" + flds[j].val);
        } else {
          lines.push(flds[j].head + ": " + flds[j].val);
        }
      }
      lines.push("");
    }
    return lines.join("\n").trim() + "\n";
  }

  function buildReaderHtml(title, allItems, defaultDays) {
    var payload = JSON.stringify({ title: title || "舒适查看", days: defaultDays, items: allItems })
      .replace(/<\//g, "<\\/");
    return "<!doctype html><html lang='zh-CN'><head><meta charset='utf-8'>" +
      "<title>舒适查看 - " + (title || "ERP表格").replace(/[<>&]/g, "") + "</title>" +
      "<style>" +
      ":root{--bg:#f3f1ec;--paper:#fff;--ink:#1d1d1b;--muted:#8a877f;--edit:#fff6c8;--edit-line:#e2c94a;--calc:#e6f0fb;--bad:#ffd7d2;--bad-line:#d2433a;--ui:#2f6fb3;--border:#d9d5cc;--ok:#3f9b5a;--ok-bg:#e6f7ea;--purp:#6741d9;--purp-bg:#f3f0ff}" +
      "@media (prefers-color-scheme:dark){:root{--bg:#1b1b1a;--paper:#262624;--ink:#ecebe6;--muted:#9a978f;--edit:#4a4320;--edit-line:#a8902c;--calc:#233447;--bad:#5a2622;--bad-line:#ff8379;--ui:#8ab8ea;--border:#44423d;--ok:#69db7c;--ok-bg:#1e3a24;--purp:#b197fc;--purp-bg:#2e244d}}" +
      "*{box-sizing:border-box}" +
      "body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.8 'Microsoft YaHei','PingFang SC','Noto Sans CJK SC',sans-serif}" +
      ".bar{position:sticky;top:0;z-index:10;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 18px;background:var(--paper);border-bottom:1px solid var(--border);box-shadow:0 1px 4px #0001}" +
      ".bar h1{font-size:16px;margin:0 8px 0 0;font-weight:bold}" +
      ".bar label{font-size:13px;color:var(--muted);display:inline-flex;align-items:center;gap:4px}" +
      ".bar input{font:inherit;font-size:14px;padding:3px 7px;border:1px solid var(--border);border-radius:6px;background:var(--bg);color:var(--ink)}" +
      ".bar input[type=number]{width:62px;text-align:center}" +
      ".bar input[type=search]{width:170px}" +
      ".bar button{font:inherit;font-size:13px;padding:4px 12px;border:1px solid var(--border);border-radius:6px;background:var(--paper);color:var(--ink);cursor:pointer}" +
      ".bar button.main{background:var(--ui);border-color:var(--ui);color:#fff;font-weight:bold}" +
      ".bar .stat{margin-left:auto;font-size:13px;color:var(--muted)}" +
      "main{max-width:920px;margin:18px auto 48px;padding:0 16px}" +
      ".card{background:var(--paper);border:1px solid var(--border);border-radius:10px;padding:14px 18px;margin-bottom:14px;box-shadow:0 1px 3px #0001}" +
      ".meta{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px;padding-bottom:8px;border-bottom:1px dashed var(--border)}" +
      ".idx{font-size:12px;font-weight:bold;color:var(--muted);margin-right:4px}" +
      ".pill{display:inline-flex;align-items:center;gap:4px;font-size:13px;padding:2px 9px;border-radius:12px;background:var(--bg);border:1px solid var(--border)}" +
      ".pill b{color:var(--muted);font-weight:normal;font-size:12px}" +
      ".sec{margin:8px 0}" +
      ".sec-h{font-size:12px;font-weight:bold;color:var(--muted);margin-bottom:2px;letter-spacing:.3px}" +
      ".sec-v{white-space:pre-wrap;word-break:break-word}" +
      ".empty{text-align:center;color:var(--muted);padding:48px 16px;font-size:15px}" +
      ".tok-date{background:var(--calc);color:var(--ui);padding:0 5px;border-radius:4px;font-weight:bold;font-variant-numeric:tabular-nums}" +
      ".tok-date.recent{background:var(--edit);color:var(--ink);border:1px solid var(--edit-line)}" +
      ".tok-pos{background:var(--ok-bg);color:var(--ok);padding:0 4px;border-radius:4px;font-weight:bold}" +
      ".tok-neg{background:var(--bad);color:var(--bad-line);padding:0 4px;border-radius:4px;font-weight:bold}" +
      ".tok-mid{background:var(--edit);color:#996600;padding:0 4px;border-radius:4px;font-weight:bold}" +
      ".tok-arr{background:var(--purp-bg);color:var(--purp);padding:0 4px;border-radius:4px;font-weight:bold}" +
      ".tok-num{color:var(--ui);font-weight:bold;font-variant-numeric:tabular-nums}" +
      ".tok-tag{background:var(--bg);border:1px solid var(--border);padding:0 4px;border-radius:4px;font-size:0.92em}" +
      "</style></head><body>" +
      "<div class='bar'>" +
      "<h1 id='r-title'></h1>" +
      "<label>最近 <input id='r-days' type='number' min='0' step='1'> 天<span style='font-size:12px'>(0=全部)</span></label>" +
      "<input id='r-q' type='search' placeholder='筛选关键词...'>" +
      "<button id='r-smaller' type='button'>A-</button>" +
      "<button id='r-bigger' type='button'>A+</button>" +
      "<button id='r-copy' class='main' type='button'>复制给 LLM</button>" +
      "<span class='stat' id='r-stat'></span>" +
      "</div>" +
      "<main id='r-list'></main>" +
      "<script>" +
      "var DATA=" + payload + ";" +
      "var fontSize=15;" +
      "var titleEl=document.getElementById('r-title');" +
      "var daysEl=document.getElementById('r-days');" +
      "var qEl=document.getElementById('r-q');" +
      "var statEl=document.getElementById('r-stat');" +
      "var listEl=document.getElementById('r-list');" +
      "var copyBtn=document.getElementById('r-copy');" +
      "titleEl.textContent=DATA.title;" +
      "daysEl.value=DATA.days>0?DATA.days:0;" +
      "function esc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}" +
      "function todayMid(){var n=new Date();return new Date(n.getFullYear(),n.getMonth(),n.getDate());}" +
      "function validYMD(y,m,d){if(m<1||m>12||d<1||d>31)return null;var dt=new Date(y,m-1,d);return dt.getFullYear()===y&&dt.getMonth()===m-1&&dt.getDate()===d?dt:null;}" +
      "function parseTokDate(tok,ref){var s=tok.match(/^(20\\d{2})[-/.](\\d{1,2})[-/.](\\d{1,2})$/);if(s)return validYMD(+s[1],+s[2],+s[3]);if(tok.length===8)return validYMD(+tok.slice(0,4),+tok.slice(4,6),+tok.slice(6,8));if(tok.length===4){var dt=validYMD(ref.getFullYear(),+tok.slice(0,2),+tok.slice(2,4));if(dt&&(dt-ref)/86400000>15)dt=validYMD(ref.getFullYear()-1,+tok.slice(0,2),+tok.slice(2,4));return dt;}return null;}" +
      "function rowMatch(text,days,ref){if(!(days>0))return true;var re=/(?:^|[^\\d])((?:20\\d{2})[-/.](?:0?[1-9]|1[0-2])[-/.](?:0?[1-9]|[12]\\d|3[01])|(?:20\\d{2})(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])|(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01]))(?!\\d)/g;var m;while((m=re.exec(text))!==null){var dt=parseTokDate(m[1],ref);if(dt){var diff=Math.round((ref-dt)/86400000);if(diff>=0&&diff<=days)return true;}}return false;}" +
      "function colorize(raw,days,ref){" +
      "  var s=esc(raw);" +
      "  s=s.replace(/(^|[^\\d])((?:20\\d{2})[-/.](?:0?[1-9]|1[0-2])[-/.](?:0?[1-9]|[12]\\d|3[01])|(?:20\\d{2})(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])|(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01]))(?!\\d)/g,function(all,pre,tok){var dt=parseTokDate(tok,ref);if(!dt)return all;var diff=Math.round((ref-dt)/86400000);var rec=days>0&&diff>=0&&diff<=days?' recent':'';return pre+'<span class=\"tok-date'+rec+'\">'+tok+'</span>';});" +
      "  s=s.replace(/(【[^】]{1,24}】|\\[[^\\]]{1,24}\\])/g,'<span class=\"tok-tag\">$1</span>');" +
      "  s=s.replace(/(\\d+(?:\\.\\d+)?(?:-\\d+(?:\\.\\d+)?)?(?:多?双|款|件|箱|套|个|%|元|美元|USD))/g,'<span class=\"tok-num\">$1</span>');" +
      "  s=s.replace(/([＋+√✓✔●]|\\bOK\\b)/gi,function(m){return '<span class=\"tok-pos\">'+m+'</span>';});" +
      "  s=s.replace(/(^|[\\s，。；;])([-－])(?=[\\s\\u4e00-\\u9fa5A-Za-z])/g,'$1<span class=\"tok-neg\">$2</span>');" +
      "  s=s.replace(/([×✕✖!！⚠])/g,'<span class=\"tok-neg\">$1</span>');" +
      "  s=s.replace(/([○◯◇△?？])/g,'<span class=\"tok-mid\">$1</span>');" +
      "  s=s.replace(/(→|➡|=&gt;|[★☆※])/g,'<span class=\"tok-arr\">$1</span>');" +
      "  return s;" +
      "}" +
      "var currentItems=[];" +
      "function render(){" +
      "  var days=parseInt(daysEl.value,10);if(isNaN(days)||days<0)days=0;" +
      "  var q=qEl.value.trim().toLowerCase();" +
      "  var ref=todayMid();" +
      "  currentItems=[];" +
      "  for(var i=0;i<DATA.items.length;i++){" +
      "    var it=DATA.items[i];" +
      "    if(!rowMatch(it.allText,days,ref))continue;" +
      "    if(q){var joined=it.fields.map(function(f){return f.val;}).join(' ').toLowerCase();if(joined.indexOf(q)<0)continue;}" +
      "    currentItems.push(it);" +
      "  }" +
      "  statEl.textContent='显示 '+currentItems.length+' / '+DATA.items.length+' 条';" +
      "  if(!currentItems.length){listEl.innerHTML='<div class=\"empty\">没有符合条件的记录（试试调大天数或设为 0 查看全部）</div>';return;}" +
      "  var html=[];" +
      "  for(var k=0;k<currentItems.length;k++){" +
      "    var flds=currentItems[k].fields;" +
      "    var pills=[],secs=[];" +
      "    for(var f=0;f<flds.length;f++){" +
      "      if(!flds[f].val)continue;" +
      "      if(flds[f].val.length<=18&&flds[f].val.indexOf('\\n')<0)pills.push(flds[f]);" +
      "      else secs.push(flds[f]);" +
      "    }" +
      "    html.push('<article class=\"card\">');" +
      "    html.push('<div class=\"meta\"><span class=\"idx\">#'+(k+1)+'</span>');" +
      "    for(var p=0;p<pills.length;p++)html.push('<span class=\"pill\"><b>'+esc(pills[p].head)+'</b> '+colorize(pills[p].val,days,ref)+'</span>');" +
      "    html.push('</div>');" +
      "    for(var sc=0;sc<secs.length;sc++)html.push('<div class=\"sec\"><div class=\"sec-h\">'+esc(secs[sc].head)+'</div><div class=\"sec-v\">'+colorize(secs[sc].val,days,ref)+'</div></div>');" +
      "    html.push('</article>');" +
      "  }" +
      "  listEl.innerHTML=html.join('');" +
      "}" +
      "copyBtn.onclick=function(){" +
      "  var days=parseInt(daysEl.value,10);if(isNaN(days)||days<0)days=0;" +
      "  var scope=days>0?('最近 '+days+' 天'):'全部日期';" +
      "  var lines=['# '+DATA.title+'（'+scope+' · '+currentItems.length+'/'+DATA.items.length+' 条）',''];" +
      "  for(var i=0;i<currentItems.length;i++){" +
      "    lines.push('['+(i+1)+']');" +
      "    var flds=currentItems[i].fields;" +
      "    for(var j=0;j<flds.length;j++){if(!flds[j].val)continue;lines.push(flds[j].head+(flds[j].val.indexOf('\\n')>=0?':\\n':': ')+flds[j].val);}" +
      "    lines.push('');" +
      "  }" +
      "  var txt=lines.join('\\n').trim()+'\\n';" +
      "  var ta=document.createElement('textarea');ta.value=txt;ta.style.cssText='position:fixed;opacity:0';document.body.appendChild(ta);ta.select();var ok=false;try{ok=document.execCommand('copy');}catch(e){}ta.remove();" +
      "  copyBtn.textContent=ok?'已复制 ✓':'复制失败';" +
      "  setTimeout(function(){copyBtn.textContent='复制给 LLM';},1500);" +
      "};" +
      "document.getElementById('r-smaller').onclick=function(){fontSize=Math.max(12,fontSize-1);document.body.style.fontSize=fontSize+'px';};" +
      "document.getElementById('r-bigger').onclick=function(){fontSize=Math.min(22,fontSize+1);document.body.style.fontSize=fontSize+'px';};" +
      "daysEl.oninput=render;qEl.oninput=render;render();" +
      "</script></body></html>";
  }

  function openReaderMode() {
    var days = getDaysValue();
    var allData = collectTableData(0);
    var html = buildReaderHtml(document.title.trim(), allData.items, days);
    cleanup();
    var w = null;
    try { w = window.open("", "_blank"); } catch (e) {}
    if (w && w.document) {
      w.document.open();
      w.document.write(html);
      w.document.close();
      return;
    }
    var blob = new Blob([html], { type: "text/html;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var opened = null;
    try { opened = window.open(url, "_blank"); } catch (e) {}
    if (!opened) {
      showToast("浏览器拦截了新标签页。<br><a href='" + url + "' target='_blank' style='color:#2f6fb3;font-weight:bold'>点这里打开 舒适查看</a>", "#2f6fb3");
    }
  }

  var bar = document.createElement("div");
  bar.id = "smol-copy-bar";
  bar.style.cssText = "position:fixed;top:8px;right:8px;z-index:99999;background:#fff;border:2px solid #2b8a3e;border-radius:6px;padding:8px 12px;font:14px sans-serif;box-shadow:0 2px 10px #0004;color:#222;max-width:380px";

  var info = document.createElement("div");
  if (uniqueNames.length > 0) {
    info.innerHTML = "已选 <b id='smol-pick-n'>0</b> / " + uniqueNames.length + " 个框" +
      (pickTables.length > 0 ? " · <b id='smol-col-n'>0</b> 列" : "") +
      "<br><small style='color:#555'>" +
      (pickTables.length > 0 ? "点表单框或表头上方勾选列，不选则复制全部" : "点表单框勾选，不选则复制全部") +
      "</small>";
  } else {
    info.innerHTML = "已选 <b id='smol-col-n'>0</b> 列" +
      "<br><small style='color:#555'>点表头上方复选框选列，不选则复制全部表格</small>";
  }
  bar.appendChild(info);

  // Table column filter + action row (shown when 1+ columns are selected).
  var colPanel = document.createElement("div");
  colPanel.id = "smol-col-panel";
  colPanel.style.cssText = "display:none;margin:8px 0 4px;padding:6px 8px;background:#f8f9fa;border:1px solid #d9d5cc;border-radius:5px;font-size:13px";
  var filterLine = document.createElement("div");
  filterLine.style.cssText = "display:flex;align-items:center;gap:6px;margin-bottom:6px;flex-wrap:wrap";
  filterLine.innerHTML = "<span>最近</span><input id='smol-days' type='number' min='0' step='1' value='7' style='width:54px;padding:2px 4px;border:1px solid #aaa;border-radius:4px;text-align:center;font:13px sans-serif'><span>天</span><span id='smol-match-stat' style='color:#555;margin-left:auto'></span>";
  colPanel.appendChild(filterLine);
  var colBtns = document.createElement("div");
  colBtns.style.cssText = "display:flex;flex-wrap:wrap;gap:6px";
  colPanel.appendChild(colBtns);
  bar.appendChild(colPanel);

  var btns = document.createElement("div");
  btns.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 4px";
  bar.appendChild(btns);

  var btnStyle = "padding:4px 9px;border:1px solid #888;border-radius:4px;background:#f8f9fa;color:#222;cursor:pointer;font:13px sans-serif";
  function makeBtn(parent, id, text, extraStyle) {
    var b = document.createElement("button");
    b.type = "button";
    b.id = id;
    b.textContent = text;
    b.style.cssText = btnStyle + (extraStyle || "");
    parent.appendChild(b);
    return b;
  }

  var btnRead = makeBtn(colBtns, "smol-btn-read", "舒适查看", ";background:#2f6fb3;border-color:#2f6fb3;color:#fff;font-weight:bold");
  var btnCopyText = makeBtn(colBtns, "smol-btn-text", "复制文本", ";background:#2b8a3e;border-color:#2b8a3e;color:#fff;font-weight:bold");
  var btnClearCols = makeBtn(colBtns, "smol-btn-clearcols", "清空列");

  var btnLast = null;
  var btnAll = null;
  if (uniqueNames.length > 0) {
    btnLast = makeBtn(btns, "smol-btn-last", "上次选的");
    btnAll = makeBtn(btns, "smol-btn-all", "全选");
  }
  var btnGo = makeBtn(btns, "smol-btn-go", "复制全部", ";background:#2b8a3e;border-color:#2b8a3e;color:#fff;font-weight:bold");
  var btnCancel = makeBtn(btns, "smol-btn-cancel", "取消");

  var ver = document.createElement("div");
  ver.innerHTML = "<small style='color:#888'>复制本页 版本 " + UPDATED + "</small>";
  bar.appendChild(ver);
  document.body.appendChild(bar);

  var countEl = document.getElementById("smol-pick-n");
  var colCountEl = document.getElementById("smol-col-n");
  var daysInput = document.getElementById("smol-days");
  var matchStatEl = document.getElementById("smol-match-stat");

  if (btnLast) {
    var lastNames = loadLast();
    if (lastNames.length === 0) {
      btnLast.disabled = true;
      btnLast.style.opacity = "0.5";
      btnLast.style.cursor = "not-allowed";
      btnLast.title = "本页还没有上次记录";
    }
  }

  function updateBar() {
    var n = pickedList().length;
    var cn = totalPickedCols();
    if (countEl) countEl.textContent = n;
    if (colCountEl) colCountEl.textContent = cn;
    if (btnAll) btnAll.textContent = n === uniqueNames.length ? "清空" : "全选";
    btnGo.textContent = (n === 0 || n === uniqueNames.length) ? "复制全部" : "复制 (" + n + ")";
    if (cn > 0) {
      colPanel.style.display = "block";
      var days = getDaysValue();
      var res = collectTableData(days);
      matchStatEl.textContent = "匹配 " + res.items.length + " / " + res.totalRows + " 行";
    } else {
      colPanel.style.display = "none";
    }
  }

  function resolveField(target) {
    if (!target || bar.contains(target)) return null;
    if (target.nodeType !== 1) target = target.parentElement;
    if (!target) return null;
    if (target.hasAttribute("data-smol-pickable")) return target;
    var lbl = target.closest ? target.closest("label") : null;
    if (lbl && !lbl.closest("tr[data-smol-col-row]")) {
      if (lbl.htmlFor) {
        var forEl = document.getElementById(lbl.htmlFor);
        if (forEl && forEl.hasAttribute("data-smol-pickable")) return forEl;
      }
      var inner = lbl.querySelector("[data-smol-pickable]");
      if (inner) return inner;
    }
    return null;
  }

  function resolveCol(target) {
    if (!target || bar.contains(target)) return null;
    if (target.nodeType !== 1) target = target.parentElement;
    if (!target) return null;
    var el = target.closest ? target.closest("[data-smol-col-pick],[data-smol-col-head]") : null;
    if (!el) return null;
    var raw = el.getAttribute("data-smol-col-pick") || el.getAttribute("data-smol-col-head");
    if (!raw) return null;
    var parts = raw.split(":");
    return { tIdx: +parts[0], cIdx: +parts[1] };
  }

  function toggleCol(tIdx, cIdx) {
    var k = colKey(tIdx, cIdx);
    if (pickedCols[k]) delete pickedCols[k];
    else pickedCols[k] = true;
    paintCol(tIdx, cIdx);
    updateBar();
  }

  function onMouseDown(e) {
    if (resolveField(e.target) || resolveCol(e.target)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  function onClick(e) {
    var col = resolveCol(e.target);
    if (col) {
      e.preventDefault();
      e.stopPropagation();
      toggleCol(col.tIdx, col.cIdx);
      return;
    }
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
      if (active && bar.contains(active) && active !== btnGo && active !== daysInput) return;
      e.preventDefault();
      if (totalPickedCols() > 0 && active === daysInput) {
        executeCopyText();
      } else {
        executeCopy();
      }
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
    for (var tc = 0; tc < touchedCells.length; tc++) {
      var cell = touchedCells[tc];
      var cl = (cell.getAttribute("data-smol-cell-look") || "|").split("|");
      cell.style.outline = cl[0];
      cell.style.background = cl[1];
      cell.removeAttribute("data-smol-cell-look");
    }
    for (var pt = 0; pt < pickTables.length; pt++) {
      var tInfo = pickTables[pt];
      if (tInfo.checkRow && tInfo.checkRow.parentNode) {
        tInfo.checkRow.parentNode.removeChild(tInfo.checkRow);
      }
      for (var hc = 0; hc < tInfo.headerRow.cells.length; hc++) {
        tInfo.headerRow.cells[hc].removeAttribute("data-smol-col-head");
      }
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

  function executeCopyText() {
    var days = getDaysValue();
    var res = collectTableData(days);
    var txt = formatLLMText(document.title.trim(), res.items, res.totalRows, days);
    cleanup();
    var clip = copyTextToClipboard(txt);
    var scope = days > 0 ? ("最近 " + days + " 天") : "全部日期";
    showToast("已提取 <b>" + res.colCount + "</b> 列、<b>" + res.items.length + "</b> / " + res.totalRows + " 条（" + scope + "）<br>" +
      "<small>" + (clip ? "已复制为可读文本，可直接粘贴到 AI 总结。" : "没能复制到剪贴板。") + "</small>" +
      "<br><small style='color:#888'>复制本页 版本 " + UPDATED + "</small>");
  }

  if (btnLast) {
    btnLast.onclick = function () {
      var names = loadLast();
      if (!names.length) return;
      picked = {};
      for (var k = 0; k < names.length; k++) picked[names[k]] = true;
      paintAll();
      updateBar();
    };
  }

  if (btnAll) {
    btnAll.onclick = function () {
      var selectAll = pickedList().length !== uniqueNames.length;
      picked = {};
      if (selectAll) {
        for (var k = 0; k < uniqueNames.length; k++) picked[uniqueNames[k]] = true;
      }
      paintAll();
      updateBar();
    };
  }

  daysInput.oninput = updateBar;
  btnRead.onclick = openReaderMode;
  btnCopyText.onclick = executeCopyText;
  btnClearCols.onclick = function () {
    var keys = Object.keys(pickedCols);
    pickedCols = {};
    for (var k = 0; k < keys.length; k++) {
      var p = keys[k].split(":");
      paintCol(+p[0], +p[1]);
    }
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
