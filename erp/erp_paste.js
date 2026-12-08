// 粘贴表单: fills the boxes copied by 复制本页 (erp_copy.js, same folder) into this
// page. Runs as a bookmark: comments only on lines of their own.
// Every box that changes gets a yellow frame and a note with its old
// value; unchanged boxes get no mark. Clicking a note puts that box back
// as it was before the paste (owner, 2026-11-25). A dropdown whose copied choice is
// missing here gets a red frame (pick it by hand: ASP.NET refuses values
// it didn't offer). Dates written MMdd (0926) become today's, also red.
// The frames and notes have no name, so the server
// never receives them; they are gone after saving. Never presses save.
function erpPaste() {
  // The day this script last changed: bump it with every change. Shown in
  // its box and on the install page, to tell an old bookmark from a new one.
  var UPDATED = "2026-12-08";
  var KEY = "smolFormCopy";
  var copy = null;
  try {
    copy = JSON.parse(localStorage.getItem(KEY) || "null");
  } catch (e) {}
  if (!copy || !copy.boxes) {
    window.alert("还没有复制: 先在原页面点 复制本页。");
    return;
  }
  var boxes = copy.boxes;
  var pickedMap = null;
  var pickedCount = 0;
  if (copy.picked && copy.picked.length) {
    pickedMap = {};
    for (var p = 0; p < copy.picked.length; p++) pickedMap[copy.picked[p]] = true;
    pickedCount = copy.picked.length;
  }

  // Pasting twice: take the old marks off first, frames too.
  var oldNotes = document.querySelectorAll(".smol-note, #smol-paste-box");
  for (var j = 0; j < oldNotes.length; j++) oldNotes[j].remove();
  var framed = document.querySelectorAll("[data-smol-frame]");
  for (var f = 0; f < framed.length; f++) unframe(framed[f]);

  // A frame remembers the box's own look, to put it back on undo.
  function unframe(el) {
    var look = (el.getAttribute("data-smol-frame") || "|").split("|");
    el.style.outline = look[0];
    el.style.background = look[1];
    el.removeAttribute("data-smol-frame");
  }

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

  function editable(el) {
    if (!el.name || el.disabled || el.readOnly || greyed(el) || skipped(el)) return false;
    return !/^(hidden|submit|button|reset|image|file)$/.test(el.type);
  }

  function changed(el) {
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function labelOf(el) {
    return el.id ? document.querySelector("label[for='" + el.id + "']") : null;
  }

  // The text next to a round choice, e.g. 单色装.
  function choiceText(el) {
    var label = labelOf(el);
    return label ? label.textContent.trim() : el.value;
  }

  // problem = text for a red mark; otherwise a yellow mark with the old value.
  // undo = how to put the box back; clicking the note runs it.
  function mark(el, oldValue, problem, undo) {
    el.setAttribute("data-smol-frame", el.style.outline + "|" + el.style.background);
    el.style.outline = problem ? "3px solid #e03131" : "3px solid #f2c94c";
    el.style.background = problem ? "#ffe3e3" : "#fff9db";
    var note = document.createElement("div");
    note.className = "smol-note";
    note.style.cssText = "font-size:11px;color:#555;background:#fffbe6;border:1px dashed #d4a017;padding:1px 4px;margin-top:2px;white-space:pre-wrap;max-width:320px";
    note.textContent = problem || "原: " + (oldValue === "" ? "(空)" : oldValue);
    if (undo) {
      note.textContent += " (点此还原)";
      note.style.cursor = "pointer";
      note.onclick = function () {
        undo();
        unframe(el);
        note.remove();
        done--;
        showCount();
      };
    }
    // A tick box or round choice: the note goes after its label, not between them.
    var label = labelOf(el);
    (label && label.previousElementSibling === el ? label : el).insertAdjacentElement("afterend", note);
  }

  // Dates written MMdd (0926) become today's, e.g. "0721翻单" -> "1029翻单"
  // (owner, 2026-10-29). Only a real month + day, not part of a longer
  // number or a decimal (3000, 844439, 0.40000000 stay).
  var now = new Date();
  var today = ("0" + (now.getMonth() + 1)).slice(-2) + ("0" + now.getDate()).slice(-2);
  var MMDD = /(^|[^0-9.])(0[1-9]|1[0-2])(0[1-9]|[12][0-9]|3[01])(?![0-9])/g;

  // Undo: a text box or dropdown gets its old value back...
  function undoValue(el, old) {
    return function () {
      el.value = old;
      changed(el);
    };
  }

  // ...a tick box its old tick, a round choice the one chosen before (or none).
  function undoChoice(el, oldChecked, wasChosen) {
    return function () {
      if (wasChosen) {
        wasChosen.checked = true;
        changed(wasChosen);
      } else {
        el.checked = oldChecked;
        changed(el);
      }
    };
  }

  var done = 0;
  var toCheck = 0;
  var redated = 0;
  var all = document.querySelectorAll("input, select, textarea");
  for (var i = 0; i < all.length; i++) {
    var el = all[i];
    if (!editable(el)) continue;
    if (pickedMap && !pickedMap[el.name]) continue;
    var key = el.type === "radio" ? el.name + "=" + el.value : el.name;
    if (!(key in boxes)) continue;
    var value = boxes[key];

    if (el.type === "checkbox" || el.type === "radio") {
      if (el.checked === value) continue;
      // A radio group: only the one that becomes chosen gets the mark.
      if (el.type === "radio" && !value) continue;
      var before = el.checked ? "已勾" : "未勾";
      var wasChosen = null;
      if (el.type === "radio") {
        before = "";
        var group = document.getElementsByName(el.name);
        for (var g = 0; g < group.length; g++) if (group[g].checked) wasChosen = group[g];
        if (wasChosen) before = choiceText(wasChosen);
      }
      el.checked = value;
      changed(el);
      mark(el, before, "", undoChoice(el, !value, wasChosen));
      done++;
    } else if (el.tagName === "SELECT") {
      if (el.value === value) continue;
      var has = false;
      for (var k = 0; k < el.options.length; k++) if (el.options[k].value === value) has = true;
      if (!has) {
        mark(el, "", "复制的选项 \"" + value + "\" 这里没有，请手选");
        toCheck++;
        continue;
      }
      var shown = el.selectedIndex >= 0 ? el.options[el.selectedIndex].text : "";
      var oldChoice = el.value;
      el.value = value;
      changed(el);
      mark(el, shown, "", undoValue(el, oldChoice));
      done++;
    } else {
      var dated = value.replace(MMDD, "$1" + today);
      if (el.value === dated) continue;
      var oldText = el.value;
      el.value = dated;
      changed(el);
      if (dated !== value) {
        mark(el, "", "日期改成今天 " + today + "，原: " + (oldText === "" ? "(空)" : oldText), undoValue(el, oldText));
        redated++;
      } else {
        mark(el, oldText, "", undoValue(el, oldText));
      }
      done++;
    }
  }

  var same = copy.page === location.pathname && copy.from === location.search;
  var box = document.createElement("div");
  box.id = "smol-paste-box";
  box.style.cssText = "position:fixed;top:8px;right:8px;z-index:99999;background:#fff;border:2px solid #333;padding:8px 12px;font:14px sans-serif;box-shadow:0 2px 8px #0004;max-width:340px";
  var count = document.createElement("span");
  box.appendChild(count);
  var rest = document.createElement("span");
  box.appendChild(rest);
  rest.innerHTML = (pickedMap ? "（仅粘贴已选的 <b>" + pickedCount + "</b> 个框）" : "") +
    (toCheck ? "，<b style='color:#e03131'>" + toCheck + "</b> 处要手选" : "") +
    (redated ? "<br><b style='color:#e03131'>" + redated + "</b> 处日期改成今天 " + today + " (红框)" : "") +
    (same ? "<br><b style='color:#e03131'>这就是复制的那一页</b>" : "") +
    (copy.page !== location.pathname ? "<br><b style='color:#e03131'>注意: 复制的是另一种页面</b>" : "") +
    "<br><small>复制于 " + copy.at + "<br>黄框 = 改了 (下面是原值，点原值还原)，红框 = 日期改了或要手选，没框 = 没变。<br>还没保存: 检查后自己点保存。点此框关闭。<br><span style='color:#888'>粘贴表单 版本 " + UPDATED + "</span></small>";
  box.onclick = function () { box.remove(); };
  document.body.appendChild(box);
  showCount();

  // The count in the corner box, again after each undo.
  function showCount() {
    count.innerHTML = "已粘贴: <b>" + done + "</b> 处改动";
  }
}
