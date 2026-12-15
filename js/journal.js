// The 日志 tab: fixed lines, the form on the left, the journal text on the right, a new day,
// reading a pasted journal, the toolbar. Everything is kept in this browser (localStorage).
"use strict";
// Everything the journal remembers is kept in this browser (localStorage), on this PC only.
const KEY = "journal-bc-v1";
const CATS = ["", "客诉", "欠包装", "测试未过", "进度核对", "船期预警", "品质", "会议"];
const HOUR_LABELS = ["邮件回复", "立项开发", "搜款推客", "其他开发", "定单相关", "单据", "整样", "其他事务"];


let DAY = new Date(); DAY = new Date(DAY.getFullYear(), DAY.getMonth(), DAY.getDate());
// a day picked by hand in the date box stays picked in this tab, also after a reload (owner, 2026-11-30);
// a new tab starts on today
const DAY_KEY = "journal-picked-day";
try { const p = sessionStorage.getItem(DAY_KEY); if (p && /^\d{4}-\d\d-\d\d$/.test(p)) DAY = fromIso(p); } catch (e) {}
const today = () => iso(DAY);
const T = () => mmdd(DAY);

// ---------- the fixed lines: text, {d} = journal date, {w} = weekly date, {f: box}, {c: automatic} ----------
const DAILY = [
  ["*组内日常清单表：", { d: 1 }, "当天接收", { c: "tdIn" }, "，当天完成", { c: "tdDone" }, "，未结", { c: "tdOpen" }, "，传递：", { c: "tdSent" }],
  // the big boss's own list (01间接上级), counted apart (owner, 2026-11-25); only for people who have items on it.
  // wording from the owner (2026-11-26): "*老板日常清单表：1125当天接收0，当天完成0，未结6，传递：无传"
  Object.assign(["*老板日常清单表：", { d: 1 }, "当天接收", { c: "tdBIn" }, "，当天完成", { c: "tdBDone" }, "，未结", { c: "tdBOpen" }, "，传递：", { c: "tdBSent" }],
    { auto: true, show: () => hasBoss() && TD().items.some(x => sheetOf(x) === "indirect") }),
  // the tick box 不写 on the form leaves it out of the journal only (owner, 2026-12-02; S.noBossLine, unticked at first)
  ["*接单/出货系统更新：", { d: 1 }, { f: "d2" }],
  ["*在手需下样还未下样款数：", { d: 1 }, { f: "d3" }],
  ["*客户投诉：", { d: 1 }, "/", { f: "d4n" }, "条, 知会QC/QA：", { f: "d4q" }, "条；阿文确认收到：", { f: "d4c" }, "条，今入持续关注区登记客诉：", { c: "newComplaints" }, "条"],
];
// only the values are boxes; the words around them are written by the page. {f, pre}: the text pre only when the box isn't empty
const WEEKLY = [
  ["*本周工厂意见/投诉：", { w: 1 }, "投诉", { f: "w1n" }, { f: "w1t", pre: "，" }],
  ["*本周搜款推客：", { w: 1 }, "/", { f: "w2n" }, "客", { f: "w2t" }, "，下周计划：", { f: "w2p" }],
  ["*本周来联系我们C2C3C4客/新客数：", { w: 1 }, "/", { f: "w3n" }, "客，激活：", { f: "w3a" }, "，新入系统：", { f: "w3b" }, "；系统更新自评：", { f: "w3s" }],
  ["*负责C1C2客户数：", { w: 1 }, " C1日志", { c: "c1" }, "系统", { f: "w4a" }, ", C2日志", { c: "c2" }, "系统", { f: "w4b" }, "；与系统客户总表校对时点：", { w: 1 }, "/", { f: "w4t" }, "完成"],
  ["*未结账务：", { w: 1 }, { f: "w5" }],
  ["*已投产欠包装：", { w: 1 }, "款", { f: "w6n" }, "，持续关注区登记欠包装：", { c: "欠包装" }],
  ["*测试未过：", { w: 1 }, "款", { f: "w7n" }, "，持续关注区登记：", { c: "测试未过" }],
  ["*进度核对/船期预警：", { w: 1 }, "进度核对", { f: "w8a" }, "，船期预警", { f: "w8b" }, "；持续关注区登记：进度核对", { c: "进度核对" }, "船期预警", { c: "船期预警" }],
  ["*品质关注点：", { w: 1 }, "需关注点", { f: "w9n" }, "，持续关注区登记品质：", { c: "品质" }],
  ["*待开客户会议/来访：", { w: 1 }, "客", { f: "w10n" }, "，持续关注区登记会议：", { c: "会议" }, "，系统客户来访待开会议数", { f: "w10m" }, "；系统更新自评：", { f: "w10s" }],
  ["*本周入系统订单款数：", { w: 1 }, "款", { f: "w11n" }, "，最久在手工作天数", { f: "w11d" }, "天，入系统速度自评：", { f: "w11s" }, "（", { f: "w11t" }, "）"],
  ["*系统在手设计稿-业务模块：", { w: 1 }, "已通过未下样数", { f: "w12n" }, "，下样推进时效自评：", { f: "w12s" }, "（", { f: "w12t" }, "）"],
  ["*本周下样数：", { w: 1 }, "样", { f: "w13n" }, "，最久在手工作天数", { f: "w13d" }, "天，下样速度自评：", { f: "w13s" }, "（", { f: "w13t" }, "）"],
  ["*未完试样单数：", { w: 1 }, "单", { f: "w14n" }, "，无需试样备注描述合规自评：", { f: "w14s" }],
  ["*本周超30天样单数：", { w: 1 }, "：", { f: "w15n" }, "单，上周", { f: "w15p" }, "单；本周最久已下样", { f: "w15d" },
   "天；本周本人做了哪些推动工作/自评：", { w: 1 }, { f: "w15b" }, "/自评：", { f: "w15s" }],
];
// the lines as they were before 2026-11-23 (one box per line), to carry typed values over into the new boxes
const OLD_SPECS = [
  ["*客户投诉：", { d: 1 }, { f: "d4" }, "，今入持续关注区登记客诉：", { c: 1 }, "条"],
  ["*本周工厂意见/投诉：", { w: 1 }, { f: "w1" }], ["*本周搜款推客：", { w: 1 }, { f: "w2" }], ["*本周来联系我们C2C3C4客/新客数：", { w: 1 }, { f: "w3" }],
  ["*负责C1C2客户数：", { w: 1 }, " C1日志", { c: 1 }, "系统", { f: "w4a" }, ", C2日志", { c: 1 }, "系统", { f: "w4b" }, { f: "w4c" }],
  ["*已投产欠包装：", { w: 1 }, { f: "w6" }, "，持续关注区登记欠包装：", { c: 1 }], ["*测试未过：", { w: 1 }, { f: "w7" }, "，持续关注区登记：", { c: 1 }],
  ["*品质关注点：", { w: 1 }, { f: "w9" }, "，持续关注区登记品质：", { c: 1 }],
  ["*待开客户会议/来访：", { w: 1 }, { f: "w10a" }, "，持续关注区登记会议：", { c: 1 }, { f: "w10b" }],
  ["*本周入系统订单款数：", { w: 1 }, { f: "w11" }], ["*系统在手设计稿-业务模块：", { w: 1 }, { f: "w12" }],
  ["*本周下样数：", { w: 1 }, { f: "w13" }], ["*未完试样单数：", { w: 1 }, { f: "w14" }],
];
const NOTE_RE = /[（(]仅(前道|后道|有立项)业务[）)]/g;   // the template's notes for the reader, not part of a line
function migrateFields(f) {
  if (!f) return;
  OLD_SPECS.forEach(old => {
    const keys = old.filter(p => p.f).map(p => p.f), now = [...DAILY, ...WEEKLY].find(sp => sp[0] === old[0]);
    if (!keys.some(k => k in f) || keys.every(k => now.some(p => p.f === k))) return;
    const t = old.map(p => typeof p === "string" ? p : p.f ? (f[p.f] || "") : p.c ? "0" : "0000").join("").replace(NOTE_RE, "");
    const m = (f[keys[0]] || "").trim() && t.match(specRe(now));
    if (m) now.filter(p => p.f).forEach((p, i) => { f[p.f] = (m[i + 1] || "").trim(); });
    keys.forEach(k => { if (!now.some(p => p.f === k)) delete f[k]; });
  });
  if ("w15a" in f) {   // 2026-11-23 morning: the 超30天 line had two boxes
    const t = "*本周超30天样单数：0000" + (f.w15a || "") + "0000" + (f.w15b || ""), m = t.match(specRe(WEEKLY[WEEKLY.length - 1]));
    if (m) ["w15n", "w15p", "w15d", "w15b", "w15s"].forEach((k, i) => { f[k] = (m[i + 1] || "").trim(); }); else delete f.w15b;
    delete f.w15a;
  }
}

const fieldsOf = lines => lines.flat().filter(p => p.f).map(p => p.f);

// ---------- storage ----------
function load() {
  try { const s = localStorage.getItem(KEY); if (s) return JSON.parse(s); } catch (e) {}
  return null;
}
function save() {
  if (S.weekDate === today()) S.weekSnap = counts();   // weekly numbers follow the page on the update day, then stay
  // a day is kept in 「以前的日志」 (and its own part, newDay) only when it has hours (owner, 2026-12-01)
  if (doc.childNodes.length && hasHours()) S.archive[today()] = journalText(); else delete S.archive[today()];
  const days = Object.keys(S.archive).sort(); days.slice(0, -60).forEach(d => delete S.archive[d]);
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { msg("保存失败：浏览器不让存数据", true); }
}

// ---------- saved data: its version, and bringing data saved by an older page up to date ----------
// S.v = the shape of the saved journal. upgrade() runs when the page opens, after 从备份恢复 and after 导入现有日志:
// it brings data saved by an older page up to date, once, and adds parts that are missing (日常清单, 评估单).
// Nothing else changes the shape of S: render() only draws (until 2026-12-02 these fixes ran on every redraw).
// To change the shape of S: raise DATA_VERSION and add a step for the data saved before.
const DATA_VERSION = 1;
function upgrade(s) {
  if ((s.v || 0) < 1) {
    if (!s.entries) s.entries = entriesFromHours(s.hours || []);          // typed hours, before time entries
    delete s.hours; if (s.prev) delete s.prev.hours; Object.values(s.days || {}).forEach(d => delete d.hours);
    (s.clients || []).forEach(upgradeClient);                              // quantity text, before the number boxes
    migrateFields(s.f); migrateFields(s.prev && s.prev.f);                 // one box per line, before 2026-11-23
    allItems(s).forEach(x => { delete x.edited; delete x.edits; delete x.sendDay; });   // +/- comes from the last journal (2026-12-01)
    if (s.todo) ["openLog", "importDay", "statsBase"].forEach(k => delete s.todo[k]);    // fields nobody reads (2026-12-01)
  }
  s.todo ||= { items: [], sends: [] };
  // 日常清单 file name = your own part (editable) + "-" + the date, e.g. 日常清单-B01组-15.Arthur-20261019.xlsx
  if (s.todo.fileBase == null) s.todo.fileBase = s.todo.team && s.todo.name ? `日常清单-${s.todo.team}-${s.todo.name}` : "日常清单-B01组-姓名";
  s.evals ||= { list: [], names: [], cur: null };
  s.v = DATA_VERSION;
  return s;
}
// every tracked item: reminders, 持续关注, C1无单, C2 and the items under each client's product lines
function allItems(s) { return [...(s.remind || []), ...(s.focus || []), ...(s.c1none || []), ...(s.c2 || []), ...(s.clients || []).flatMap(c => c.lines.flatMap(l => l.items))]; }

