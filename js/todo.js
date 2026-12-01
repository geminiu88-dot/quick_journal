// The 日常清单 tab: codes from the bosses, status rules, the kanban and its cards.
"use strict";
// ---------- 日常清单: the coded to-do list from the bosses ----------
// A code is MMDD + letter + "-" + the day's number, anywhere in the message: 1019G-02, 1019-02.
// The letter says who sent it. These are group B01's letters (other groups may differ): change only this table.
// sheet = which 01 sheet of the Excel; row = which 02新增统计 row counts it.
// The big boss is everyone's direct boss too: G (to the whole group) goes on the 直接上级 sheet,
// no letter (to one person) on his own sheet, 01间接上级.
const SOURCES = {
  "":  { name: "大老板",   sheet: "indirect", row: "B1" },
  "G": { name: "大老板(全组)", sheet: "direct", row: "A2" },
  "A": { name: "组长",     sheet: "direct",   row: "A1" },
  "Z": { name: "全组通知", sheet: "direct",   row: "A2" },
  "X": { name: "小组通知", sheet: "direct",   row: "A3" },
};
const CODE_FIND = /(\d{4})([A-Za-z]?)-(\d{1,3})(?!\d)/g;
const CODE_RE = /^(\d{4})([A-Z]?)-(\d{1,3})$/;
const STAT_ROWS = [["A1", "A来自直接上级-单独通知"], ["A2", "A来自直接上级-全组大群通知"], ["A3", "A来自直接上级-组内组小群通知"], ["A", "A来自直接上级-汇总"],
  ["B1", "B来自间接上级-单独通知"], ["B2", "B来自间接上级-全组大群通知"], ["B3", "B来自间接上级-组内组小群通知"], ["B", "B来自间接上级-汇总"]];
// without a 01间接上级 sheet there are no B (间接上级) rows: a code with no letter counts as A1 单独通知
const statRow = src => !hasBoss() && /^B/.test(src.row) ? "A" + src.row.slice(1) : src.row;
const WORKDAYS = [1, 2, 3, 4, 5];   // Mon..Fri get a number in 02新增统计 (0 when nothing came in); Sat/Sun stay empty (owner, 2026-11-26)
const TEMPLATE_KEY = "journal-xlsx-template";
// the parts an Excel part points to (its .rels file), and a target path made absolute
function partRels(B, file) { const r = file.replace(/([^/]+)$/, "_rels/$1.rels"); return B.get(r) ? [...xml(B.text(r)).getElementsByTagName("Relationship")] : []; }
function partPath(from, t) { if (t.startsWith("/")) return t.slice(1); const parts = from.split("/").slice(0, -1); t.split("/").forEach(p => { if (p === "..") parts.pop(); else if (p !== ".") parts.push(p); }); return parts.join("/"); }
// Excel comments of a sheet: row number -> text
function sheetComments(B, sheet) {
  const out = {};
  partRels(B, sheet.file).filter(r => /\/comments$/.test(r.getAttribute("Type"))).forEach(r => {
    const f = partPath(sheet.file, r.getAttribute("Target")); if (!B.get(f)) return;
    [...xml(B.text(f)).getElementsByTagNameNS("*", "comment")].forEach(c => {
      const row = +c.getAttribute("ref").replace(/^[A-Z]+/, ""), t = [...c.getElementsByTagNameNS("*", "t")].map(e => e.textContent).join("").trim();
      if (t) out[row] = (out[row] ? out[row] + "\n" : "") + t;
    });
  });
  return out;
}
// the kanban columns: the two 01 sheets, then one per F tracking sheet (its sheet name is the key)
const LISTS = { direct: "直接上级", indirect: "间接上级 · 大老板" };

