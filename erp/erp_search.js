// 🔍 search: puts a small search box above every long dropdown (15+ choices)
// of an old ERP page. Typing shows a list of the choices that contain the
// text (anywhere in the name, Chinese too) right under the box; the mouse
// or the arrow keys highlight one, a click or Enter picks it. The dropdown
// itself is never rebuilt, only its choice is set.
// Picking does NOT fire the dropdown's change event: on the ERP that event
// reloads the page (ASP.NET postback), which wiped the search boxes
// (owner, 2026-11-26: boxes stay until the page is refreshed). Whatever the
// ERP does on a change happens when the page is saved instead.
// Clicking the bookmark again removes the boxes. Runs as a bookmark, like
// erp_copy.js: comments only on lines of their own. Never presses save.
function erpSearch() {
  // The day this script last changed: bump it with every change. Shown on
  // the install page, to tell an old bookmark from a new one.
  var UPDATED = "2026-11-26";
  var MIN = 15;
  var ROWS = 12;

  var old = document.querySelectorAll("[data-smol-search]");
  if (old.length) {
    for (var o = 0; o < old.length; o++) old[o].parentNode.removeChild(old[o]);
    return;
  }

  // One style sheet for the result lists (the highlighted row is class on:
  // mouse and arrow keys move the same highlight).
  var css = document.createElement("style");
  css.setAttribute("data-smol-search", "1");
  css.textContent =
    ".smol-hits{position:absolute;z-index:99999;background:#fff;border:1px solid #1a73e8;max-height:" + (ROWS * 22) + "px;overflow-y:auto;font:13px sans-serif;color:#000;box-shadow:0 2px 6px rgba(0,0,0,.3)}" +
    ".smol-hits div{padding:2px 6px;line-height:18px;white-space:nowrap;cursor:pointer}" +
    ".smol-hits div.on{background:#1a73e8;color:#fff}" +
    ".smol-hits i{display:block;padding:2px 6px;color:#888}";
  document.head.appendChild(css);

  function setup(sel) {
    var box = document.createElement("input");
    box.setAttribute("data-smol-search", "1");
    box.placeholder = "🔍 " + sel.options.length;
    box.title = "🔍 版本 " + UPDATED;
    box.style.cssText = "display:block;margin:2px 0;padding:2px 4px;border:2px solid #1a73e8;background:#e8f0fe;color:#000;width:" + Math.max(sel.offsetWidth, 140) + "px";
    var list = document.createElement("div");
    list.className = "smol-hits";
    list.setAttribute("data-smol-search", "1");
    list.style.display = "none";
    document.body.appendChild(list);
    var on = -1;

    function hide() { list.style.display = "none"; on = -1; }

    function mark(i) {
      var rows = list.querySelectorAll("div");
      if (!rows.length) return;
      if (on >= 0 && rows[on]) rows[on].className = "";
      on = (i + rows.length) % rows.length;
      rows[on].className = "on";
      rows[on].scrollIntoView({ block: "nearest" });
    }

    function pick(index) {
      sel.selectedIndex = index;
      box.value = "";
      hide();
      sel.style.outline = "2px solid #1a73e8";
    }

    // The list of matching choices, under the box. Every word typed must
    // be in the name, in any order.
    function show() {
      var words = box.value.toLowerCase().split(/\s+/).filter(Boolean);
      list.innerHTML = "";
      on = -1;
      if (!words.length) { hide(); return; }
      var n = 0;
      for (var k = 0; k < sel.options.length; k++) {
        var t = sel.options[k].text;
        var low = t.toLowerCase();
        if (!words.every(function (w) { return low.indexOf(w) >= 0; })) continue;
        var row = document.createElement("div");
        row.textContent = t;
        row.setAttribute("data-i", k);
        row.setAttribute("data-r", n);
        row.onmousedown = function (e) { e.preventDefault(); pick(+this.getAttribute("data-i")); };
        row.onmousemove = function () { if (on !== +this.getAttribute("data-r")) mark(+this.getAttribute("data-r")); };
        list.appendChild(row);
        n++;
      }
      if (!n) list.innerHTML = "<i>没有</i>";
      var r = box.getBoundingClientRect();
      list.style.left = (r.left + window.scrollX) + "px";
      list.style.top = (r.bottom + window.scrollY) + "px";
      list.style.minWidth = r.width + "px";
      list.style.display = "block";
      if (n) mark(0);
    }

    box.oninput = show;
    box.onfocus = show;
    box.onblur = hide;
    box.onkeydown = function (e) {
      var rows = list.querySelectorAll("div");
      if (e.key === "ArrowDown") { e.preventDefault(); mark(on + 1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); mark(on - 1); }
      else if (e.key === "Enter") {
        e.preventDefault();
        if (on >= 0 && rows[on]) pick(+rows[on].getAttribute("data-i"));
      }
      else if (e.key === "Escape") { box.value = ""; hide(); }
    };
    sel.parentNode.insertBefore(box, sel);
  }

  var sels = document.querySelectorAll("select");
  var n = 0;
  for (var s = 0; s < sels.length; s++) {
    if (sels[s].options.length >= MIN && !sels[s].disabled) { setup(sels[s]); n++; }
  }
  if (!n) alert("这页没有很长的下拉框。");
}