// ---------- a new day ----------
// Each day keeps its own daily boxes and 工时 entries (S.days, last 60 days; owner, 2026-12-01): picking an
// earlier day shows that day as it was, a day never opened starts empty with the last typed values as grey hints.
// The tracking lines (持续关注, clients, to-dos) are one shared list with their own dates.
// Nothing happens by itself on a new day: the weekly review is started by the 周五更新统计 button (Fridays only,
// owner, 2026-12-01: not there on Friday = not updated); week numbers follow the date (syncWeekItems).
function dayCopy() {
  const f = {}, raw = {};
  fieldsOf(DAILY).forEach(k => { if (S.f[k]) f[k] = S.f[k]; });
  DAILY.forEach(sp => { if (S.raw && S.raw[sp[0]] != null) raw[sp[0]] = S.raw[sp[0]]; });
  return JSON.parse(JSON.stringify({ f, raw, entries: S.entries || [] }));
}
function dayLoad(c) {
  fieldsOf(DAILY).forEach(k => { S.f[k] = c ? c.f[k] || "" : ""; });
  DAILY.forEach(sp => { if (S.raw) delete S.raw[sp[0]]; if (c && c.raw[sp[0]] != null) (S.raw ||= {})[sp[0]] = c.raw[sp[0]]; });
  S.entries = c ? JSON.parse(JSON.stringify(c.entries || [])) : [];
}
function newDay() {
  const cur = S.cur || S.lastDay, days = S.days ||= {};
  if (cur !== today()) {
    if (cur && hasHours()) days[cur] = dayCopy(); else if (cur) delete days[cur];
    // grey hints: the last value typed in each box on an earlier day (weekly boxes: as before, from the shared form)
    const hints = { ...((S.prev && S.prev.f) || {}) };
    Object.keys(days).filter(d => d < today()).sort().forEach(d => Object.entries(days[d].f).forEach(([k, v]) => { if (v) hints[k] = v; }));
    Object.keys(S.f).forEach(k => { if (S.f[k] && !fieldsOf(DAILY).includes(k)) hints[k] = S.f[k]; });
    S.prev = { f: hints };
    dayLoad(days[today()]);
    S.cur = today();
    Object.keys(days).sort().slice(0, -60).forEach(d => delete days[d]);
  }
  if (!S.lastDay || today() > S.lastDay) S.lastDay = today();
}

// ---------- a tracked item: its line, its plan date, its +/- ----------
// + = the item's line is not in the last journal saved before the journal's day (S.archive), word for word, the
// sign left out; - = it is. Changing a line back gives - again (owner, 2026-12-01). No earlier journal = -.
let lastJournal = { src: null, lines: null };
function lastJournalLines() {
  const d = Object.keys(S.archive || {}).filter(k => k < today()).sort().pop();
  const src = d ? S.archive[d] : null;
  if (src !== lastJournal.src) lastJournal = { src, lines: src == null ? null : new Set(src.split(/\r?\n/).map(l => l.replace(/^[+\-－–—]/, ""))) };
  return lastJournal.lines;
}
function itemBody(x, withCat) {
  const body = (withCat && x.cat ? x.cat + "：" : "") + x.text.trim();
  // "-1128 S27某项目": the space stays when the text starts with a letter or digit (else the date runs into it)
  // one rule for everyone (owner, 2026-11-26): a space after the date only before a letter or digit ("-0928 CGA…"), never before Chinese
  return x.start + (x.start && /^[A-Za-z0-9]/.test(body) ? " " : "") + body + x.plan;
}
function changedToday(x, withCat) { const prev = lastJournalLines(); return !!prev && !prev.has(itemBody(x, withCat)); }
// clicking the +/- turns it round for the journal's day only (x.flip = that day; owner, 2026-12-02); the next day the rule above again
function itemSign(x, withCat) { return changedToday(x, withCat) !== (x.flip === today()) ? "+" : "-"; }
function it(start, cat, text, plan) { return { start, cat, text, plan, closed: "" }; }
function planOk(x) {
  if (x.plan === "X") return true;
  const p = nearestDay(x.plan, DAY); return !!p && p > DAY;
}

// ---------- starting content (the template's example) ----------
function blank() {
  return { v: DATA_VERSION, entries: [], f: {}, weekDate: iso(lastFriday(DAY)), weekSnap: null,
    remind: [], focus: [], clients: [], c1none: [], c2: [], archive: {}, prev: null, lastDay: today(), cur: today(), days: {},
    todo: { items: [], sends: [], fileBase: "日常清单-B01组-姓名" }, evals: { list: [], names: [], cur: null } };
}
function seed() {
  const s = blank();
  s.entries = [[0, "MDC，TTT为主", 60], [1, "淘图", 30], [1, "整理集体图", 30], [1, "下样单", 30], [2, "给HKM挑推30款", 30],
    [3, "找温州小凉鞋新工厂", 15], [3, "下样TRT", 15], [3, "催样", 60, "+"], [4, "MDC条码处理", 30, "-"], [4, "TTS货期沟通", 30],
    [5, "TRT", 30], [6, "LFGW", 30], [7, "日志", 15], [7, "做卫生", 30]].map(([cat, text, min, sign]) => ({ cat, text, min, sign: sign || "" }));
  s.f = {
    d1: "当天接收4，当天完成3，未结2，传递：17：50已传",
    d2: "已接单未入系统：AAA/2款0.6W啥原因1029（仅前道业务）；已接单未交接后道：AAA/2款/客已下单2天（仅前道业务）；已出货未更新系统：AAA/2.5W 1029（仅后道业务）",
    d3: "款2：AAA款1，ABC款1，打算如何1029",
    d4n: "1", d4q: "1", d4c: "1",
    w1n: "2", w1t: "某厂投诉如何如何，某某厂投诉如何如何",
    w2n: "2", w2t: "AAA/22款，BBB/50款", w2p: "1客CEC1024",
    w3n: "2", w3a: "1/某国DDD", w3b: "1/某国CENTE", w3s: "5",
    w4a: "4", w4b: "1", w4t: "14:30",
    w5: "如何如何", w6n: "1", w7n: "1", w8a: "2", w8b: "1", w9n: "2",
    w10n: "1", w10m: "1", w10s: "5",
    w11n: "5", w11d: "1", w11s: "5", w11t: "",
    w12n: "2", w12s: "4", w12t: "如何如何",
    w13n: "3", w13d: "1", w13s: "5", w13t: "",
    w14n: "3", w14s: "5",
    w15n: "1", w15p: "2", w15d: "119", w15b: "如何如何", w15s: "4.5",
  };
  s.remind = [it("W" + isoWeek(DAY), "", "周一传未完日常清单表，1020已传（或：1020无未完记录），下周", "1027")];
  s.focus = [
    it("1021", "客诉", "某客投诉某事，已知会QC/QA，阿文已确认收到，1022如何如何", "1029"),
    it(T(), "客诉", "AAA如何如何，已知会QC/QA，阿文已确认收到", "1027"),
    it(T(), "欠包装", "AAA某厂1款，如何如何", "1030"),
    it("1020", "测试未过", "AAA某厂1款，如何如何", "1030"),
    it("1017", "进度核对", "ABC进度表发哪些QC，进度目前没有问题", "1024"),
    it("1017", "进度核对", "DDD进度表发哪些QC，进度目前没有问题", "1024"),
    it("1020", "船期预警", "ABC某某厂1W双客期1115交，1022做了啥，打算如何", "1029"),
    it("1017", "品质", "BBB某厂某材质，1021如何，1022如何", "1030"),
    it("1020", "品质", "某厂某材质如何，1023如何", "1028"),
    it("0913", "会议", "ABC某日来访，1020打算如何", "1029"),
    it("1013", "会议", "DDD10月23日15:00会议，1023如何如何", "X"),
    it("1014", "", "某事如何，1022如何", "1029"),
  ];
  s.focus[10].closed = today();
  s.clients = [
    { name: "ABC1", role: "前", lines: [
      { product: "鞋1", ...qtyFromText("224单80532双；225单3000双，226单5000双，估105000双"), items: [it("1017", "", "啥事，1023做了啥，打算如何", "1028")] },
      { product: "鞋2", ...qtyFromText("224单0双；225单8532双，估21300双"),
        items: [it("1010", "", "男段3款，1021如何，如何", "1030"), it("1010", "", "女段2款，1023如何，如何", "1029")] } ] },
    { name: "ABCM", role: "前后", lines: [
      { product: "鞋1", ...qtyFromText("224单3000双；225单2000双，未出0双，226单3000双，估4000双"), items: [it("1017", "", "如何如何，1021如何如何", "1030")] } ] },
    { name: "BBB", role: "后", lines: [{ product: "鞋1", ...qtyFromText("225未出3000双"), items: [it("1023", "", "如何如何", "1029")] }] },
  ];
  s.c1none = [it("0430", "", "（英国FGD前）如何，0725寄样，0920如何如何", "1024")];
  s.c2 = [it("0220", "", "（德国ADG）如何，0230如何，0630如何如何", "1110")];
  return s;
}

let S = load() || seed();      // brought up to date by upgrade() at start-up (start.js), once every file is loaded

// ---------- counts ----------
function alive(x) { return !x.closed || x.closed >= today(); }      // X items stay visible on the day they are closed
function openFocus(cat) { return S.focus.filter(x => x.cat === cat && x.plan !== "X" && alive(x)).length; }
function counts() {
  const c = { c1: c1Count() + S.c1none.filter(alive).length, c2: S.c2.filter(alive).length };
  CATS.slice(2).forEach(k => { c[k] = openFocus(k); });
  return c;
}
function calcValue(k) {
  if (k.startsWith("td")) return todoCount(k);                 // from the 日常清单 tab
  if (k === "newComplaints") return S.focus.filter(x => x.cat === "客诉" && x.start === T()).length;
  const live = S.weekDate === today() || !S.weekSnap;
  return (live ? counts() : S.weekSnap)[k];
}