// which sheet an item goes on: the sheet it was imported from, else by its letter
// a file without a 01间接上级 sheet has no big-boss list: those items go on 01直接上级 (owner, 2026-11-26)
const hasBoss = () => TD().hasBoss !== false;
// The two 01 sheets follow the code's letter, whatever sheet a task was on in the imported file (owner, 2026-11-27):
// no letter -> 01间接上级, G/A/Z/X -> 01直接上级. A task from the file whose code can't be read (old styles like
// 1117T01, or no date like G20-014) goes on its own sheet, UNREAD_SHEET: not counted, not shown on the kanban.
// x.sheet = the sheet the task came from (direct / indirect / unread / an F sheet's name), x.srcRow = its row there.
const LIST01 = ["direct", "indirect", "unread"];
const UNREAD_SHEET = "旧编码-无法识别";
function sheetOf(x) {
  if (x.sheet && !LIST01.includes(x.sheet)) return x.sheet;          // F tracking sheets keep their own list
  const s = source(x.code);
  if (!s) return x.imported ? "unread" : "direct";                    // a pasted task with a bad code stays visible (red) to be fixed
  return s.sheet === "indirect" && !hasBoss() ? "direct" : s.sheet;
}
const isF = x => !LIST01.includes(sheetOf(x));
function TD() {
  if (!S.todo) S.todo = { items: [], sends: [], statsBase: {} };
  delete S.todo.openLog;          // a daily count of open tasks, never read (removed 2026-12-01)
  // file name = your own part (editable) + "-" + today's date, e.g. 日常清单-B01组-15.Arthur-20261019.xlsx
  if (S.todo.fileBase == null) S.todo.fileBase = S.todo.team && S.todo.name ? `日常清单-${S.todo.team}-${S.todo.name}` : "日常清单-B01组-姓名";
  return S.todo;
}
const fileDate = () => DAY.getFullYear() + T();
const fileName = () => TD().fileBase.trim() + "-" + fileDate() + ".xlsx";
function source(code) { const m = (code || "").trim().toUpperCase().match(CODE_RE); return m ? SOURCES[m[2]] : null; }
function noteLines(x) { return x.notes.split("\n").map(l => l.trim()).filter(Boolean); }
// 须知 5: OK = last note line ends with X; G = a note line starts with today's date; otherwise empty
function status(x) {
  const ls = noteLines(x);
  if (ls.length && /[Xx]$/.test(ls[ls.length - 1])) return "OK";
  if (x.keptOk) return "OK";      // closed in the imported file before the X rule: its 状态 column said OK
  return ls.some(l => l.startsWith(T())) ? "G" : "";
}
function planOf(x) { const ls = noteLines(x); const m = ls.length && ls[ls.length - 1].match(/(\d{4})$/); return m ? m[1] : ""; }
// the plan date is the first such date on or after the day of the line it ends
function planDate(x) {
  const ls = noteLines(x), last = ls[ls.length - 1] || "", md = planOf(x);
  if (!md || last.length <= 4) return null;
  if (md === FOREVER) return new Date(9999, 0, 1);
  const from = pastDate(last.slice(0, 4), DAY) || DAY;
  let d = new Date(from.getFullYear(), +md.slice(0, 2) - 1, +md.slice(2));
  if (d.getMonth() !== +md.slice(0, 2) - 1) return null;
  if (d < from) d = new Date(from.getFullYear() + 1, +md.slice(0, 2) - 1, +md.slice(2));
  return d;
}
// 打X登记日期 = the date the X line starts with (typed by hand or by 完成), else the journal's day (owner, 2026-12-01)
// 先前已传 (须知 6) as on the journal's day: the imported file said 1, or it was closed before that day (owner, 2026-12-01;
// worked out, not stored, so going back to an earlier day gives that day's answer). x.sent = what the file said.
const sentOn = x => !!x.sent || (status(x) === "OK" && !!x.xDate && x.xDate < today());
function syncOk(x) {
  if (status(x) !== "OK") { x.xDate = ""; return; }
  const ls = noteLines(x), last = ls[ls.length - 1] || "";
  const d = /[Xx]$/.test(last) && /^\d{4}/.test(last) ? lineDate(last.slice(0, 4), codeDate(x)) : null;
  if (d) x.xDate = iso(d); else if (!x.xDate) x.xDate = today();
}
// a 4-digit note date (MMDD) as a day: the first such day on or after the task came in
function lineDate(md, from) {
  const ref = from || DAY, d = new Date(ref.getFullYear(), +md.slice(0, 2) - 1, +md.slice(2));
  if (isNaN(d) || d.getMonth() !== +md.slice(0, 2) - 1) return null;
  return d < ref ? new Date(ref.getFullYear() + 1, +md.slice(0, 2) - 1, +md.slice(2)) : d;
}
// open on a day = came in by then and not closed by then (the 未结 count and the Excel's 未完成 rows)
function openOn(x, d) {
  const came = x.got ? fromIso(x.got) : codeDate(x), shut = closedOn(x);
  return !!came && came <= d && (!shut || shut > d);
}
// MMDD -> the latest such date on or before ref (a code is never from the future)
function pastDate(md, ref) {
  if (!/^\d{4}$/.test(md)) return null;
  let d = new Date(ref.getFullYear(), +md.slice(0, 2) - 1, +md.slice(2));
  if (d.getMonth() !== +md.slice(0, 2) - 1) return null;
  if (d > ref) d = new Date(ref.getFullYear() - 1, +md.slice(0, 2) - 1, +md.slice(2));
  return d;
}
function codeDate(x) { return pastDate(x.code.slice(0, 4), fromIso(x.got || today())); }
// what needs doing now (puts the card on top of its column), then format slips (shown, not urgent)
function problems(x) { return [...duty(x), ...slips(x)]; }
function slips(x) {
  if (x.keptOk || (sentOn(x) && status(x) === "OK")) return [];      // history: left as it was
  const p = [];
  if (!isF(x) && !source(x.code)) p.push("编码格式不对（如 1019G-02）");
  if (!isF(x) && !x.desc.trim()) p.push("没有描述");
  // a "见批注" line points at an Excel comment (shown on the card): not a slip
  if (noteLines(x).some(l => !/^\d{4}/.test(l) && !l.includes("见批注"))) p.push("备注每行要以日期开头");
  return p;
}
// F sheets say in their name which weekdays they are reviewed: F1立体模具缝周1周4 = Monday and Thursday
function fDays(name) { return [...name.matchAll(/周([1-7])/g)].map(m => +m[1] % 7); }
function lastDue(days) { const d = new Date(DAY); while (!days.includes(d.getDay())) d.setDate(d.getDate() - 1); return d; }
function lastNoteDate(x) { const ls = noteLines(x).filter(l => /^\d{4}/.test(l)); return ls.length ? pastDate(ls[ls.length - 1].slice(0, 4), DAY) : null; }
function duty(x) {
  const p = [];
  if (status(x) !== "OK") {
    const days = isF(x) ? fDays(sheetOf(x)) : [];
    if (days.length) {
      const due = lastDue(days), last = lastNoteDate(x);
      if (!last || last < due) p.push(mmdd(due) + " 该回顾更新" + (last ? "（上次 " + mmdd(last) + "）" : ""));
      return p;
    }
    const d = planDate(x);
    if (!d) p.push("最后一行末尾要写计划日期");
    else if (d <= DAY) p.push(d < DAY ? "计划日期 " + planOf(x) + " 已过" : "计划今天到期");
    if (noteLines(x).length && /^\d{4}$/.test(noteLines(x).slice(-1)[0])) p.push("今天还没写做了什么");
    else if (!noteLines(x).length) p.push("还没有记录");
  }
  return p;
}
// numbers for the journal's 组内日常清单表 line
// tdIn/tdDone/tdOpen = 01直接上级 (the group list); tdBIn/tdBDone/tdBOpen = 01间接上级 (the big boss's list)
function todoCount(k) {
  const boss = /^tdB/.test(k); k = k.replace(/^tdB/, "td");
  const it = TD().items.filter(x => sheetOf(x) === (boss ? "indirect" : "direct"));
  if (k === "tdIn") return it.filter(x => x.got === today()).length;
  if (k === "tdDone") return it.filter(x => x.xDate === today()).length;
  if (k === "tdOpen") return it.filter(x => openOn(x, DAY)).length;        // as on the journal's day (owner, 2026-12-01)
  // 传递: sent today = the time; else nothing to send (无传) when nothing came in or closed today, except on Mondays: the
  // list is sent every Monday no matter what (owner, 2026-12-01); else 未传. Both lists are in the same file.
  const s = TD().sends.filter(s => s.day === today());
  if (s.length) return s[s.length - 1].time.replace(":", "：") + "已传";
  const n = c => todoCount((boss ? "tdB" : "td") + c);
  return DAY.getDay() !== 1 && !n("In") && !n("Done") ? "无传" : "未传";
}

