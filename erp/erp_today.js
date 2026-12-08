// 填今天: puts today's date (MMdd, e.g. 1125) at the start of every big
// text box (textarea, the ones with the drag corner) that can be typed in.
// Runs as a bookmark: comments only on lines of their own.
// A box that already starts with a date gets today's instead (0721... ->
// 1125..., 20261119... -> 20261125...). Empty boxes (or only spaces) are
// left alone (owner, 2026-11-30; before that they got just the date).
// Grey / read-only boxes are left alone too.
// Each changed box gets a yellow frame and a note with its old text;
// clicking the note puts it back. Never presses save.
function erpToday() {
  // The day this script last changed: bump it with every change. Shown in
  // its box and on the install page, to tell an old bookmark from a new one.
  var UPDATED = "2026-11-30";
  var oldNotes = document.querySelectorAll(".smol-today-note, #smol-today-box");
  for (var j = 0; j < oldNotes.length; j++) oldNotes[j].remove();
  var framed = document.querySelectorAll("[data-smol-today]");
  for (var f = 0; f < framed.length; f++) unframe(framed[f]);

  // A frame remembers the box's own look, to put it back on undo.
  function unframe(el) {
    var look = (el.getAttribute("data-smol-today") || "|").split("|");
    el.style.outline = look[0];
    el.style.background = look[1];
    el.removeAttribute("data-smol-today");
  }

  var now = new Date();
  var mm = ("0" + (now.getMonth() + 1)).slice(-2);
  var dd = ("0" + now.getDate()).slice(-2);
  var today = mm + dd;
  var todayLong = now.getFullYear() + mm + dd;
  var LONG = /^(20\d\d)(0[1-9]|1[0-2])(0[1-9]|[12][0-9]|3[01])(?![0-9])/;
  var SHORT = /^(0[1-9]|1[0-2])(0[1-9]|[12][0-9]|3[01])(?![0-9])/;

  // Same test as 粘贴表单: grey (WhiteSmoke) boxes are read-only in the ERP.
  function editable(el) {
    if (!el.name || el.disabled || el.readOnly) return false;
    if (/whitesmoke/i.test(el.style.backgroundColor)) return false;
    return getComputedStyle(el).resize !== "none";
  }

  function changed(el) {
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  var done = 0;
  var count = null;

  function mark(el, oldText) {
    el.setAttribute("data-smol-today", el.style.outline + "|" + el.style.background);
    el.style.outline = "3px solid #f2c94c";
    el.style.background = "#fff9db";
    var note = document.createElement("div");
    note.className = "smol-today-note";
    note.style.cssText = "font-size:11px;color:#555;background:#fffbe6;border:1px dashed #d4a017;padding:1px 4px;margin-top:2px;white-space:pre-wrap;max-width:320px;cursor:pointer";
    note.textContent = "原: " + oldText + " (点此还原)";
    note.onclick = function () {
      el.value = oldText;
      changed(el);
      unframe(el);
      note.remove();
      done--;
      if (count) count.textContent = done;
    };
    el.insertAdjacentElement("afterend", note);
  }

  var all = document.querySelectorAll("textarea");
  for (var i = 0; i < all.length; i++) {
    var el = all[i];
    if (!editable(el)) continue;
    var oldText = el.value;
    if (oldText.trim() === "") continue;
    var text;
    if (LONG.test(oldText)) text = oldText.replace(LONG, todayLong);
    else if (SHORT.test(oldText)) text = oldText.replace(SHORT, today);
    else text = today + oldText;
    if (text === oldText) continue;
    el.value = text;
    changed(el);
    mark(el, oldText);
    done++;
  }

  var box = document.createElement("div");
  box.id = "smol-today-box";
  box.style.cssText = "position:fixed;top:8px;right:8px;z-index:99999;background:#fff;border:2px solid #333;padding:8px 12px;font:14px sans-serif;box-shadow:0 2px 8px #0004;max-width:340px";
  box.innerHTML = "填今天 " + today + ": <b></b> 个大框 (空框不填)" +
    "<br><small>黄框 = 加了日期 (下面是原文，点原文还原)。<br>还没保存: 检查后自己点保存。点此框关闭。<br><span style='color:#888'>填今天 版本 " + UPDATED + "</span></small>";
  count = box.querySelector("b");
  count.textContent = done;
  box.onclick = function () { box.remove(); };
  document.body.appendChild(box);
}