// ---------- the page: a plain form on the left, the journal text it makes on the right ----------
// You only ever fill in the form. The journal text is generated from it, in the boss's exact format,
// and is never edited by hand.
let refreshers = [];
const doc = document.getElementById("doc");      // the generated journal text (read-only)
const form = document.getElementById("form");

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function calc(fn) { const s = el("span", "calc"); const r = () => { s.textContent = fn(); }; r(); refreshers.push(r); return s; }
// hand the browser a file to save (the 下载 folder)
function downloadBlob(blob, name) { const a = el("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
function xBtn(title, fn) { const b = el("button", "x", "×"); b.type = "button"; b.title = title; b.setAttribute("aria-label", title); b.addEventListener("click", fn); return b; }
function ui(text, fn, title) { const s = el("span", "ui", text); if (title) s.title = title; s.addEventListener("click", fn); return s; }

// ---------- hours (工时) ----------
// Hours are written the group leader's way: 4h15 = 4 hours 15 minutes, 4h = 4 hours, "+"/"-" at the end.
// parseHours only reads old typed journals; new hours come from the time entries.
function parseHours(text) {
  let t = (text || "").replace(/\s+/g, "").replace(/小时|時|H/g, "h").replace(/分钟|分|min/g, "m").replace(/：/g, ":");
  const sign = (t.match(/[+-](?=[^+-]*$)/) || [""])[0]; t = t.replace(/[+-]/g, "");
  let m;
  if (t === "") return { min: 0, sign };
  if ((m = t.match(/^(\d+)h(\d{1,2})m?$/)) && +m[2] < 60) return { min: +m[1] * 60 + +m[2], sign };
  if ((m = t.match(/^(\d+):(\d{2})$/)) && +m[2] < 60) return { min: +m[1] * 60 + +m[2], sign };
  if ((m = t.match(/^(\d*\.?\d+)h?$/))) return { min: Math.round(+m[1] * 60), sign };
  if ((m = t.match(/^(\d+)m$/))) return { min: +m[1], sign };
  return null;
}
// Time is entered as a list of entries (category, what, hours, minutes), like a timesheet app.
// Hours typed per category (saved by the page before time entries) become one entry per category (upgrade).
function entriesFromHours(hours) {
  return hours.flatMap((h, i) => { const p = parseHours(h.h); return p && p.min ? [{ cat: i, text: h.note || "", min: p.min, sign: p.sign }] : []; });
}
// in the journal: no "0h" (owner, 2026-11-25): 0 min = nothing, 30 min = "30", 90 min = "1h30"
function fmtOut(min, sign) { const h = Math.floor(min / 60), m = min % 60; return min ? (h ? h + "h" + (m ? String(m).padStart(2, "0") : "") : String(m)) + (sign || "") : ""; }
function sumOf(es) {
  const min = es.reduce((a, e) => a + (+e.min || 0), 0);
  return fmtOut(min, es.some(e => e.sign === "+") ? "+" : es.some(e => e.sign === "-") ? "-" : "");
}
// one entry: just its text; several: each with its own time (rule 1)
function noteOf(es) {
  const named = es.filter(e => e.text.trim());
  if (!named.length) return "";
  return es.length === 1 ? named[0].text.trim() : named.map(e => { const t = e.text.trim(), h = fmtOut(+e.min || 0, e.sign);   // "寄样给pep 4h30", not "pep4h30"
    return t + (h && /[A-Za-z0-9]$/.test(t) ? " " : "") + h; }).join("，");
}
function hoursTotal() { return sumOf(S.entries); }
function hasHours() { return (S.entries || []).some(e => +e.min > 0); }

// ---------- client quantities (rules 10, 11) ----------
// Per product line: pairs ORDERED per business year (l.orders, by year code like "226"), plus
// 未出 (ordered, not shipped yet: 后道 and 前后道 clients) and 估 (more pairs expected this year: 前道 and 前后道).
// The business year runs Nov-Oct; the page always shows last / this / next year, so the
// "delete the year before last on 31 Oct" rule happens by itself.
const QTY_RE = /\d{3}\s*(单|未出)|未出\s*\d|估\s*\d/;
const QTY_OWN = /^(\d{3}单\d+双|\d{3}未出\d+双|未出\d+双|估\d+双)([；，;,](\d{3}单\d+双|\d{3}未出\d+双|未出\d+双|估\d+双))*$/;
// a quantity line as a journal writes it ("226单5000双，估4000双") -> the number boxes of a product line
function qtyFromText(t) {
  const q = { orders: {}, est: "", unshipped: "" };
  for (const m of t.matchAll(/(\d{3})\s*单\s*(\d+)\s*双/g)) q.orders[m[1]] = m[2];
  const u = t.match(/未出\s*(\d+)/); if (u) q.unshipped = u[1];
  const e = t.match(/估\s*(\d+)/); if (e) q.est = e[1];
  if (t.trim() && !Object.keys(q.orders).length && !u && !e) q.qtyOld = t;   // couldn't read it: shown as a hint
  return q;
}
// a new product line: no quantities yet
const newLine = (product = "", items = []) => ({ product, orders: {}, est: "", unshipped: "", items });
// a client saved by an older page (upgrade)
function upgradeClient(c) {
  // a quantity line that an old import took for a product line: give it back to the line above
  for (let i = c.lines.length - 1; i > 0; i--) {
    const l = c.lines[i];
    if (QTY_RE.test(l.product) && !l.orders) { const up = c.lines[i - 1]; up.qty = (up.qty || "") + "；" + l.product + (l.qty ? "；" + l.qty : ""); up.items.push(...l.items); c.lines.splice(i, 1); }
  }
  c.lines.forEach(l => { if (!l.orders) Object.assign(l, qtyFromText(l.qty || "")); delete l.qty; });
  // 2026-11-30: no more 不写数量 switch (l.stats): empty boxes are simply left out. A line switched off keeps writing nothing.
  c.lines.forEach(l => { if (l.stats === false) { l.orders = {}; l.est = ""; l.unshipped = ""; } delete l.stats; });
}
const curYear = () => +bizYear(DAY);
// role is free text (owner, 2026-11-25): 前/前后/后 or anything else. 前 side = order numbers + 估, 后 side = 未出;
// a role with neither word gets both. Every number is optional: an empty box is left out, no boxes = no quantity line.
const isFront = r => !/后/.test(r || "") || /前/.test(r || "");
const isBack = r => /后/.test(r || "") || !/前/.test(r || "");
function qtyText(c, l) {
  const y = curYear(), o = l.orders || {}, has = v => v !== "" && v != null, r = c.role;
  if (!isFront(r)) return has(l.unshipped) ? y + "未出" + l.unshipped + "双" : "";
  const years = [y - 1, y].filter(k => has(o[k])).map(k => k + "单" + o[k] + "双").join("；");
  const rest = [];
  if (isBack(r) && has(l.unshipped)) rest.push("未出" + l.unshipped + "双");
  if (has(o[y + 1])) rest.push((y + 1) + "单" + o[y + 1] + "双");
  if (has(l.est)) rest.push("估" + l.est + "双");
  return [years, ...rest].filter(Boolean).join("，");
}

// ---------- the journal text: one {t, bad} per line; bad = why the line still needs work ----------
const LINE1 = "--------------------------------------------------------------------------------------";
const LINE2 = "-----------------------------------------------------";
function itemText(x, withCat) { return itemSign(x, withCat) + itemBody(x, withCat); }
function itemBad(x) { return !x.text.trim() ? "事项没写内容" : planOk(x) ? "" : "计划日期要晚于今天"; }
// C1 clients are counted by 简称: "ABC1/ABCB前" is 2, and the same 简称 on two blocks counts once
function c1Count() { return new Set(S.clients.flatMap(c => c.name.split(/[\/／]/).map(n => n.replace(/[:：]$/, "").trim()).filter(Boolean))).size; }
// a fixed line whose label the import knew but whose words it couldn't read is kept as typed (S.raw), until a box is filled
const labelOf = t => t.replace(/^\*/, "").split(/[：:]/)[0].replace(/\s/g, "");
function rawOf(spec) {
  const fs = spec.filter(p => p.f), raw = (S.raw || {})[spec[0]];
  return raw && fs.length && fs.every(p => !(S.f[p.f] || "").trim()) ? raw : "";
}
// A fixed line = its label and date, then clauses. A clause starts at ，；,;（ and runs to the next one, e.g.
// "，船期预警" + box. A clause with an empty box is left out of the journal, nothing turns red (owner, 2026-11-30).
// Boxes marked "o" (没有就空着) and boxes with their own pre text are just left empty, their clause stays.
function clausesOf(spec) {
  const out = [[]];
  spec.slice(2).forEach(p => {
    if (typeof p !== "string") { out[out.length - 1].push(p); return; }
    p.split(/(?=[，,；;（(])/).forEach((s, k) => { if (k || /^[，,；;（(]/.test(s)) out.push([]); out[out.length - 1].push(s); });
  });
  return { head: spec.slice(0, 2), clauses: out.filter(c => c.length) };
}
const needed = p => p.f && kindOf(p.f) !== "o" && !p.pre;
function specText(spec) {
  const raw = rawOf(spec); if (raw) return { t: raw, bad: "" };
  const part = p => {
    if (typeof p === "string") return p;
    if (p.d) return T();
    if (p.w) return mmdd(fromIso(S.weekDate));
    if (p.c) return String(calcValue(p.c));
    const v = (S.f[p.f] || "").trim(); return v && p.pre ? p.pre + v : v;
  };
  const { head, clauses } = clausesOf(spec), kept = clauses.filter(c => !c.some(p => needed(p) && !(S.f[p.f] || "").trim()));
  return { t: [...head, ...kept.flat()].map(part).join(""), bad: "" };
}
// rule 9: no needless spaces. A space stays only between two letters/digits (e.g. "1120 C1日志"), where it separates words.
function tight(t) {
  if (/^[-—─=]{5,}/.test(t)) return t;
  return t.replace(/[ \t\u3000]+/g, (sp, i, all) => /[A-Za-z0-9]/.test(all[i - 1] || "") && /[A-Za-z0-9]/.test(all[i + sp.length] || "") ? " " : "");
}
function genLines() {
  // every line gets a key (where it is) and a section, so your own lines (S.extra) can stay under the line they were added to
  const L = [];
  let sec = "hours";
  const add = (t, bad = "", raw, key) => L.push({ t: raw ? t : tight(t), bad, key: key || sec + ":" + L.length, sec });
  const items = (list, withCat) => list.filter(alive).forEach(x => add(itemText(x, withCat), itemBad(x), false, "i:" + x.id));
  HOUR_LABELS.forEach((label, i) => { const es = S.entries.filter(e => e.cat === i), n = noteOf(es); add("@" + label + (sumOf(es) || "0h") + (n ? "（" + n + "）" : ""), "", false, "h:" + label); });
  add("@总计" + hoursTotal(), S.entries.length ? "" : "今日工时还没填", false, "h:total");
  sec = "daily"; add("▲每日回顾：", "", false, "daily:head");
  DAILY.filter(sp => (!sp.show || sp.show()) && !(sp === DAILY[1] && S.noBossLine)).forEach(sp => { const r = specText(sp); add(r.t, r.bad, false, "d:" + sp[0]); });
  sec = "remind"; add("▲提醒：本周第" + isoWeek(DAY) + "周", "", false, "remind:head");
  items(S.remind, false);
  sec = "focus"; add("▲持续关注(客户工厂投诉/欠包装/测试未过/进度核对/船期预警/品质难点/会议/其他等跟踪)：", "", false, "focus:head");
  if (S.focus.some(alive)) items(S.focus, true);
  else add("无", "", false, "focus:empty");
  sec = "weekly"; add(LINE1, "", false, "line1");
  add("●●每周回顾：以下统计值每周5更新：" + mmdd(fromIso(S.weekDate)) + "更新", "", false, "weekly:head");
  WEEKLY.forEach(sp => { const r = specText(sp); add(r.t, r.bad, false, "w:" + sp[0]); });
  sec = "c1"; add("●C1有单老客：" + c1Count() + "客", "", false, "c1:head");
  S.clients.forEach(c => c.lines.forEach((l, i) => {
    const lonely = isFront(c.role) && /前/.test(c.role) && !l.items.filter(alive).length ? "前道每条产品线至少要一条跟踪事项" : "";
    // the space between 简称+前/后 and the product line stays: it separates the two (as in the template "ABC1前 鞋1")
    add((i === 0 ? tight(c.name + c.role) + (l.product.trim() ? " " : "") : "") + tight(l.product), i === 0 && !c.name ? "客户简称没填" : lonely, true, "cl:" + l.id);
    const q = qtyText(c, l); if (q) add(q, "", false, "cq:" + l.id);
    items(l.items, false);
  }));
  sec = "c1none"; add("●C1无单老客/C1新客：" + S.c1none.filter(alive).length + "客", "", false, "c1none:head");
  items(S.c1none, false);
  sec = "c2"; add("●C2目标客：" + S.c2.filter(alive).length + "客", "", false, "c2:head");
  items(S.c2, false);
  sec = "memo"; add(LINE2, "", false, "line2");
  add("●备忘：", "", false, "memo:head");
  add("*日常清单表：若有新的记录生成或有记录完成了，需当天传递；", "", false, "memo:1");
  add("*日常清单表：若有未完成的记录，无论有无更新，每周一传递；", "", false, "memo:2");
  return withExtra(L);
}
// your own lines, exactly as typed, each under the line it was added to; if that line is gone (an item closed),
// just above the line that was below it; if both are gone, at the end of the same section, in red until it is
// put under a line again with 「移」.
// A line added under one of your own lines follows it.
function withExtra(L) {
  const ex = S.extra || []; if (!ex.length) return L;
  const keys = new Set([...L.map(l => l.key), ...ex.map(x => "x:" + x.id)]), at = {}, end = {};
  L.forEach((l, i) => { at[l.key] = i; end[l.sec] = l.key; });
  // each own line also remembers the line below it (x.before), so it can stay above that one if the line above goes
  ex.forEach(x => { if (x.after in at) x.before = (L[at[x.after] + 1] || {}).key; });
  const where = x => keys.has(x.after) ? x.after : x.before in at ? "before:" + x.before : end[x.sec] || L[L.length - 1].key;
  const out = [], emit = k => ex.filter(x => where(x) === k).forEach(x => {
    const lost = !keys.has(x.after) && !(x.before in at);   // both lines gone: red until moved with 「移」
    out.push({ t: x.text, bad: lost ? "它上下的行都没了：按「移」再点一行左边的点，放到那行下面" : "", key: "x:" + x.id, sec: x.sec, extra: x });
    emit("x:" + x.id);
  });
  L.forEach(l => { emit("before:" + l.key); out.push(l); emit(l.key); });
  return out;
}
// stable ids for items, clients and product lines (the place keys of their lines)
let idSeq = 0;
const newId = () => Date.now().toString(36) + (idSeq++).toString(36);
function ensureIds() {
  const all = [...S.remind, ...S.focus, ...S.c1none, ...S.c2, ...S.clients.flatMap(c => [c, ...c.lines, ...c.lines.flatMap(l => l.items)])];
  all.forEach(x => { if (!x.id) x.id = newId(); });
}
function journalText() { return genLines().map(l => l.t).join("\r\n"); }
function renderPreview() {
  ensureIds();
  doc.innerHTML = "";
  const lines = genLines();
  lines.forEach(l => {
    const d = el("div", "line" + (l.bad ? " badline" : "") + (l.extra ? " extra" : ""), l.t || " "); if (l.bad) d.title = l.bad;
    const plus = el("span", "addline", "＋"); plus.title = "在这行下面加一行自己的内容（每天都保留，按原样）";
    plus.addEventListener("click", ev => { ev.stopPropagation(); if (moving) moveExtra(l); else editExtra(d, null, l); });
    d.append(plus);
    if (!l.extra) { d.classList.add("jump"); d.addEventListener("click", () => jumpTo(l.key)); }
    if (l.extra) {
      if (!l.bad) d.title = "自己加的行：点一下修改";
      if (moving === l.extra) d.classList.add("movingline");
      d.append(ui("移", ev => { ev.stopPropagation(); moving = l.extra; document.body.classList.add("moving"); renderPreview(); toast("点一行左边的点，这行就放到那行下面（Esc 取消）"); }, "放到别的行下面"));
      d.addEventListener("click", () => editExtra(d, l.extra, l));
      d.append(xBtn("删掉这行", ev => { ev.stopPropagation(); dropExtra(l.extra); }));
    }
    doc.append(d);
  });
  const n = lines.filter(l => l.bad).length;
  const c = document.getElementById("badCount");
  c.textContent = n ? "　" + n + " 行还要处理（红色，鼠标放上去看原因）" : "　全部填好了";
  c.classList.toggle("bad", n > 0);
}
// a box in the preview: Enter saves, Esc cancels, empty = delete
function editExtra(lineDiv, x, l) {
  const box = el("input", "extrabox"); box.value = x ? x.text : ""; box.placeholder = "自己加的一行，回车保存（空着回车 = 删掉）";
  const done = keep => {
    if (box.dataset.done) return; box.dataset.done = "1";
    if (keep) {
      const t = box.value;
      if (x) { if (t.trim()) x.text = t; else return dropExtra(x); }
      else if (t.trim()) {   // right under the line it was added to: lines already there move below the new one
        const n = { id: newId(), after: l.key, sec: l.sec, text: t };
        (S.extra ||= []).forEach(y => { if (y.after === l.key) y.after = "x:" + n.id; });
        S.extra.push(n);
      }
      changed(); save();
    } else renderPreview();
  };
  box.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); done(true); } if (ev.key === "Escape") done(false); });
  box.addEventListener("blur", () => done(true));
  if (x) lineDiv.replaceWith(box); else lineDiv.after(box);
  box.focus();
}
// 「移」: the next ＋ clicked takes this one line to just under that line
let moving = null;
function stopMoving() { moving = null; document.body.classList.remove("moving"); }
document.addEventListener("keydown", ev => { if (ev.key === "Escape" && moving) { stopMoving(); renderPreview(); } });
function moveExtra(l) {
  const x = moving; stopMoving();
  if (l.key === "x:" + x.id) { renderPreview(); return; }
  // only this line moves: own lines that were under it stay where they are (they take its old place)
  S.extra.forEach(y => { if (y.after === "x:" + x.id) { y.after = x.after; if (x.before) y.before = x.before; } });
  S.extra.forEach(y => { if (y.after === l.key && y !== x) y.after = "x:" + x.id; });
  x.after = l.key; x.sec = l.sec; delete x.before; changed(); save();
}
function dropExtra(x) {
  // lines added under this one move up to its place
  S.extra.forEach(y => { if (y.after === "x:" + x.id) y.after = x.after; });
  S.extra = S.extra.filter(y => y !== x); changed(); save();
}