// ---------- pasting boss messages ----------
// Every line holding a code starts a new item; lines before/after belong to the item above.
function parseMessages(text) {
  const out = []; let cur = null;
  text.split(/\r?\n/).forEach(l => {
    const s = l.trim(); if (!s) return;
    const codes = [...s.matchAll(CODE_FIND)];
    if (codes.length) {
      const m = codes[0];
      cur = { code: m[1] + m[2].toUpperCase() + "-" + m[3].padStart(2, "0"),
        desc: s.replace(m[0], "").replace(/^[\s:：,，、.。]+|[\s:：,，、]+$/g, "").replace(/[（(]\s*[）)]/g, "").replace(/\s{2,}/g, " ").replace(/([，,、；;])(\s*[，,、；;])+/g, "$1") };
      out.push(cur);
    } else if (cur) cur.desc += (cur.desc ? " " : "") + s;
    else out.push(cur = { code: "", desc: s });
  });
  return out;
}

// ---------- the to-do tab ----------
// Kanban: one column per list (直接上级, 间接上级 · 大老板, each F sheet in use), side by side.
// In each column: needs attention on top, then in progress, then closed today / not sent yet;
// closed and already sent ones fold away at the bottom (only on request: there can be thousands).
const todoEl = document.getElementById("todo");
let search = "", openFolds = {};
const FOLD_STEP = 30;
function columns() {
  const td = TD(), keys = Object.keys(LISTS).filter(k => k !== "indirect" || hasBoss());
  (td.fsheets || []).forEach(f => { if (td.items.some(x => sheetOf(x) === f.name)) keys.push(f.name); });
  return keys;
}
function matches(x) {
  if (!search) return true;
  const q = search.toLowerCase();
  return [x.code, x.desc, x.notes, (x.cats || []).join(" ")].some(t => (t || "").toLowerCase().includes(q));
}
function renderTodo() {
  const td = TD(); todoEl.innerHTML = "";
  const head = el("div", "todohead");
  const fn = el("span", "fname"); fn.contentEditable = "plaintext-only"; fn.textContent = td.fileBase; fn.dataset.ph = "日常清单-组-姓名";
  fn.title = "文件名（可以改）；后面的日期每天自动更新";
  fn.addEventListener("input", () => { td.fileBase = fn.textContent.replace(/[\\/:*?"<>|\n]/g, ""); clearTimeout(saveTimer); saveTimer = setTimeout(save, 300); });
  fn.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); fn.blur(); } });
  head.append("文件名 ", fn, el("span", "calc", "-" + fileDate() + ".xlsx"));

  // paste box: one line until you click into it
  const add = el("div", "addbox");
  const ta = el("textarea"); ta.rows = 1; ta.placeholder = "粘贴上级带编码的消息（可以几条），如 1019G-02 …";
  ta.addEventListener("focus", () => { ta.rows = 5; });
  ta.addEventListener("blur", () => { if (!ta.value.trim()) ta.rows = 1; });
  const b = el("button", "main", "加入清单");
  b.addEventListener("click", () => {
    const msgs = parseMessages(ta.value); let added = 0, dup = [];
    msgs.forEach(m => {
      // the same code from an earlier year is a different item: compare the dates too
      const d = pastDate(m.code.slice(0, 4), DAY);
      if (m.code && td.items.some(x => x.code.trim().toUpperCase() === m.code && +codeDate(x) === +d)) { dup.push(m.code); return; }
      td.items.push({ code: m.code, desc: m.desc, notes: T() + "已查收", xDate: "", sent: 0, got: today() }); added++; td.tally = tasksTally() + 1;   // first action line: received (owner, 2026-11-26)
    });
    ta.value = ""; save(); renderTodo(); refresh();
    toast("加入 " + added + " 条" + (dup.length ? "；已在清单里：" + dup.join("，") : ""));
  });
  add.append(ta, b); head.append(add);
  const find = el("input"); find.type = "search"; find.placeholder = "搜索（编码 / 描述 / 备注，也搜已收官）"; find.value = search; find.className = "find";
  find.addEventListener("input", () => { search = find.value.trim(); renderCols(); });
  const counts = el("span", "legend"); counts.id = "todoCounts";
  head.append(find, counts); showCounts();
  todoEl.append(head);
  const cols = el("div", "todocols"); cols.id = "todoCols"; todoEl.append(cols);
  renderCols();
  // tasks from the file whose code can't be read (old styles): not on the kanban, not counted; a small fold at the bottom
  const old = td.items.filter(x => sheetOf(x) === "unread");
  if (old.length) {
    const det = el("details", "unread"), sum = el("summary", "legend", `旧编码（读不出日期/来源，不计数，下载时放在“${UNREAD_SHEET}”子表）：${old.length} 条`);
    det.append(sum);
    det.addEventListener("toggle", () => {
      if (!det.open || det.childElementCount > 1) return;
      old.forEach(x => det.append(el("div", "legend", `${x.code}　${status(x) || "未结"}　${x.desc.replace(/\s+/g, " ").slice(0, 60)}`)));
    });
    todoEl.append(det);
  }
  if ((td.fsheets || []).length) loadImages();
}
function renderCols() {
  const td = TD(), cols = document.getElementById("todoCols"); if (!cols) return;
  cols.innerHTML = "";
  const order = (a, b) => (a.ord ?? 1e9) - (b.ord ?? 1e9) || (codeDate(a) || 0) - (codeDate(b) || 0) || a.code.localeCompare(b.code);
  columns().forEach(key => {
    const items = td.items.filter(x => sheetOf(x) === key && matches(x)).sort(order);
    const closed = x => status(x) === "OK";
    const urgent = items.filter(x => !closed(x) && duty(x).length);
    const going = items.filter(x => !closed(x) && !duty(x).length);
    const done = items.filter(x => closed(x) && !sentOn(x));
    const sent = items.filter(x => closed(x) && sentOn(x)).reverse();   // newest first
    const col = el("div", "todocol");
    const h = el("h3", "", (LISTS[key] || key) + " ");
    h.append(el("span", "legend", `未结 ${urgent.length + going.length}`));
    col.append(h);
    const part = (title, list, cls) => {
      if (!list.length) return;
      col.append(el("div", "part " + cls, title + "（" + list.length + "）"));
      list.forEach(x => col.append(card(x)));
    };
    part("要处理：逾期 / 没记录", urgent, "hot");
    part("进行中", going, "");
    part("已收官，还没传", done, "");
    if (!urgent.length && !going.length && !done.length) col.append(el("p", "legend", "没有未结的事项。"));
    if (sent.length) {
      // folded unless searching; opened: 30 at a time
      const fold = el("details", "fold"); fold.open = !!search || !!openFolds[key];
      fold.append(el("summary", "", "已收官、已传（" + sent.length + "）"));
      const body = el("div");
      const more = n => {
        sent.slice(body.childElementCount, n).forEach(x => body.append(card(x)));
        moreBtn.hidden = body.childElementCount >= sent.length;
      };
      const moreBtn = el("button", "more", "再显示 " + FOLD_STEP + " 条");
      moreBtn.addEventListener("click", () => more(body.childElementCount + FOLD_STEP));
      fold.addEventListener("toggle", () => { openFolds[key] = fold.open; if (fold.open && !body.childElementCount) more(FOLD_STEP); });
      fold.append(body, moreBtn);
      if (fold.open) more(FOLD_STEP);
      col.append(fold);
    }
    cols.append(col);
  });
}
function showCounts() {
  const c = document.getElementById("todoCounts");
  if (c) c.textContent = `直接上级：未结 ${todoCount("tdOpen")} · 今天收到 ${todoCount("tdIn")} · 今天完成 ${todoCount("tdDone")}` +
    (DAILY[1].show() ? `　大老板：未结 ${todoCount("tdBOpen")} · 今天收到 ${todoCount("tdBIn")} · 今天完成 ${todoCount("tdBDone")}` : "") + ` · 传递：${todoCount("tdSent")}`;
}
// pictures of the F sheets come from the stored Excel: read once per page load
let IMAGES = null, imagesLoading = false;
async function loadImages() {
  if (IMAGES || imagesLoading) return;
  imagesLoading = true;
  try {
    const B = book(await unzip((await templateBytes()).buffer)), out = {};
    const MIME = { png: "image/png", jpeg: "image/jpeg", jpg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", webp: "image/webp" };
    const relsOf = f => partRels(B, f), resolve = partPath;
    B.sheets.filter(sh => /^F\d/.test(sh.name)).forEach(sh => {
      relsOf(sh.file).filter(r => /\/drawing$/.test(r.getAttribute("Type"))).forEach(r => {
        const dfile = resolve(sh.file, r.getAttribute("Target")); if (!B.get(dfile)) return;
        const media = {}; relsOf(dfile).forEach(m => { media[m.getAttribute("Id")] = resolve(dfile, m.getAttribute("Target")); });
        const d = xml(B.text(dfile));
        [...d.getElementsByTagNameNS("*", "twoCellAnchor"), ...d.getElementsByTagNameNS("*", "oneCellAnchor")].forEach(a => {
          const from = a.getElementsByTagNameNS("*", "from")[0], blip = a.getElementsByTagNameNS("*", "blip")[0];
          if (!from || !blip) return;
          const row = +from.getElementsByTagNameNS("*", "row")[0].textContent + 1, f = B.get(media[blip.getAttributeNS(RNS, "embed")]);
          const type = f && MIME[f.name.split(".").pop().toLowerCase()]; if (!type) return;
          ((out[sh.name] ||= {})[row] ||= []).push(URL.createObjectURL(new Blob([f.data], { type })));
        });
      });
    });
    IMAGES = out; if (document.body.dataset.tab === "todo") renderCols();
  } catch (e) { IMAGES = {}; }
  imagesLoading = false;
}
// a plan date box (4 digits, MMDD) spells out the date it means next to it, to check (owner, 2026-11-26);
// returns the date when it is a real day, else ""
function sayPlan(value, said, forever) {
  const v = value.trim();
  if (forever && v === FOREVER) { said.textContent = "长期，没有期限"; said.classList.remove("bad"); return v; }
  const d = mmddToDate(v, DAY), ok = d && d.getDate() === +v.slice(2);
  const days = ok ? Math.round((d - DAY) / 864e5) : 0;
  said.textContent = !v ? "" : !/^\d{4}$/.test(v) ? "要4位数字，如 1130" : !ok ? "没有这一天" :
    (d.getMonth() + 1) + "月" + d.getDate() + "日 周" + "日一二三四五六"[d.getDay()] + (days > 0 ? "，还有" + days + "天" : "，要晚于今天");
  said.classList.toggle("bad", !!v && !(ok && days > 0));
  return ok ? v : "";
}
// the last record line: its date at the start, the plan date at the end ("1126已查收，等回复1130"), X when closed
// 9999 as a to-do plan date = kept open with no deadline (owner, 2026-11-26)
const FOREVER = "9999";
function lastLine(x) { const ls = noteLines(x); return ls[ls.length - 1] || ""; }
function linePlan(l) { const m = l.length >= 8 && l.match(/^\d{4}.*?(\d{4})$/); return m ? m[1] : ""; }
function card(x) {
  const td = TD(), box = el("div", "card"), f = isF(x);
  const top = el("div", "cardtop");
  const code = el("span", "code"); code.contentEditable = "plaintext-only"; code.textContent = x.code; code.dataset.ph = "编码";
  const who = el("span", "chip");
  const desc = el("div", "desc clamp"); desc.contentEditable = "plaintext-only"; desc.textContent = x.desc; desc.dataset.ph = "描述";
  const st = el("span", "chip st");
  // rows that came from the Excel stay (they are its history); only items added here can be deleted
  const del = x.srcRow ? "" : xBtn("删除", () => { if (confirm("删除 " + x.code + "？")) { td.items.splice(td.items.indexOf(x), 1); td.tally = tasksTally() - 1; save(); renderTodo(); refresh(); } });
  if (f) {
    (x.cats || []).filter(Boolean).forEach(c => top.append(el("span", "chip", c)));
    if (x.entered) top.append(el("span", "legend", mmdd(fromIso(x.entered)) + "入表"));
    top.append(st);
  } else { top.append(code, who, st); if (del) box.append(del); }
  // the description gets the card's full width, 3 lines until you click into it
  desc.addEventListener("focus", () => desc.classList.remove("clamp"));
  desc.addEventListener("blur", () => desc.classList.add("clamp"));
  box.append(top);
  if (!f || x.desc.trim()) box.append(desc);     // F rows often have only a picture
  const pics = f && IMAGES && (IMAGES[sheetOf(x)] || {})[x.srcRow];
  if (pics) { const p = el("div", "pics"); pics.forEach(u => { const i = el("img"); i.src = u; i.addEventListener("click", () => window.open(u)); p.append(i); }); box.append(p); }
  // only the last 4 record lines show; older ones behind 展开 (they stay in the item and the Excel)
  const SHOW_LINES = 4;
  const notes = el("textarea", "notes"); notes.rows = 1;
  const older = el("span", "older"); let expanded = false, hidden = [];
  const btns = el("div", "cardbtns");
  const upd = el("button", "", "今日更新");
  const done = el("button", "", "收官 X");
  const prob = el("span", "prob");
  // same bar as the journal: last line's date -> plan date at the end of the last line (owner, 2026-11-26)
  const from = el("span", "legend"), closedX = el("b", "", "X");
  const plan = el("input", "short"); plan.inputMode = "numeric"; plan.maxLength = 4; plan.placeholder = "计划MMDD";
  plan.title = "计划日期：写在最后一行末尾，4位数字，如 1130（要晚于今天）；9999 = 长期，没有期限";
  const said = el("span", "pdate");
  const bar = () => {
    const l = lastLine(x), shut = /[Xx]$/.test(l);
    from.textContent = /^\d{4}/.test(l) ? l.slice(0, 4) : "—";
    plan.hidden = said.hidden = shut; closedX.hidden = !shut;
    if (document.activeElement !== plan) plan.value = linePlan(l);
    sayPlan(plan.value, said, true);
  };
  plan.addEventListener("input", () => {
    const v = sayPlan(plan.value, said, true); if (!v) return;
    const ls = x.notes.replace(/\s+$/, "").split("\n"), l = ls[ls.length - 1].trim();
    ls[ls.length - 1] = !l ? T() + v : linePlan(l) ? l.slice(0, -4) + v : l + v;
    x.notes = ls.join("\n"); x.keptOk = false; paint(); changedItem();
  });
  btns.append(from, el("span", "arrow", "→"), plan, said, closedX, upd, done, prob);
  if (x.comment) { const c = el("details", "cmt"); c.append(el("summary", "", "Excel 批注"), el("pre", "", x.comment)); box.append(c); }
  box.append(older, notes, btns);

  const fit = () => { notes.style.height = "auto"; notes.style.height = notes.scrollHeight + 2 + "px"; };
  const paint = () => {
    const ls = x.notes.replace(/\s+$/, "").split("\n"), k = expanded ? 0 : Math.max(0, ls.length - SHOW_LINES);
    hidden = ls.slice(0, k); notes.value = ls.slice(k).join("\n");
    older.textContent = expanded ? "▲ 收起" : "▼ 展开更早的 " + hidden.length + " 条记录";
    older.hidden = !expanded && !hidden.length; fit(); bar();
  };
  older.addEventListener("click", () => { expanded = !expanded; paint(); });
  const show = () => {
    const s = source(x.code), stat = status(x);
    who.textContent = s ? s.name : sentOn(x) ? "" : "?"; who.hidden = !who.textContent;   // old code shapes in the history: no chip
    st.textContent = stat || "未结"; st.dataset.s = stat;
    const p = problems(x); prob.textContent = p.join("；");
    box.classList.toggle("bad", duty(x).length > 0); box.classList.toggle("ok", stat === "OK");
  };
  const changedItem = () => { x.edited = true; syncOk(x); show(); showCounts(); refresh(); clearTimeout(saveTimer); saveTimer = setTimeout(save, 300); };
  code.addEventListener("input", () => { x.code = code.textContent.trim().toUpperCase(); changedItem(); });
  desc.addEventListener("input", () => { x.desc = desc.textContent; changedItem(); });
  [code, desc].forEach(e => e.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); e.blur(); } }));
  notes.addEventListener("input", () => { x.notes = [...hidden, notes.value].join("\n"); x.keptOk = false; fit(); bar(); changedItem(); });
  const appendLine = s => { x.notes = x.notes.replace(/\s+$/, "") + (x.notes.trim() ? "\n" : "") + s; x.keptOk = false; paint(); changedItem(); };
  upd.addEventListener("click", () => {
    const ls = noteLines(x);
    if (!(ls.length && ls[ls.length - 1] === T())) appendLine(T());
    notes.focus(); notes.setSelectionRange(notes.value.length, notes.value.length);
  });
  done.addEventListener("click", () => {
    const ls = noteLines(x), last = ls[ls.length - 1] || "";
    if (/[Xx]$/.test(last)) return;
    if (last.startsWith(T()) && last.length > 4) { x.notes = x.notes.replace(/\s+$/, "").replace(/\d{4}$/, "") + "。X"; paint(); changedItem(); }
    else { if (last === T()) x.notes = x.notes.replace(/\s+$/, "").slice(0, -4).replace(/\s+$/, ""); appendLine(T() + "已处理。X"); }
    const i = notes.value.lastIndexOf("已处理"); if (i >= 0) { notes.focus(); notes.setSelectionRange(i, i + 3); }
  });
  show(); paint(); setTimeout(fit);
  return box;
}