// ---------- the form ----------
function section(title, hint, parent = form) {
  const s = el("section", "fsec"); s.append(el("h3", "", title));
  if (hint) s.append(el("p", "hint", hint));
  parent.append(s); return s;
}
function autosize(t) { const f = () => { t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px"; }; t.addEventListener("input", f); setTimeout(f); return f; }
function textBox(get, set, ph, multi) {
  const t = el(multi ? "textarea" : "input"); t.value = get(); t.placeholder = ph || "";
  if (multi) { t.rows = 1; autosize(t); }
  t.addEventListener("input", () => { set(t.value); changed(); });
  return t;
}
function addButton(text, fn) { const b = el("button", "addbtn", "＋ " + text); b.addEventListener("click", fn); return b; }
const opt = (sel, v, t) => { const o = el("option", "", t); o.value = v; sel.append(o); };

// 今日工时
function hoursSection() {
  const sec = section("今日工时", "每做一件事加一条：选类别，写做了什么，选时间。日志里的 @ 行和总计自动算。");
  sec.querySelector("h3").append("　", calc(hoursTotal));
  if (S.entries.length) {   // the column names once, not in every row
    const cap = el("div", "hrow hcap");
    cap.append(el("span", "hc", "类别"), el("span", "grow", "做了什么"), el("span", "hn", "小时"), el("span", "hn", "分钟"), el("span", "hs", "多/少一点"), el("span", "hx"));
    sec.append(cap);
  }
  sec.dataset.k = "h:total";
  S.entries.forEach(e => {
    const row = el("div", "hrow"); row.dataset.k = "h:" + HOUR_LABELS[e.cat];
    const cat = el("select"); HOUR_LABELS.forEach((l, i) => opt(cat, i, l)); cat.value = e.cat;
    const text = el("input"); text.value = e.text; text.placeholder = "做了什么（如 淘图、MDC）";
    const h = el("select"); for (let i = 0; i <= 12; i++) opt(h, i, i);
    const m = el("select"); for (let i = 0; i < 60; i += 5) opt(m, i, String(i).padStart(2, "0"));
    if (e.min % 5) opt(m, e.min % 60, String(e.min % 60).padStart(2, "0"));
    h.value = Math.floor(e.min / 60); m.value = e.min % 60;
    const sg = el("select"); opt(sg, "", "　"); opt(sg, "+", "+ 多一点"); opt(sg, "-", "- 少一点"); sg.value = e.sign;
    const del = xBtn("删除这一条", () => { S.entries.splice(S.entries.indexOf(e), 1); renderForm(); changed(); });
    cat.className = "hc"; h.className = m.className = "hn"; sg.className = "hs";
    const check = () => row.classList.toggle("bad", !(e.min > 0) || !e.text.trim());
    const upd = () => { e.cat = +cat.value; e.text = text.value; e.min = +h.value * 60 + +m.value; e.sign = sg.value; check(); changed(); };
    [cat, h, m, sg].forEach(x => x.addEventListener("change", upd)); text.addEventListener("input", upd);
    row.append(cat, text, h, m, sg, del); check();
    sec.append(row);
  });
  sec.append(addButton("加一条", () => {
    const last = S.entries[S.entries.length - 1];
    S.entries.push({ cat: last ? last.cat : 0, text: "", min: 30, sign: "" });
    renderForm(); changed(); const ins = sec.ownerDocument.querySelectorAll(".hrow input"); ins[ins.length - 1].focus();
  }));
}

// plain-language names for the boxes of the fixed lines; [label, hint]
// [label, hint, kind]: kind "n" = a short box (a number), "o" = may stay empty
const FIELD_HELP = {
  d2: ["接单/出货系统还没更新的", "按这三项写：已接单未入系统 / 已接单未交接后道 / 已出货未更新系统（客户/款数/数量，原因，计划日期）"],
  d3: ["手上要下样、还没下样的款", "款数：哪个客户几款，打算怎么办 + 计划日期"],
  d4n: ["投诉条数", "", "n"], d4q: ["知会QC/QA", "", "n"], d4c: ["阿文确认收到", "", "n"],
  w1n: ["投诉数", "", "n"], w1t: ["哪个厂投诉什么", "没有就空着", "o"],
  w2n: ["推了几个客", "", "n"], w2t: ["客户/款数", "0客就空着", "o"], w2p: ["下周计划"],
  w3n: ["客数", "", "n"], w3s: ["系统更新自评", "", "n"], w3a: ["激活"], w3b: ["新入系统"],
  w4a: ["C1（系统里）", "", "n"], w4b: ["C2（系统里）", "", "n"], w4t: ["校对时间", "", "n"],
  w5: ["未结账务"], w6n: ["款数", "", "n"], w7n: ["款数", "", "n"],
  w8a: ["进度核对", "", "n"], w8b: ["船期预警", "", "n"], w9n: ["需关注点", "", "n"],
  w10n: ["客数", "", "n"], w10m: ["系统待开会议数", "", "n"], w10s: ["系统更新自评", "", "n"],
  w11n: ["款数", "", "n"], w11d: ["最久在手天数", "", "n"], w11s: ["自评", "", "n"], w11t: ["括号里的说明", "没有就空着", "o"],
  w12n: ["已通过未下样数", "", "n"], w12s: ["自评", "", "n"], w12t: ["括号里的说明", "没有就空着", "o"],
  w13n: ["样数", "", "n"], w13d: ["最久在手天数", "", "n"], w13s: ["自评", "", "n"], w13t: ["括号里的说明", "没有就空着", "o"],
  w14n: ["单数", "", "n"], w14s: ["自评", "", "n"],
  w15n: ["本周单数", "", "n"], w15p: ["上周单数", "周五自动填", "n"], w15d: ["最久已下样天数", "", "n"], w15s: ["自评", "", "n"],
  w15b: ["本周本人做了哪些推动工作"],
};
const kindOf = k => (FIELD_HELP[k] || [])[2] || "";

const fitCtx = document.createElement("canvas").getContext("2d");   // measures text, for boxes that grow to their text
let EXAMPLE = null;   // the template's example values, shown in empty boxes
function specFields(sec, spec) {
  EXAMPLE ||= seed().f;
  const g = el("div", "fgroup"); g.dataset.k = (WEEKLY.includes(spec) ? "w:" : "d:") + spec[0];
  const fs = spec.filter(p => p.f), isShort = p => kindOf(p.f) === "n";
  [...fs.filter(isShort), ...fs.filter(p => !isShort(p))].forEach(p => {   // the number boxes side by side first
    const [label, hint, kind] = FIELD_HELP[p.f] || [p.f], short = kind === "n";
    const prev = S.prev && S.prev.f && S.prev.f[p.f];
    const f = el("label", short ? "field short" : "field"); f.append(el("span", "flabel", label));
    const box = textBox(() => S.f[p.f] || "", v => { S.f[p.f] = v; }, prev ? "上次：" + prev : "例：" + (EXAMPLE[p.f] || ""), !short);
    if (short) {   // a number box grows to show its whole grey hint or what is typed, never cut off (owner, 2026-11-30)
      box.title = box.placeholder;
      const fit = () => { if (!box.isConnected) return; const cs = getComputedStyle(box);
        fitCtx.font = cs.font; const w = fitCtx.measureText(box.value || box.placeholder).width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 6;
        box.style.width = Math.max(110, Math.ceil(w)) + "px"; };
      queueMicrotask(fit); box.addEventListener("input", fit);
    }
    f.append(box);
    if (prev && !short) {
      const same = el("button", "same", "用上次的");
      same.addEventListener("click", e => { e.preventDefault(); S.f[p.f] = prev; box.value = prev; box.dispatchEvent(new Event("input")); });
      f.append(same);
    }
    if (hint) f.append(el("span", "hint", hint));
    g.append(f);
  });
  const raw = (S.raw || {})[spec[0]];
  if (raw) g.append(el("div", "hint", "导入时照原样保留了这一行（格子都空着就用它；填了格子就按格子写）：" + raw));
  const out = el("div", "fout"); out.append("→ ", calc(() => specText(spec).t)); g.append(out);
  sec.append(g);
}

// one tracked item (持续关注, client, reminder)
function itemCard(list, x, withCat) {
  const card = el("div", "icard"); card.dataset.k = "i:" + x.id;
  const top = el("div", "irow");
  if (withCat) {
    const sel = el("select"); CATS.forEach(c => opt(sel, c, c || "其他")); sel.value = x.cat;
    sel.addEventListener("change", () => { x.cat = sel.value; changed(); });
    top.append(sel);
  }
  const text = textBox(() => x.text, v => { x.text = v; }, "发生了什么、做了什么、打算怎么办", true);
  // the sign this item gets in the journal: + changed today, - not, X finished
  const sign = el("span", "sign");
  refreshers.push(() => {
    const s = x.plan === "X" ? "X" : itemSign(x, withCat), flipped = s !== "X" && x.flip === today();
    sign.textContent = s; sign.dataset.s = s; sign.classList.toggle("flip", flipped);
    sign.title = s === "X" ? "已结束，明天从日志删除" : flipped ? "今天手动改成 " + s + "，再点一下改回" :
      (s === "+" ? "和上一份日志不一样，日志里是 +" : "和上一份日志一样，日志里是 -") + "；点一下反过来（只限今天）";
  });
  sign.addEventListener("click", () => { if (x.plan === "X") return; x.flip = x.flip === today() ? "" : today(); changed(); });
  top.prepend(sign); top.append(text);
  const bottom = el("div", "irow small");
  const start = el("input", "short"); start.value = x.start; start.placeholder = "入日志"; start.title = "入日志的日期（MMDD），或 W43 这样的周数";
  start.addEventListener("input", () => { x.start = start.value.trim(); changed(); });
  // plan date: type 4 digits (MMDD); the date it means is spelled out next to it, to check (owner, 2026-11-26)
  const plan = el("input", "short"); plan.inputMode = "numeric"; plan.maxLength = 4; plan.placeholder = "计划MMDD";
  plan.title = "计划日期：4位数字，如 1130（要晚于今天）"; plan.value = x.plan === "X" ? "" : x.plan;
  const said = el("span", "pdate");
  const sayDate = () => sayPlan(plan.value, said);
  sayDate();
  plan.addEventListener("input", () => { const v = sayDate(); if (v) { x.plan = v; x.closed = ""; changed(); } });
  const upd = el("button", "", "今日更新");
  upd.title = "在后面加上今天的日期，接着写今天做了什么";
  upd.addEventListener("click", () => {
    if (!x.text.includes(T())) { x.text = x.text.replace(/[，,\s]+$/, "") + "，" + T(); text.value = x.text; }
    changed(); text.focus(); text.setSelectionRange(text.value.length, text.value.length); text.dispatchEvent(new Event("input"));
  });
  const end = el("button", "", x.plan === "X" ? "恢复" : "结束");
  end.title = "结束 = 计划日期写 X，明天自动从日志删除";
  end.addEventListener("click", () => {
    if (x.plan === "X") { x.plan = ""; x.closed = ""; } else { x.plan = "X"; x.closed = today(); }
    renderForm(); changed();
  });
  const del = xBtn("删除这一条", () => { if (confirm("删除这一条？")) { list.splice(list.indexOf(x), 1); renderForm(); changed(); } });
  bottom.append(start, el("span", "arrow", "→"), ...(x.plan === "X" ? [el("b", "", "X")] : [plan, said]), upd, end);
  card.append(top, bottom, del);
  refreshers.push(() => { card.classList.toggle("bad", !!itemBad(x)); card.classList.toggle("closed", x.plan === "X"); });
  return card;
}
function itemList(sec, list, withCat) {
  list.filter(alive).forEach(x => {
    const card = itemCard(list, x, withCat);
    if (list === S.c1none) {
      const mv = el("button", "", "已下单 → 移到C1有单老客");
      mv.addEventListener("click", () => {
        const name = (x.text.match(/[A-Z][A-Z0-9]{2,3}/) || [""])[0], role = (x.text.match(/前后|前|后/) || ["前"])[0];
        list.splice(list.indexOf(x), 1);
        S.clients.push({ name, role, lines: [newLine("", [x])] });
        renderForm(); changed(); toast("已移到 C1有单老客，请填产品线和数量");
      });
      card.querySelector(".irow.small").append(mv);
    }
    sec.append(card);
  });
  sec.append(addButton("新事项", () => { list.push(it(T(), "", "", "")); renderForm(); changed(); const ts = sec.querySelectorAll(".icard textarea"); ts[ts.length - 1].focus(); }));
}


// ---------- client numbers from the old system (客户总表) ----------
// The ERP bookmark 复制本页 (smol_system tools/erp_bookmarks) copies a whole ERP page to the
// clipboard: its boxes and every table with its column titles. 「粘贴系统数量」 below picks the
// client table of 客户总表 out of that copy, by column titles, never by position: per client 简称
// and product line (沙滩鞋, 室内鞋...) last year's orders (去年定单数量), this year's (已接定单数量),
// 未出 = ordered but not shipped (已投产未出数 + 已接未投产数) and 估 (预估未下单数).
function clientNumbers(copy) {
  const tables = (copy && copy.kind === "erp-page-v1" && copy.tables) || [];
  const t = tables.find(t => ["客户简称", "已接定单数量", "年度"].every(h => t.heads.includes(h)));
  if (!t) return null;
  const H = t.heads, col = (title, from = 0) => H.indexOf(title, from);
  const num = (cells, i) => { const v = parseInt(String(cells[i] ?? "").replace(/[,\s]/g, ""), 10); return i < 0 || isNaN(v) ? 0 : v; };
  // product lines: every column group titled <产品>已接定单数量; its 去年定单数量 comes after its first column
  const products = [];
  H.forEach((h, i) => {
    const m = h.match(/^(.+)已接定单数量$/); if (!m) return;
    const first = col(m[1] + "低估定单数量");
    products.push({ name: m[1], ordered: i, last: col("去年定单数量", first < 0 ? Math.max(0, i - 10) : first),
      made: col(m[1] + "已投产未出数"), waiting: col(m[1] + "已接未投产数"), est: col(m[1] + "预估未下单数") });
  });
  const nameCol = col("客户简称"), yearCol = col("年度");
  let year = 0;
  const clients = t.rows.filter(r => r.length >= H.length && String(r[nameCol]).trim()).map(r => {
    year ||= num(r, yearCol);
    return { name: String(r[nameCol]).replace(/\s+/g, "").toUpperCase(),
      lines: products.map(P => ({ product: P.name, last: num(r, P.last), ordered: num(r, P.ordered),
        unshipped: num(r, P.made) + num(r, P.waiting), est: num(r, P.est) })) };
  });
  return clients.length && products.length ? { year, clients } : null;
}

// Fill the C1 clients from the copied numbers. Only clients already in the journal (matched by
// 简称) are filled; a product line with no order last year or this year is left out.
const CHG = new WeakMap();   // line -> { box key: old value }, to frame what the paste changed (until the page is reloaded)
function applyClientNumbers(text) {
  let copy; try { copy = JSON.parse(text); } catch (e) { copy = null; }
  if (!copy || copy.kind !== "erp-page-v1") return { error: "剪贴板里不是旧系统的页面。先在旧系统的「客户总表」页面点书签「复制本页」，再回来按这里。" };
  const d = clientNumbers(copy);
  if (!d) return { error: "复制的页面里没有客户数量表（" + (copy.title || copy.page) + "）。请在「客户总表」页面点「复制本页」。" };
  const y = 200 + d.year % 100;
  if (y !== curYear()) return { error: `系统页面是 ${d.year} 年度，日志现在是 ${curYear()} 年度：请在客户总表选对年度再复制。` };
  const by = {}; d.clients.forEach(c => { by[c.name] = c; });
  const res = { filled: [], missing: [], added: [], extra: [] };
  const names = d.clients.flatMap(c => c.lines.map(l => l.product));
  S.clients.forEach(c => {
    const src = by[(c.name || "").trim().toUpperCase()];
    if (!src) { res.missing.push(c.name || "（没写简称）"); return; }
    const want = src.lines.filter(l => l.last > 0 || l.ordered > 0);
    const used = new Set();
    want.forEach(w => {
      // the journal line of this product (same name, else a line not named after a system product yet);
      // only lines with 数量 switched on are filled, and no line is added (owner, 2026-11-25)
      let l = c.lines.find(x => x.product === w.product);
      if (!l) { l = c.lines.find(x => !used.has(x) && !names.includes(x.product)); if (l) l.product = w.product; }
      if (!l) { res.added.push(c.name + " " + w.product); return; }
      used.add(l);
      const chg = {}, set = (key, old, v, put) => { if ((old ?? "") !== v) chg[key] = old ?? ""; put(v); };
      l.orders ||= {};
      set("o" + (y - 1), l.orders[y - 1], String(w.last), v => { l.orders[y - 1] = v; });
      set("o" + y, l.orders[y], String(w.ordered), v => { l.orders[y] = v; });
      set("u", l.unshipped, String(w.unshipped), v => { l.unshipped = v; });
      set("e", l.est, String(w.est), v => { l.est = v; });
      CHG.set(l, chg);
    });
    c.lines.filter(x => !used.has(x)).forEach(x => res.extra.push(c.name + " " + (x.product || "（没写产品线）")));
    res.filled.push(c.name);
  });
  return res;
}
function pasteClientNumbers() {
  const run = text => {
    const r = applyClientNumbers(text);
    if (r.error) { alert(r.error); return; }
    renderForm(); changed();
    const parts = ["已填 " + r.filled.length + " 个客户" + (r.filled.length ? "：" + r.filled.join("、") : "")];
    if (r.added.length) parts.push("系统里有单、日志里没有这条产品线（没加，要的话自己按「＋ 产品线」）：" + r.added.join("、"));
    if (r.extra.length) parts.push("系统里今年去年都没单、没动的产品线：" + r.extra.join("、"));
    if (r.missing.length) parts.push("系统页面上没找到：" + r.missing.join("、") + "（简称不一样，或没显示在客户总表里）");
    if (!S.clients.length) parts.push("日志里还没有客户：先按「＋ 客户」写上简称，再粘贴。");
    alert(parts.join("\n\n") + "\n\n改过的格子有蓝框，鼠标放上去看原来的数。");
  };
  const ask = () => { const t = prompt("浏览器不让直接读剪贴板：请在这里按 Ctrl+V，再按确定。"); if (t) run(t); };
  if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(run, ask); else ask();
}

function clientsSection() {
  const sec = section("C1有单老客", "每个客户：简称（4位）、前道/后道，每条产品线写各业务年度数量，下面加跟踪事项（前道每条产品线至少一条）。");
  // numbers from the old system: paste button + the bookmark that copies them there
  const sys = el("div", "irow sysrow");
  const paste = el("button", "", "粘贴系统数量"); paste.title = "把旧系统「客户总表」的数量（用书签「复制本页」复制），填进下面简称对得上的客户";
  paste.addEventListener("click", pasteClientNumbers);
  sys.append(paste, el("span", "hint", "数量不用手抄：在旧系统「客户总表」页面点书签「复制本页」，再回来按这里。"));
  sec.append(sys); sec.dataset.k = "c1:head";
  S.clients.forEach(c => {
    const card = el("div", "ccard");
    const head = el("div", "irow");
    const name = el("input", "short"); name.value = c.name; name.placeholder = "简称";
    name.addEventListener("input", () => { c.name = name.value.trim(); changed(); });
    const role = el("input", "short"); role.value = c.role || ""; role.placeholder = "前/后/前后…";
    role.addEventListener("input", () => { c.role = role.value.trim(); changed(); });
    role.addEventListener("change", () => renderForm());   // which number boxes show depends on 前/后
    const delC = xBtn("删除客户", () => { if (confirm("删除客户 " + c.name + "？")) { S.clients.splice(S.clients.indexOf(c), 1); renderForm(); changed(); } });
    name.title = "客户简称（4位）"; role.title = "写在简称后面的：前 / 前后 / 后，或别的";
    head.append(name, role);
    card.append(head, delC);
    c.lines.forEach((l, i) => {
      // the journal's client line (简称 + first product line) = the whole client card; other product lines = their own box
      const pl = el("div", "pline"); (i === 0 ? card : pl).dataset.k = "cl:" + l.id; pl.dataset.k2 = "cq:" + l.id;
      const r1 = el("div", "irow");
      const prod = el("input", "prod"); prod.value = l.product; prod.placeholder = "产品线（如 鞋1）";
      prod.addEventListener("input", () => { l.product = prod.value.trim(); changed(); });
      r1.append(prod);
      if (c.lines.length > 1) { const d = xBtn("删除产品线", () => { if (confirm("删除这条产品线？")) { c.lines.splice(i, 1); renderForm(); changed(); } }); pl.append(d); }
      pl.append(r1);
      // pairs: number boxes, which ones depends on 前/后; an empty box is left out of the line
      const y = curYear(), r2 = el("div", "irow qty");
      const num = (label, get, set, tip, key) => {
        const w = el("label", "num"), b = el("input"); b.inputMode = "numeric"; b.value = get() ?? ""; b.placeholder = "双数";
        if (tip) w.title = tip;
        b.addEventListener("input", () => { set(b.value.replace(/[^\d]/g, "")); changed(); });
        const was = (CHG.get(l) || {})[key];
        if (was !== undefined) { b.classList.add("chg"); b.title = "从系统填的，原来是：" + (was === "" ? "空" : was); }
        w.append(label, b); r2.append(w); return b;
      };
      r2.append(el("span", "qlabel", isFront(c.role) ? "下单双数" : "双数"));
      if (isFront(c.role)) {
        num(`${y - 1}年度`, () => l.orders[y - 1], v => { l.orders[y - 1] = v; }, "上个业务年度下单的双数", "o" + (y - 1));
        num(`${y}年度`, () => l.orders[y], v => { l.orders[y] = v; }, "这个业务年度（11月-10月）到现在下单的双数", "o" + y);
        num(`${y + 1}年度`, () => l.orders[y + 1], v => { l.orders[y + 1] = v; }, "下个业务年度已经下的单，没有就空着", "o" + (y + 1));
      }
      if (isBack(c.role)) num("未出", () => l.unshipped, v => { l.unshipped = v; }, "这个业务年度已下单、还没出货的双数（可空）", "u");
      if (isFront(c.role)) num("估", () => l.est, v => { l.est = v; }, "这个业务年度估计还会再下单的双数（可空）", "e");
      pl.append(r2);
      if (l.qtyOld) pl.append(el("div", "hint", "以前写的（没读懂，请填进上面的格子）：" + l.qtyOld));
      const out = el("div", "fout"); out.append("→ ", calc(() => qtyText(c, l) || "（没填数量，不写这一行）")); pl.append(out);
      itemList(pl, l.items, false);
      card.append(pl);
    });
    card.append(addButton("产品线", () => { c.lines.push(newLine()); renderForm(); changed(); }));
    sec.append(card);
  });
  sec.append(addButton("客户", () => { S.clients.push({ name: "", role: "前", lines: [newLine()] }); renderForm(); changed(); }));
}

const keyed = (k, sec) => { sec.dataset.k = k; return sec; };
// click a line of the journal text: the form scrolls to what makes that line, framed with a thin box
function jumpTo(key) {
  form.querySelectorAll(".focusbox").forEach(e => e.classList.remove("focusbox"));
  const q = v => form.querySelectorAll('[data-k="' + CSS.escape(v) + '"], [data-k2="' + CSS.escape(v) + '"]');
  let hit = [...q(key)];
  if (!hit.length && key.startsWith("h:")) hit = [...q("h:total")];   // an hour type with no entry yet
  if (!hit.length) return;
  hit.forEach(e => { const d = e.closest("details"); if (d) d.open = true; e.classList.add("focusbox"); });
  hit[0].scrollIntoView({ block: "center", behavior: "smooth" });
}
function renderForm() {
  const y = window.scrollY;
  refreshers = []; form.innerHTML = ""; ensureIds();
  hoursSection();

  const daily = section("今天的数字", "每天早上会清空，灰色字是上次写的。"); daily.dataset.k = "daily:head";
  const auto = el("div", "fout"); auto.dataset.k = "d:" + DAILY[0][0]; auto.append("组内日常清单表（从日常清单自动来）→ ", calc(() => specText(DAILY[0]).t)); daily.append(auto);
  if (DAILY[1].show()) {
    const b = el("div", "fout"); b.dataset.k = "d:" + DAILY[1][0]; b.append("大老板的清单（从日常清单自动来）→ ", calc(() => specText(DAILY[1]).t));
    const lab = el("label", "bossline"), cb = el("input"); cb.type = "checkbox"; cb.id = "bossLine"; cb.checked = !!S.noBossLine;
    cb.addEventListener("change", () => { if (cb.checked) S.noBossLine = true; else delete S.noBossLine; save(); refresh(); });
    lab.append(cb, "不写"); b.append(lab); daily.append(b);
  }
  DAILY.slice(1).filter(sp => !sp.auto).forEach(sp => specFields(daily, sp));

  itemList(keyed("focus:head", section("持续关注", "客诉、欠包装、测试未过、进度核对、船期预警、品质、会议等要跟踪的事。每条都要有计划日期（晚于今天）；今天改过的自动变 +。每条下面：入日志日期 → 计划日期。")), S.focus, true);
  clientsSection();
  itemList(keyed("c1none:head", section("C1无单老客 / C1新客", "以前下过单但近两年没单的客人，或新客。一旦下单，移到 C1有单老客。")), S.c1none, false);
  itemList(keyed("c2:head", section("C2目标客")), S.c2, false);
  itemList(keyed("remind:head", section("提醒", "如 W43 周一传未完日常清单表；新的一周第一天会自动换成新的周数。")), S.remind, false);

  const due = weekDue();
  const wk = el("details", "fsec" + (due ? " due" : "")); wk.open = DAY.getDay() === 5; wk.dataset.k = "weekly:head";
  const wkBtn = el("button", due ? "due" : "", "周五更新统计");
  wkBtn.id = "week"; wkBtn.type = "button";
  wkBtn.title = "周五：清空每周回顾的方框，日期和统计数字更新到今天";
  wkBtn.hidden = DAY.getDay() !== 5 && !due;
  wkBtn.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); startWeeklyReview(); });
  const sum = el("summary"); sum.append(el("b", "", "每周回顾"), "　上次更新 ", calc(() => mmdd(fromIso(S.weekDate))),
    due ? "（待更新）" : DAY.getDay() === 5 ? "" : "，每周五更新", wkBtn);
  wk.append(sum); form.append(wk);
  WEEKLY.forEach(sp => { const g = el("div", "wgroup"); g.append(el("div", "wtitle", sp[0].replace(/^\*|：$/g, ""))); specFields(g, sp); wk.append(g); });

  refresh();
  window.scrollTo(0, y);
}

// W.. reminders always carry this week's number; a new week also moves their plan to next Monday.
// (Checked on every render, not only on the first day of a week: that day can be missed, e.g. after 导入现有日志.)
const weekDue = () => !S.weekDate || S.weekDate < iso(lastFriday(DAY));
function syncWeekItems() {
  const w = "W" + isoWeek(DAY), next = new Date(monday(DAY)); next.setDate(next.getDate() + 7);
  S.remind.forEach(x => { if (/^W\d+$/.test(x.start) && x.start !== w) { x.start = w; x.plan = mmdd(next); } });
  S.remind.forEach(sendReminder);
  const wk = document.getElementById("week"), due = weekDue();
  if (wk) { wk.hidden = DAY.getDay() !== 5 && !due; wk.classList.toggle("due", due); }
}
// 周一传未完日常清单表: the list is sent every Monday, no matter what (owner, 2026-12-01). The part after it is written by
// the page from the downloads (TD().sends) of this week up to the journal's day: the first one, "1130已传" (later in the
// week: that day), else "1130未传" (this Monday). + on the day of that download.
const SEND_LABEL = "周一传未完日常清单表";
function sendReminder(x) {
  if (!/^W\d+$/.test(x.start) || !(x.text || "").startsWith(SEND_LABEL)) return;
  const mon = iso(monday(DAY)), sends = S.todo.sends.filter(s => s.day >= mon && s.day <= today()).map(s => s.day).sort();
  const sent = sends[0];
  x.text = SEND_LABEL + "，" + (sent ? mmdd(fromIso(sent)) + "已传" : mmdd(monday(DAY)) + "未传") + "，" + (/下周$/.test(x.text) ? "下周" : "");
}
function render() {
  newDay();
  // drop items closed with X before the real today (rule 5). By the real day, not the day picked in the date box:
  // looking at a later day and coming back must not take today's X lines out of today's journal.
  const kept = x => !x.closed || x.closed >= realToday();
  ["remind", "focus", "c1none", "c2"].forEach(k => { S[k] = S[k].filter(kept); });
  S.clients.forEach(c => c.lines.forEach(l => { l.items = l.items.filter(kept); }));
  syncWeekItems();
  renderForm();
  save();
}

function refresh() { refreshers.forEach(r => r()); renderPreview(); }
let saveTimer;
function changed() { refresh(); clearTimeout(saveTimer); saveTimer = setTimeout(save, 300); }

async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {}
  const ta = el("textarea"); ta.value = t; document.body.append(ta); ta.select();
  const ok = document.execCommand("copy"); ta.remove(); return ok;
}

// ---------- reading an existing journal (pasted text) ----------
// Tolerant: spaces, half/full-width punctuation and a missing category don't matter.
// Lines it can't place are listed, nothing is guessed.
const PUNCT = { "：": ":", "，": ",", "；": ";", "（": "(", "）": ")", "／": "/" };
function litRe(s) {
  return [...s.replace(/\s+/g, "")].map(ch => {
    const alt = PUNCT[ch] || Object.keys(PUNCT).find(k => PUNCT[k] === ch);
    return alt ? "[" + ch + alt + "]" : ch.replace(/[.*+?^${}()|[\]\\\/-]/g, "\\$&");
  }).join("\\s*");
}
// a clause with a box may be missing (its box was empty)
function specRe(spec) {
  const re = p => typeof p === "string" ? litRe(p) : p.f ? (p.pre ? "(?:" + litRe(p.pre) + "(.*?))?" : "(.*?)") : p.c ? ".*?" : "\\s*\\d{4}\\s*";
  const { head, clauses } = clausesOf(spec);
  return new RegExp("^" + head.map(re).join("") + clauses.map(c => c.some(needed) ? "(?:" + c.map(re).join("") + ")?" : c.map(re).join("")).join("") + "\\s*$");
}
// second try for a fixed line written a bit differently: any of ，,；;、 between parts (or none), units like 天/款
// may be missing, a date only needed after the label, number boxes take only numbers. The page writes it back
// in the template's own words.
function looseRe(spec) {
  let firstDate = true;
  const lit = s => [...s.replace(/\s+/g, "")].map(ch =>
    /[，,；;、]/.test(ch) ? "[，,；;、]?" : /[：:]/.test(ch) ? "[：:]?" : /[（(]/.test(ch) ? "[（(]?" : /[）)]/.test(ch) ? "[）)]?" :
    /[天单款样客条]/.test(ch) ? ch + "?" : ch.replace(/[.*+?^${}()|[\]\\\/-]/g, "\\$&")).join("\\s*");
  return new RegExp("^" + spec.map((p, i) => typeof p === "string" ? (i ? lit(p) : litRe(p)) : p.f ? (kindOf(p.f) === "n" ? "(\\d+(?:\\.\\d+)?)" : "(.*?)") : p.c ? ".*?" :
    (firstDate ? (firstDate = false, "\\s*\\d{4}\\s*") : "\\s*(?:\\d{4})?\\s*")).join("") + "\\s*$");
}
function looseRead(spec, t) {
  const m = t.match(looseRe(spec)); if (!m) return null;
  return m.slice(1).map(v => (v || "").trim());
}
function parseItem(t, withCat) {
  const m = t.match(/^[+\-－–—]\s*(W\d+|M\d+|\d{4})?\s*(.*?)\s*(\d{4}|[Xx])?\s*$/);
  if (!m) return null;
  let cat = "", text = m[2];
  if (withCat) {
    const c = text.match(new RegExp("^(" + CATS.slice(1).join("|") + ")\\s*[：:]\\s*"));
    if (c) { cat = c[1]; text = text.slice(c[0].length); }
  }
  const plan = (m[3] || "").toUpperCase();
  return { start: m[1] || "", cat, text, plan, closed: plan === "X" ? today() : "" };
}
// mark = { line number: true/false } from the client ticks in the import dialog (overrides the 3-capitals rule)
function parseJournal(raw, mark = {}) {
  const s = blank(), missed = [], c1 = [], state = [];   // state[line] = "ok" | "miss" (kept as an own line) | "raw" (kept as typed)   // c1 = the unmarked lines of the client block, for the ticks
  let sec = "", client = null, pl = null, read = 0;
  // a line it can't read becomes one of your own lines (S.extra), under the last line it did read (owner, 2026-11-25)
  s.extra = [];
  let anchor = "h:total", asec = "hours", chain = null;
  const SEC = { daily: "daily", remind: "remind", focus: "focus", weekly: "weekly", clients: "c1", c1none: "c1none", c2: "c2" };
  const seen = (key, sc) => { anchor = key; asec = sc || SEC[sec] || "hours"; chain = null; };
  let raw0 = "";
  let n = 0;
  const miss = () => { state[n] = "miss"; missed.push(raw0.trim()); const x = { id: newId(), after: chain ? "x:" + chain : anchor, sec: asec, text: raw0 }; s.extra.push(x); chain = x.id; };
  const lines = raw.split(/\r?\n/).map(l => l.replace(/\s+$/, "")).filter(l => l.trim());
  for (const [i, line] of lines.entries()) {
    n = i; state[n] = "ok";
    let t = line; raw0 = t; t = t.trim();
    if (/^(规则|备忘|●备忘)|^——/.test(t) || /^●\s*备忘/.test(t)) { if (/规则/.test(t)) break; sec = "skip"; continue; }
    if (/^-{5,}/.test(t)) continue;
    if (/^\d*\s*@/.test(t)) {
      const rest = t.replace(/^\d*\s*@\s*/, "");
      if (rest.startsWith("总计")) { read++; seen("h:total", "hours"); continue; }
      const k = HOUR_LABELS.findIndex(l => rest.startsWith(l));
      const m = k >= 0 && rest.slice(HOUR_LABELS[k].length).match(/^\s*([^（(]*?)\s*(?:[（(](.*)[）)])?\s*$/);
      if (m && /^[1-5]\d[+-]?$/.test(m[1].trim())) m[1] = m[1].trim().replace(/^(\d+)/, "$1m");   // "30" = 30 min (journals without 0h)
      const p = m && parseHours(m[1]);
      if (p) { if (p.min) s.entries.push({ cat: k, text: (m[2] || "").trim(), min: p.min, sign: p.sign }); read++; seen("h:" + HOUR_LABELS[k], "hours"); } else miss();
      continue;
    }
    if (/^▲\s*每日回顾/.test(t)) { sec = "daily"; read++; seen("daily:head"); continue; }
    if (/^▲\s*提醒/.test(t)) { sec = "remind"; read++; seen("remind:head"); continue; }
    if (/^▲\s*持续关注/.test(t)) { sec = "focus"; read++; seen("focus:head"); continue; }
    if (/^●{1,2}\s*每周回顾/.test(t)) {
      sec = "weekly"; read++; seen("weekly:head");
      const m = t.match(/(\d{4})\s*更新/); const d = m && nearestDay(m[1], DAY); if (d) s.weekDate = iso(d);
      continue;
    }
    if (/^●\s*C1\s*有单老客/.test(t)) { sec = "clients"; read++; seen("c1:head"); continue; }
    if (/^●\s*C1\s*无单老客/.test(t)) { sec = "c1none"; read++; seen("c1none:head"); continue; }
    if (/^●\s*C2\s*目标客/.test(t)) { sec = "c2"; read++; seen("c2:head"); continue; }
    if (sec === "skip") continue;
    if (sec === "daily" || sec === "weekly") {
      t = t.replace(NOTE_RE, "");
      const specs = sec === "daily" ? DAILY : WEEKLY, spec = specs.find(sp => specRe(sp).test(t));
      if (!spec) {
        const same = specs.find(sp => sp.some(p => p.f) && labelOf(sp[0]) === labelOf(t));
        const loose = same && looseRead(same, t);
        if (loose) { same.filter(p => p.f).forEach((p, i) => { s.f[p.f] = loose[i]; }); read++; seen((sec === "daily" ? "d:" : "w:") + same[0]); continue; }
        if (same) { state[n] = "raw"; (s.raw ||= {})[same[0]] = raw0.trim(); read++; seen((sec === "daily" ? "d:" : "w:") + same[0]); continue; }
        if (sec === "daily" && /^[+\-－–—]\s*W\d+/.test(t)) { const x = parseItem(t, false); if (x) { x.id = newId(); s.remind.push(x); read++; seen("i:" + x.id, "remind"); continue; } }
        miss(); continue;
      }
      const vals = t.match(specRe(spec)).slice(1);
      spec.filter(p => p.f).forEach((p, i) => { s.f[p.f] = (vals[i] || "").trim(); });
      read++; seen((sec === "daily" ? "d:" : "w:") + spec[0]); continue;
    }
    if (sec === "focus" && t === "无") { read++; continue; }
    if (/^[+\-－–—]/.test(t)) {
      const x = parseItem(t, sec === "focus");
      const list = sec === "remind" ? s.remind : sec === "focus" ? s.focus : sec === "c1none" ? s.c1none : sec === "c2" ? s.c2 : pl && pl.items;
      if (x && list) { x.id = newId(); list.push(x); read++; seen("i:" + x.id); } else miss();
      continue;
    }
    if (sec === "clients") {
      // the client block is the only part without markers (owner, 2026-11-25):
      // a line with 双 = quantity line; a line with 3 capitals in a row = client header; any other short line = product line
      if (/\d\s*双/.test(t)) {
        // read only when written exactly as the page writes it ("226单5000双，估4000双"); other wordings stay as typed
        if (client && pl && QTY_OWN.test(tight(t))) {
          const q = qtyFromText(t); Object.assign(pl.orders, q.orders); pl.est ||= q.est; pl.unshipped ||= q.unshipped;
          read++; seen("cq:" + pl.id); continue;
        }
        miss(); continue;
      }
      const isClient = n in mark ? mark[n] : /[A-Z]{3}/.test(t);
      c1.push({ n, t, isClient });
      if (isClient) {
        // 简称 = everything before 前/后 ("ABC1/ABCB前 鞋1", "ABC1-ABCB 前", "ABC:前 鞋2"); no 前/后: the first word
        const r = t.match(/^(.+?)\s*(前后|前|后)\s*(.*)$/), w = t.match(/^(\S+)\s*(.*)$/);
        const [name, role, product] = r ? [r[1], r[2], r[3]] : [w[1], "", w[2]];
        client = { name: name.trim(), role, lines: [] }; s.clients.push(client);
        pl = { id: newId(), ...newLine(product.trim()) }; client.lines.push(pl); read++; seen("cl:" + pl.id); continue;
      }
      if (client && t.length <= 20) { pl = { id: newId(), ...newLine(t) }; client.lines.push(pl); read++; seen("cl:" + pl.id); continue; }
    }
    miss();
  }
  return { s, missed, read, c1, lines, state };
}

// ---------- toolbar ----------
const dayInput = document.getElementById("day");
dayInput.value = today();
let pickedDay = false;   // true while another day than today is chosen by hand in the date box (the box is yellow)
function markPicked() {
  pickedDay = today() !== realToday();
  dayInput.classList.toggle("picked", pickedDay);
  dayInput.title = pickedDay ? "不是今天：这是手动选的日期（选回今天就恢复）" : "";
  try { if (pickedDay) sessionStorage.setItem(DAY_KEY, today()); else sessionStorage.removeItem(DAY_KEY); } catch (e) {}
}
markPicked();
dayInput.addEventListener("change", () => { if (!dayInput.value) return; DAY = fromIso(dayInput.value); markPicked(); render(); });
// a page left open overnight moves to the new day when you come back to it (else the journal date and
// the 02新增统计 zeros stay on yesterday)
function followClock() {
  if (pickedDay || today() === realToday()) return;
  DAY = fromIso(realToday()); dayInput.value = today(); render();
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) followClock(); });
// a tab the browser put to sleep (or restored after a restart) is reloaded with the date box as it was:
// the box must always show the page's day (2026-11-30: box said 1127, the page counted from 1130)
window.addEventListener("pageshow", () => { followClock(); if (dayInput.value !== today()) dayInput.value = today(); });
window.addEventListener("focus", followClock);

document.getElementById("copy").addEventListener("click", async () => {
  save();
  const bad = genLines().filter(l => l.bad).length;
  const ok = await copyText(journalText());
  toast(ok ? (bad ? "已复制。注意：有 " + bad + " 行还没填好（红色）" : "已复制，可以粘贴了") : "复制失败，请用 以前的日志 里的文字");
});

// Friday (owner, 2026-12-01): the weekly review starts empty (old values as grey hints), this week's 超30天样单数 becomes
// next week's 上周, dated the journal's day with the counts of that day. Only by this button, shown on Fridays (and when overdue).
function startWeeklyReview() {
  if (!confirm("清空每周回顾的方框，开始 " + T() + " 的每周回顾？（原来的值变成灰色提示）")) return;
  const prev = (S.prev ||= { f: {} }).f ||= {};
  fieldsOf(WEEKLY).forEach(k => { if (S.f[k]) prev[k] = S.f[k]; });
  WEEKLY.forEach(sp => { if (S.raw) delete S.raw[sp[0]]; });
  const lastWeek = S.f.w15n || "";
  fieldsOf(WEEKLY).forEach(k => { S.f[k] = ""; });
  S.f.w15p = lastWeek;
  S.weekDate = today(); render(); toast("每周回顾已开始：" + T());
}

const histDlg = document.getElementById("histDlg"), histSel = document.getElementById("histSel"), histText = document.getElementById("histText");
document.getElementById("hist").addEventListener("click", () => {
  const days = Object.keys(S.archive).sort().reverse();
  if (!days.length) { toast("还没有以前的日志"); return; }
  histSel.innerHTML = ""; days.forEach(d => histSel.append(Object.assign(el("option", "", d), { value: d })));
  histText.value = S.archive[days[0]]; histDlg.showModal();
});
histSel.addEventListener("change", () => { histText.value = S.archive[histSel.value]; });
document.getElementById("histClose").addEventListener("click", () => histDlg.close());

// 最近更新: the page's recent commits, fetched from GitHub only when the button is pressed (needs internet)
const newsDlg = document.getElementById("newsDlg"), newsList = document.getElementById("newsList");
document.getElementById("newsClose").addEventListener("click", () => newsDlg.close());
document.getElementById("news").addEventListener("click", async () => {
  newsList.textContent = "正在读取…"; newsDlg.showModal();
  try {
    const r = await fetch("https://api.github.com/repos/geminiu88-dot/quick_journal/commits?per_page=20");
    if (!r.ok) throw new Error(r.status);
    const list = await r.json(); newsList.textContent = "";
    for (const c of list) {
      const msg = c.commit.message.replace(/\n*(Co-Authored-By|[A-Za-z0-9-]+-Session):.*$/gim, "").trim();
      const [head, ...rest] = msg.split("\n"), body = rest.join("\n").trim();
      const d = new Date(c.commit.author.date), when = (d.getMonth() + 1) + "/" + d.getDate();
      const box = el("details"), sum = el("summary");
      sum.append(el("span", "d", when), head); box.append(sum);
      if (body) box.append(el("pre", "", body)); else box.classList.add("nobody");
      newsList.append(box);
    }
  } catch (e) { newsList.textContent = "读不到（可能网络连不上 GitHub）。可以点下面的链接直接看。"; }
});

const impDlg = document.getElementById("impDlg"), impText = document.getElementById("impText"),
  impResult = document.getElementById("impResult"), impDo = document.getElementById("impDo");
let parsed = null;
document.getElementById("imp").addEventListener("click", () => { impResult.textContent = ""; document.getElementById("impClients").innerHTML = ""; document.getElementById("impCompare").innerHTML = ""; impMark = {}; impDo.disabled = true; impDlg.showModal(); });
document.getElementById("impClose").addEventListener("click", () => impDlg.close());
// the client block's unmarked lines with a tick each: ticked = a client line (简称 before 前/后), else a product line
let impMark = {};
impText.addEventListener("input", () => { impMark = {}; impDo.disabled = true; });
function showImpClients() {
  const box = document.getElementById("impClients"); box.innerHTML = "";
  if (!parsed.c1.length) return;
  box.append(el("p", "", "C1有单老客：勾上的是客户行（简称写在前/后前面，如 ABC1前 鞋1），没勾的是产品线。读错了就点一下改。"));
  parsed.c1.forEach(r => {
    const lab = el("label", "impc"), cb = el("input"); cb.type = "checkbox"; cb.checked = r.isClient;
    lab.title = "勾上 = 这一行是一个客户（简称 + 前/后 + 产品线）；不勾 = 上面那个客户的另一条产品线";
    cb.addEventListener("change", () => { impMark[r.n] = cb.checked; check(); });
    lab.append(cb, " " + r.t); box.append(lab);
  });
}
document.getElementById("impCheck").addEventListener("click", () => check());
// the pasted journal beside the template sample: red = not read (kept as an own line), yellow = kept as typed
function showCompare() {
  const box = document.getElementById("impCompare"); box.innerHTML = "";
  const mine = el("div", "cmp"), tpl = el("div", "cmp");
  mine.append(el("b", "", "你的日志"), el("span", "hint", "　红 = 没读懂（照原样留着）　黄 = 认出是哪一行，但写法不同（照原样留着）"));
  parsed.lines.forEach((t, i) => mine.append(el("div", "cl " + parsed.state[i], t)));
  tpl.append(el("b", "", "格式范本"));
  const all = SAMPLE.split("\n");
  all.slice(0, all.findIndex(l => /^——/.test(l))).filter(l => l.trim()).forEach(t => tpl.append(el("div", "cl", t)));
  box.append(mine, tpl);
}
function check() {
  parsed = parseJournal(impText.value, impMark);
  showImpClients(); showCompare();
  const cl = parsed.s.clients.map(c => c.name + (c.role ? "（" + c.role + "）" : ""));
  impResult.textContent = "读懂了 " + parsed.read + " 行。" + (cl.length ? "C1有单老客 " + cl.length + " 个：" + cl.join("、") + "。" : "C1有单老客：一个也没读到。") +
    (parsed.missed.length ? "\n下面 " + parsed.missed.length + " 行没读懂：导入后照原样放在原来的位置，作为自己加的行（蓝色，可以改或删）：\n" + parsed.missed.join("\n") : "全部读懂。");
  impDo.disabled = parsed.read === 0;
}
impDo.addEventListener("click", () => {
  if (!parsed || !confirm("用这份日志替换页面上现在的内容？")) return;
  const keep = { archive: S.archive, todo: S.todo, evals: S.evals, days: S.days || {} };   // own lines: the imported ones
  S = upgrade(Object.assign(parsed.s, keep));
  S.prev = { f: { ...S.f } };
  impDlg.close(); render(); toast("已导入");
});

document.getElementById("export").addEventListener("click", () => {
  downloadBlob(new Blob([JSON.stringify(S, null, 1)], { type: "application/json" }), "日志备份-" + today() + ".json");
});
document.getElementById("import").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f) return;
  try { const d = JSON.parse(await f.text()); if (!d.focus) throw 0;
    if (!confirm("用备份文件替换现在的日志？")) return; S = upgrade(d); render(); toast("已恢复");
  } catch (err) { toast("这个文件不是日志备份"); }
  e.target.value = "";
});

document.getElementById("prevToggle").addEventListener("click", e => {
  const off = document.body.dataset.prev !== "off";
  document.body.dataset.prev = off ? "off" : "";
  e.target.textContent = off ? "显示日志文字" : "隐藏日志文字";
});

document.getElementById("sample").addEventListener("click", () => { document.getElementById("sampleText").value = SAMPLE; document.getElementById("sampleDlg").showModal(); });
document.getElementById("sampleClose").addEventListener("click", () => document.getElementById("sampleDlg").close());

let toastTimer;
function toast(t) { const n = document.getElementById("toast"); n.textContent = t; n.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => n.classList.remove("show"), 2600); }
function msg(t, bad) { const m = document.getElementById("msg"); m.textContent = t; m.classList.toggle("bad", !!bad); }

document.getElementById("rules").textContent = RULES;
