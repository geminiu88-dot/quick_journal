// The 日常清单 Excel: zip, reading sheets, rebuilding the 01/02 sheets, the F sheets in place,
// the stored file, the never-lose-a-task check, import.
"use strict";

// ---------- zip (an .xlsx is a zip of XML files); the browser does the compression ----------
async function pipe(u8, stream) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer()); }
async function unzip(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  let e = u8.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("不是xlsx文件");
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  const out = [];
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true),
      xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
    const raw = u8.subarray(start, start + csize);
    out.push({ name, data: method === 0 ? raw.slice() : await pipe(raw, new DecompressionStream("deflate-raw")) });
    p += 46 + nlen + xlen + clen;
  }
  return out;
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
async function zip(files) {
  const parts = [], central = []; let off = 0;
  for (const f of files) {
    const name = new TextEncoder().encode(f.name), comp = await pipe(f.data, new CompressionStream("deflate-raw")), crc = crc32(f.data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(8, 8, true); h.setUint16(12, 33, true);
    h.setUint32(14, crc, true); h.setUint32(18, comp.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, name.length, true);
    parts.push(new Uint8Array(h.buffer), name, comp);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint16(10, 8, true); c.setUint16(14, 33, true);
    c.setUint32(16, crc, true); c.setUint32(20, comp.length, true); c.setUint32(24, f.data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + comp.length;
  }
  const csize = central.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

// ---------- the workbook ----------
const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", RNS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const xml = s => new DOMParser().parseFromString(s, "application/xml");
const xmlText = d => new XMLSerializer().serializeToString(d);
function colNum(ref) { let n = 0; for (const ch of ref.replace(/\d+/g, "")) n = n * 26 + ch.charCodeAt(0) - 64; return n; }
function colName(n) { let s = ""; while (n) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
function tText(node) {        // text of a shared string / inline string, without the phonetic (rPh) parts
  let s = ""; node.childNodes.forEach(c => { if (c.localName === "t") s += c.textContent; else if (c.localName === "r") s += tText(c); }); return s;
}
function book(files) {
  const get = n => files.find(f => f.name === n);
  const text = n => new TextDecoder().decode(get(n).data);
  const put = (n, s) => { const f = get(n); if (f) f.data = new TextEncoder().encode(s); else files.push({ name: n, data: new TextEncoder().encode(s) }); };
  const wb = xml(text("xl/workbook.xml")), rels = xml(text("xl/_rels/workbook.xml.rels"));
  const target = {};
  [...rels.getElementsByTagName("Relationship")].forEach(r => { target[r.getAttribute("Id")] = "xl/" + r.getAttribute("Target").replace(/^\/?xl\//, ""); });
  const sheets = [...wb.getElementsByTagName("sheet")].map((s, i) => ({ name: s.getAttribute("name"), file: target[s.getAttributeNS(RNS, "id")], index: i }));
  const ss = get("xl/sharedStrings.xml") ? [...xml(text("xl/sharedStrings.xml")).getElementsByTagName("si")].map(tText) : [];
  const find = test => sheets.find(s => test(s.name));
  return { files, get, text, put, wb, rels, sheets, ss,
    direct: find(n => n.startsWith("01") && n.includes("直接")), indirect: find(n => n.startsWith("01") && n.includes("间接")), stats: find(n => n.startsWith("02")),
    unread: find(n => n.startsWith(UNREAD_SHEET)) };
}
function readRows(B, sheet) {
  const d = xml(B.text(sheet.file)), rows = [];
  [...d.getElementsByTagName("row")].forEach(r => {
    const cells = {};
    [...r.getElementsByTagName("c")].forEach(c => {
      const t = c.getAttribute("t"), v = c.getElementsByTagName("v")[0], is = c.getElementsByTagName("is")[0];
      cells[colNum(c.getAttribute("r"))] = t === "s" ? B.ss[+v.textContent] : t === "inlineStr" ? (is ? tText(is) : "") : v ? v.textContent : "";
    });
    rows.push({ r: +r.getAttribute("r"), cells });
  });
  return rows;
}
const serial = isoDay => { const [y, m, d] = isoDay.split("-").map(Number); return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5; };
function serialToIso(v) { const n = parseFloat(v); if (isNaN(n)) return ""; const d = new Date(Date.UTC(1899, 11, 30) + n * 864e5); return iso(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); }

function cell(d, ref, s, kind, val) {
  const c = d.createElementNS(NS, "c"); c.setAttribute("r", ref); if (s) c.setAttribute("s", s);
  if (kind === "str" && val !== "") {
    c.setAttribute("t", "inlineStr");
    const is = d.createElementNS(NS, "is"), t = d.createElementNS(NS, "t");
    t.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve"); t.textContent = val; is.append(t); c.append(is);
  } else if (kind === "num" && val !== "" && val != null) { const v = d.createElementNS(NS, "v"); v.textContent = val; c.append(v); }
  else if (kind === "f") { const f = d.createElementNS(NS, "f"); f.textContent = val; c.append(f); }
  return c;
}
function styleMap(row) { const m = {}; if (row) [...row.getElementsByTagName("c")].forEach(c => { m[colNum(c.getAttribute("r"))] = c.getAttribute("s"); }); return m; }
function colWidths(d) {
  const w = {}; [...d.getElementsByTagName("col")].forEach(c => { for (let i = +c.getAttribute("min"); i <= Math.min(+c.getAttribute("max"), 60); i++) w[i] = +c.getAttribute("width"); }); return w;
}
function textLines(s, width) {   // rough wrapped line count: a Chinese character is 2 width units
  return s.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil([...l].reduce((a, ch) => a + (ch.charCodeAt(0) > 255 ? 2 : 1), 0) / Math.max(width - 1, 4))), 0);
}
function setFilterName(B, sheet, ref) {
  let dn = B.wb.getElementsByTagName("definedNames")[0];
  if (!dn) { dn = B.wb.createElementNS(NS, "definedNames"); const after = B.wb.getElementsByTagName("sheets")[0]; after.parentNode.insertBefore(dn, after.nextSibling); }
  let n = [...dn.getElementsByTagName("definedName")].find(x => x.getAttribute("name") === "_xlnm._FilterDatabase" && x.getAttribute("localSheetId") === String(sheet.index));
  if (!n) { n = B.wb.createElementNS(NS, "definedName"); n.setAttribute("name", "_xlnm._FilterDatabase"); n.setAttribute("localSheetId", sheet.index); n.setAttribute("hidden", "1"); dn.append(n); }
  n.textContent = "'" + sheet.name + "'!" + ref.replace(/([A-Z]+)(\d+)/g, "$$$1$$$2");
}
const AFTER_FILTER = ["sortState", "dataConsolidate", "customSheetViews", "mergeCells", "phoneticPr", "conditionalFormatting", "dataValidations", "hyperlinks", "printOptions", "pageMargins", "pageSetup", "headerFooter", "drawing", "legacyDrawing", "tableParts", "extLst"];

// The F tracking sheets of an imported Excel are changed in place: their rows stay where they are (so comments,
// pictures and hidden rows stay right), only rows edited here are rewritten, new items go at the bottom.
function rowMap(sd) { return new Map([...sd.getElementsByTagName("row")].map(r => [+r.getAttribute("r"), r])); }
// a cell the file doesn't have yet takes the style (borders, date format) of the same column in the rows above;
// cells with a formula (the green 汇总 rows of 02新增统计) are skipped, their colour isn't for plain numbers
function styleAbove(row, col) {
  for (let r = row.previousElementSibling, n = 0; r && n < 300; r = r.previousElementSibling, n++) {
    const c = [...r.getElementsByTagName("c")].find(c => colNum(c.getAttribute("r")) === col);
    if (c && c.getAttribute("s") && r.getAttribute("r") !== "1" && !c.getElementsByTagName("f").length) return c.getAttribute("s");
  }
  return null;
}
function setCell(d, row, ref, kind, val) {
  const old = [...row.getElementsByTagName("c")].find(c => c.getAttribute("r") === ref);
  const c = cell(d, ref, (old && old.getAttribute("s")) || styleAbove(row, colNum(ref)), kind, val);
  if (old) { row.replaceChild(c, old); return; }
  const after = [...row.getElementsByTagName("c")].find(e => colNum(e.getAttribute("r")) > colNum(ref));
  row.insertBefore(c, after || null);
}
function newRow(d, sd, r, sample) {
  const row = d.createElementNS(NS, "row"); row.setAttribute("r", r);
  if (sample && sample.getAttribute("s")) { row.setAttribute("s", sample.getAttribute("s")); row.setAttribute("customFormat", "1"); }
  // the new row's cells get the styles of the sample row's cells
  if (sample) [...sample.getElementsByTagName("c")].forEach(c => { const e = d.createElementNS(NS, "c"); e.setAttribute("r", colName(colNum(c.getAttribute("r"))) + r); if (c.getAttribute("s")) e.setAttribute("s", c.getAttribute("s")); row.append(e); });
  sd.append(row); return row;
}
function growRefs(B, sheet, d, last) {
  const end = ref => +(ref.match(/\d+$/) || [0])[0];
  const dim = d.getElementsByTagName("dimension")[0];
  if (dim && last > end(dim.getAttribute("ref"))) dim.setAttribute("ref", dim.getAttribute("ref").replace(/\d+$/, last));
  const af = d.getElementsByTagName("autoFilter")[0];
  if (af && last > end(af.getAttribute("ref"))) { const ref = af.getAttribute("ref").replace(/\d+$/, last); af.setAttribute("ref", ref); setFilterName(B, sheet, ref); }
}
// cols: column number of each field; items: this sheet's items in order
function fillInPlace(B, sheet, items, cols) {
  const d = xml(B.text(sheet.file)), sd = d.getElementsByTagName("sheetData")[0], rows = rowMap(sd), w = colWidths(d);
  let last = Math.max(1, ...rows.keys()), changed = false, appended = 0;
  const sample = rows.get(last) || rows.get(1);
  items.forEach(x => {
    let row = x.srcRow && rows.get(x.srcRow);
    if (row && !x.edited) return;
    changed = true;
    if (!row) { row = newRow(d, sd, ++last, sample); appended = last; }
    const r = row.getAttribute("r"), put = (k, kind, v) => { if (cols[k]) setCell(d, row, colName(cols[k]) + r, kind, v); };
    put("code", "str", x.code); put("desc", "str", x.desc); put("st", "str", status(x));
    put("xd", "num", x.xDate ? serial(x.xDate) : ""); put("sent", "num", sentOn(x) ? 1 : ""); put("notes", "str", x.notes.trim());
    const h = Math.max(textLines(x.desc, w[cols.desc] || 58), textLines(x.notes, w[cols.notes] || 37));
    row.setAttribute("ht", (Math.max(h, 1) * 13.9).toFixed(2)); row.setAttribute("customHeight", "1");
    if (sentOn(x)) row.setAttribute("hidden", "1"); else row.removeAttribute("hidden");
  });
  if (!changed) return;      // untouched sheets go out exactly as they came
  growRefs(B, sheet, d, appended);
  B.put(sheet.file, xmlText(d));
}
const LIST_COLS = { code: 1, desc: 2, st: 3, xd: 4, sent: 5, notes: 6 };

// ---------- the 01 sheets, rebuilt in code order (owner, 2026-11-27) ----------
// Every download rebuilds 01直接上级, 01间接上级 and 旧编码-无法识别 from the task list, oldest code first.
// Each task keeps the look of its own row in the imported file: its cells as they were (fonts, fills, borders,
// coloured words) unless it was changed here, its row height, its extra columns and its Excel comment.
// A new or changed task takes the look most rows of that sheet have. Header, column widths, frozen pane and
// the 先前已传 filter (hides rows with a 1) stay as the file had them. README "Excel formatting".
const LIST_KEYS = { direct: "direct", indirect: "indirect", unread: "unread" };
// what the imported file had on its 01 sheets, read before anything is rewritten
function readSources(B) {
  const out = {};
  Object.keys(LIST_KEYS).forEach(k => {
    const sh = B[k]; if (!sh) return;
    const d = xml(B.text(sh.file)), sd = d.getElementsByTagName("sheetData")[0];
    out[k] = { sheet: sh, d, rows: rowMap(sd), notes: commentParts(B, sh) };
  });
  return out;
}
// an Excel comment of a sheet, per row: its <comment> element, its author and its note shape (VML)
function commentParts(B, sheet) {
  const out = {};
  const rels = partRels(B, sheet.file);
  const cf = rels.find(r => /\/comments$/.test(r.getAttribute("Type"))), vf = rels.find(r => /\/vmlDrawing$/.test(r.getAttribute("Type")));
  if (!cf) return out;
  const cd = xml(B.text(partPath(sheet.file, cf.getAttribute("Target"))));
  const authors = [...cd.getElementsByTagNameNS("*", "author")].map(a => a.textContent);
  const shapes = {};
  if (vf && B.get(partPath(sheet.file, vf.getAttribute("Target"))))
    (B.text(partPath(sheet.file, vf.getAttribute("Target"))).match(/<v:shape [\s\S]*?<\/v:shape>/g) || []).forEach(sh => {
      const r = sh.match(/<x:Row>(\d+)<\/x:Row>/), c = sh.match(/<x:Column>(\d+)<\/x:Column>/);
      if (r && c) shapes[(+r[1] + 1) + ":" + (+c[1] + 1)] = sh;
    });
  [...cd.getElementsByTagNameNS("*", "comment")].forEach(c => {
    const ref = c.getAttribute("ref"), row = +ref.replace(/^[A-Z]+/, ""), col = colNum(ref);
    (out[row] ||= []).push({ el: c, col, author: authors[+c.getAttribute("authorId")] || "", shape: shapes[row + ":" + col] });
  });
  return out;
}
// the look most rows of a sheet have (cell styles + row attributes), for new tasks
function commonRow(src) {
  const n = {}, rows = [...src.rows.values()].filter(r => r.getAttribute("r") !== "1");
  rows.forEach(r => { const k = JSON.stringify(styleMap(r)); (n[k] ||= { r, n: 0 }).n++; });
  const best = Object.values(n).sort((a, b) => b.n - a.n)[0];
  return best ? best.r : src.rows.get(1);
}
const ROW_ATTRS = ["s", "customFormat", "ht", "customHeight", "hidden"];
function rebuildList(B, key, items, srcs, base) {
  const sheet = B[key], d = xml(base), sd = d.getElementsByTagName("sheetData")[0];
  const rows = [...sd.getElementsByTagName("row")], header = rows.find(r => r.getAttribute("r") === "1");
  rows.forEach(r => { if (r !== header) sd.removeChild(r); });
  const w = colWidths(d), own = srcs[key] || srcs.direct, sample = own ? commonRow(own) : header;
  const sampleSt = styleMap(sample);
  let lastCol = 6;
  const notes = [];      // comments of this sheet: { row, col, el, author, shape, oldRow }
  items.forEach((x, i) => {
    const r = i + 2, src = x.srcRow && srcs[x.sheet], old = src && src.rows.get(x.srcRow);
    const row = d.createElementNS(NS, "row"); row.setAttribute("r", r);
    const look = old || sample;
    ROW_ATTRS.forEach(a => { if (look && look !== header && look.getAttribute(a) != null && (a !== "hidden" || old)) row.setAttribute(a, look.getAttribute(a)); });
    if (old && !x.edited) {
      // unchanged: the row's cells exactly as they were, only renumbered
      [...old.getElementsByTagName("c")].forEach(c => {
        const e = d.importNode(c, true), col = colNum(c.getAttribute("r")); e.setAttribute("r", colName(col) + r); row.append(e); lastCol = Math.max(lastCol, col);
      });
    } else {
      const st = old ? styleMap(old) : sampleSt;
      row.append(cell(d, "A" + r, st[1], "str", x.code), cell(d, "B" + r, st[2], "str", x.desc), cell(d, "C" + r, st[3], "str", status(x)),
        cell(d, "D" + r, st[4], "num", x.xDate ? serial(x.xDate) : ""), cell(d, "E" + r, st[5], "num", sentOn(x) ? 1 : ""), cell(d, "F" + r, st[6], "str", x.notes.trim()));
      if (old) [...old.getElementsByTagName("c")].filter(c => colNum(c.getAttribute("r")) > 6).forEach(c => {
        const e = d.importNode(c, true), col = colNum(c.getAttribute("r")); e.setAttribute("r", colName(col) + r); row.append(e); lastCol = Math.max(lastCol, col);
      });
      const h = Math.max(textLines(x.code, w[1] || 9), textLines(x.desc, w[2] || 58), textLines(x.notes, w[6] || 37));
      row.setAttribute("ht", (Math.max(h, 1) * 13.9).toFixed(2)); row.setAttribute("customHeight", "1");
      if (sentOn(x)) row.setAttribute("hidden", "1"); else row.removeAttribute("hidden");
    }
    sd.append(row);
    if (src && src.notes[x.srcRow]) src.notes[x.srcRow].forEach(n => notes.push({ ...n, row: r, oldRow: x.srcRow }));
  });
  const last = items.length + 1, ws = d.documentElement;
  const afOld = d.getElementsByTagName("autoFilter")[0];
  const endCol = afOld ? ((afOld.getAttribute("ref") || "").match(/:([A-Z]+)/) || [, colName(lastCol)])[1] : colName(lastCol);
  const ref = "A1:" + endCol + last;
  const dim = d.getElementsByTagName("dimension")[0]; if (dim) dim.setAttribute("ref", ref);
  let af = afOld;
  if (!af) {
    af = d.createElementNS(NS, "autoFilter");
    const before = [...ws.children].find(c => AFTER_FILTER.includes(c.localName));
    ws.insertBefore(af, before || null);
    const fc = d.createElementNS(NS, "filterColumn"), fl = d.createElementNS(NS, "filters");
    fc.setAttribute("colId", "4"); fl.setAttribute("blank", "1"); fc.append(fl); af.append(fc);
    let pr = d.getElementsByTagName("sheetPr")[0];
    if (!pr) { pr = d.createElementNS(NS, "sheetPr"); ws.insertBefore(pr, ws.firstElementChild); }
    pr.setAttribute("filterMode", "1");
  }
  af.setAttribute("ref", ref);
  setFilterName(B, sheet, ref);
  // the frozen pane's scroll position: inside the sheet
  [...d.getElementsByTagName("pane")].forEach(p => { const t = +(p.getAttribute("topLeftCell") || "A2").replace(/^[A-Z]+/, ""); if (t > last) p.setAttribute("topLeftCell", "A" + Math.max(2, last - 20)); });
  writeComments(B, sheet, d, notes);
  B.put(sheet.file, xmlText(d));
}
// the comments of a rebuilt sheet: each one moved to its task's new row (text, author and note box kept)
let vmlBlock = 0;
function writeComments(B, sheet, d, notes) {
  const relFile = sheet.file.replace(/([^/]+)$/, "_rels/$1.rels");
  const relDoc = xml(B.get(relFile) ? B.text(relFile) : '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>');
  const rels = [...relDoc.getElementsByTagName("Relationship")];
  const ws = d.documentElement, CT = "[Content_Types].xml";
  let cRel = rels.find(r => /\/comments$/.test(r.getAttribute("Type"))), vRel = rels.find(r => /\/vmlDrawing$/.test(r.getAttribute("Type")));
  const ld = d.getElementsByTagNameNS(NS, "legacyDrawing")[0];
  if (!notes.length) {           // no comments left on this sheet
    [cRel, vRel].forEach(r => { if (r) r.parentNode.removeChild(r); });
    if (ld) ld.parentNode.removeChild(ld);
    if (B.get(relFile)) B.put(relFile, xmlText(relDoc));
    return;
  }
  const newId = () => { let n = 1; while (rels.some(r => r.getAttribute("Id") === "rId" + n) || relDoc.querySelector('[Id="rId' + n + '"]')) n++; return "rId" + n; };
  const add = (type, target) => { const r = relDoc.createElementNS(relDoc.documentElement.namespaceURI, "Relationship"); r.setAttribute("Id", newId()); r.setAttribute("Type", type); r.setAttribute("Target", target); relDoc.documentElement.append(r); return r; };
  const base = sheet.file.replace(/^xl\/worksheets\//, "").replace(/\.xml$/, "");
  if (!cRel) {
    cRel = add("http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments", "../comments_" + base + ".xml");
    B.put(CT, B.text(CT).replace("</Types>", '<Override PartName="/xl/comments_' + base + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml"/></Types>'));
  }
  if (!vRel) {
    vRel = add("http://schemas.openxmlformats.org/officeDocument/2006/relationships/vmlDrawing", "../drawings/vml_" + base + ".vml");
    if (!/Extension="vml"/.test(B.text(CT))) B.put(CT, B.text(CT).replace("</Types>", '<Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/></Types>'));
  }
  if (!ld) {
    const e = d.createElementNS(NS, "legacyDrawing"); e.setAttributeNS(RNS, "r:id", vRel.getAttribute("Id"));
    const after = ["legacyDrawingHF", "drawingHF", "picture", "oleObjects", "controls", "webPublishItems", "tableParts", "extLst"];
    ws.insertBefore(e, [...ws.children].find(c => after.includes(c.localName)) || null);
  } else ld.setAttributeNS(RNS, "r:id", vRel.getAttribute("Id"));
  // comments part
  const authors = [...new Set(notes.map(n => n.author))];
  const cd = xml('<comments xmlns="' + NS + '"><authors>' + authors.map(a => "<author></author>").join("") + "</authors><commentList/></comments>");
  [...cd.getElementsByTagNameNS(NS, "author")].forEach((a, i) => { a.textContent = authors[i]; });
  const list = cd.getElementsByTagNameNS(NS, "commentList")[0];
  notes.forEach(n => {
    const c = cd.createElementNS(NS, "comment"); c.setAttribute("ref", colName(n.col) + n.row); c.setAttribute("authorId", authors.indexOf(n.author)); c.setAttribute("shapeId", "0");
    [...n.el.childNodes].forEach(ch => c.append(cd.importNode(ch, true)));
    list.append(c);
  });
  B.put(partPath(sheet.file, cRel.getAttribute("Target")), xmlText(cd));
  // note boxes (VML): the original boxes, moved down/up with their row; a block number no other sheet uses
  const used = B.files.filter(f => /\.vml$/.test(f.name)).flatMap(f => [...new TextDecoder().decode(f.data).matchAll(/o:idmap[^>]*data="([\d,]+)"/g)].flatMap(m => m[1].split(",").map(Number)));
  const blk = Math.max(100, ...used) + 1 + vmlBlock++;
  const shapes = notes.map((n, i) => {
    const id = "_x0000_s" + (blk * 1024 + i + 1);
    let sh = n.shape || ('<v:shape id="" type="#_x0000_t202" style="position:absolute;margin-left:60pt;margin-top:2pt;width:180pt;height:120pt;z-index:1;visibility:hidden" fillcolor="infoBackground [80]" strokecolor="none [81]" o:insetmode="auto"><v:fill color2="infoBackground [80]"/><v:shadow color="none [81]" obscured="t"/><v:path o:connecttype="none"/><v:textbox style="mso-direction-alt:auto"><div style="text-align:left"></div></v:textbox><x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/><x:Anchor>' + n.col + ', 15, ' + (n.row - 1) + ', 2, ' + (n.col + 2) + ', 15, ' + (n.row + 6) + ', 4</x:Anchor><x:AutoFill>False</x:AutoFill><x:Row>' + (n.row - 1) + '</x:Row><x:Column>' + (n.col - 1) + "</x:Column></x:ClientData></v:shape>");
    const dr = n.row - n.oldRow;
    sh = sh.replace(/ id="[^"]*"/, ' id="' + id + '"').replace(/<x:Row>\d+<\/x:Row>/, "<x:Row>" + (n.row - 1) + "</x:Row>")
      .replace(/<x:Anchor>([^<]*)<\/x:Anchor>/, (m, a) => "<x:Anchor>" + a.split(",").map((v, k) => k === 2 || k === 6 ? " " + (Math.max(0, +v + (n.shape ? dr : 0))) : v).join(",") + "</x:Anchor>")
      .replace(/<x:RowHidden\/>/, "");
    return sh;
  });
  B.put(partPath(sheet.file, vRel.getAttribute("Target")),
    '<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">' +
    '<o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="' + blk + '"/></o:shapelayout>' +
    '<v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>' +
    shapes.join("") + "</xml>");
  B.put(relFile, xmlText(relDoc));
}
// a new sheet for the tasks whose code can't be read, made from the 01直接上级 sheet (same columns and look)
function addUnreadSheet(B) {
  const n = Math.max(0, ...B.files.map(f => +((f.name.match(/^xl\/worksheets\/sheet(\d+)\.xml$/) || [])[1] || 0))) + 1;
  const file = "xl/worksheets/sheet" + n + ".xml";
  B.put(file, B.text(B.direct.file).replace(/ xr:uid="\{[^}]*\}"/g, "").replace(/<pageSetup([^>]*?) r:id="[^"]*"/, "<pageSetup$1")
    .replace(/<(legacyDrawing|drawing)[^>]*\/>/g, "").replace(/<tabColor[^>]*\/>/, "").replace(/ tabSelected="1"/, ""));
  const rels = B.rels.documentElement; let id = 1; while ([...rels.children].some(r => r.getAttribute("Id") === "rId" + id)) id++;
  const r = B.rels.createElementNS(rels.namespaceURI, "Relationship");
  r.setAttribute("Id", "rId" + id); r.setAttribute("Type", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet"); r.setAttribute("Target", "worksheets/sheet" + n + ".xml");
  rels.append(r);
  const sheets = B.wb.getElementsByTagName("sheets")[0], sh = B.wb.createElementNS(NS, "sheet");
  sh.setAttribute("name", UNREAD_SHEET); sh.setAttribute("sheetId", Math.max(0, ...[...sheets.children].map(s => +s.getAttribute("sheetId"))) + 1);
  sh.setAttributeNS(RNS, "r:id", "rId" + id); sheets.append(sh);
  B.put("xl/_rels/workbook.xml.rels", xmlText(B.rels));
  B.put("[Content_Types].xml", B.text("[Content_Types].xml").replace("</Types>", '<Override PartName="/' + file + '" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'));
  B.unread = { name: UNREAD_SHEET, file, index: B.sheets.length }; B.sheets.push(B.unread);
  const d = xml(B.text(file)), a1 = [...d.getElementsByTagNameNS(NS, "c")].find(c => c.getAttribute("r") === "A1");
  if (a1) { a1.parentNode.replaceChild(cell(d, "A1", a1.getAttribute("s"), "str", "编码号"), a1); B.put(file, xmlText(d)); }
}

// 02新增统计: the filter on 月份 (column B) shows only this month, older months' rows hidden
function filterRecentMonths(B, sheet, d, sd, lastRow) {
  const keep = [String(monthCode(DAY))], ws = d.documentElement;   // only this month shows (owner, 2026-11-26)
  [...sd.getElementsByTagName("row")].forEach(row => {
    const r = +row.getAttribute("r"); if (r === 1) return;
    if (keep.includes(String(cellVal(B, rowCells(row)[2])).trim())) row.removeAttribute("hidden"); else row.setAttribute("hidden", "1");
  });
  let af = d.getElementsByTagName("autoFilter")[0];
  if (!af) {
    af = d.createElementNS(NS, "autoFilter");
    const before = [...ws.children].find(c => AFTER_FILTER.includes(c.localName));
    ws.insertBefore(af, before || null);
  }
  const ref = "A1:" + ((af.getAttribute("ref") || "").match(/:([A-Z]+)/) || [, "AJ"])[1] + lastRow;
  af.setAttribute("ref", ref);
  [...af.getElementsByTagName("filterColumn")].forEach(f => af.removeChild(f));
  const fc = d.createElementNS(NS, "filterColumn"), fl = d.createElementNS(NS, "filters");
  fc.setAttribute("colId", "1");
  keep.forEach(v => { const f = d.createElementNS(NS, "filter"); f.setAttribute("val", v); fl.append(f); });
  fc.append(fl); af.append(fc);
  let pr = d.getElementsByTagName("sheetPr")[0];
  if (!pr) { pr = d.createElementNS(NS, "sheetPr"); ws.insertBefore(pr, ws.firstElementChild); }
  pr.setAttribute("filterMode", "1");
  setFilterName(B, sheet, ref);
}

// 02新增统计: blocks of rows per month, one column per day (E = day 1); rebuilt at every download (fillStatsRebuild)
const DAY_COL = day => 4 + day, SUM_COL = 36;
function cellVal(B, c) {
  if (!c) return "";
  const t = c.getAttribute("t"), v = c.getElementsByTagName("v")[0], is = c.getElementsByTagName("is")[0];
  return t === "s" ? B.ss[+v.textContent] : t === "inlineStr" ? (is ? tText(is) : "") : v ? v.textContent : "";
}
function rowCells(row) { const m = {}; [...row.getElementsByTagName("c")].forEach(c => { m[colNum(c.getAttribute("r"))] = c; }); return m; }
function statKind(label) {
  const l = label.trim();
  if (l.includes("未完成")) return { open: l.includes("直接") ? "direct" : "indirect" };
  if (l.includes("汇总")) return { sum: l[0] };
  const s = STAT_ROWS.find(x => x[1] === l); return s ? { key: s[0] } : {};
}
// 02新增统计 is recounted from the task list on every download, nothing of the old sheet is kept but its look
// (owner, 2026-11-26/27). Each month gets the same rows as the LAST month of the imported sheet, in that order and
// with that month's look (colours, borders, row heights): e.g. Janie's A单独/A大群/A小群/A汇总/直接上级未完成/
// B单独/B汇总/间接上级未完成. A file without months uses the 8 rows of STAT_ROWS. Row kinds by their label (statKind):
// a count row = tasks whose code is from that day; 汇总 = sum of the count rows of its letter above; 未完成 = tasks of
// that list open at the end of that day. Months run from the first month of the imported sheet (else the first
// task's month) to this month. Days: 0 on past/today Mon-Fri, Sat/Sun empty; tasks with unreadable codes don't count.
function statValues() {
  const out = {};
  TD().items.forEach(x => {
    const s = source(x.code), d = codeDate(x); if (!s || !d || sheetOf(x) === "unread") return;
    const k = monthCode(d) + "|" + statRow(s); (out[k] ||= {})[d.getDate()] = (out[k][d.getDate()] || 0) + 1;
  });
  return out;
}
// the day a task was closed: its 打X登记日期, else the date of its last note line, else never (still open)
function closedOn(x) {
  if (status(x) !== "OK") return null;
  if (x.xDate) return fromIso(x.xDate);
  const ls = noteLines(x).filter(l => /^\d{4}/.test(l));
  return ls.length ? lineDate(ls[ls.length - 1].slice(0, 4), codeDate(x) || DAY) : codeDate(x);
}
// tasks of a list (direct / indirect) open at the end of each day of a month: {day: n}
function openPerDay(list, m) {
  const out = {}, its = TD().items.filter(x => sheetOf(x) === list);
  const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  for (let day = 1; day <= days; day++) out[day] = its.filter(x => openOn(x, new Date(m.getFullYear(), m.getMonth(), day))).length;
  return out;
}
// a cell style like style s but with a solid yellow fill (added to styles.xml once per style)
function yellowStyle(B, s) {
  const file = "xl/styles.xml"; if (!B.get(file)) return s;
  const cache = B.yellow ||= {}; if ((s || "0") in cache) return cache[s || "0"];
  const d = B.stylesDoc ||= xml(B.text(file));
  const fills = d.getElementsByTagName("fills")[0], xfs = d.getElementsByTagName("cellXfs")[0];
  if (B.yellowFill == null) {
    const f = d.createElementNS(NS, "fill"), p = d.createElementNS(NS, "patternFill"), fg = d.createElementNS(NS, "fgColor"), bg = d.createElementNS(NS, "bgColor");
    p.setAttribute("patternType", "solid"); fg.setAttribute("rgb", "FFFFFF00"); bg.setAttribute("indexed", "64");
    p.append(fg, bg); f.append(p); fills.append(f);
    B.yellowFill = fills.getElementsByTagName("fill").length - 1; fills.setAttribute("count", B.yellowFill + 1);
  }
  const base = xfs.getElementsByTagName("xf")[+(s || 0)], xf = base ? base.cloneNode(true) : d.createElementNS(NS, "xf");
  xf.setAttribute("fillId", B.yellowFill); xf.setAttribute("applyFill", "1"); xfs.append(xf);
  const n = xfs.getElementsByTagName("xf").length; xfs.setAttribute("count", n);
  B.put(file, xmlText(d));
  return cache[s || "0"] = String(n - 1);
}
function fillStatsRebuild(B, sheet) {
  const d = xml(B.text(sheet.file)), sd = d.getElementsByTagName("sheetData")[0];
  const rows = [...sd.getElementsByTagName("row")];
  const header = rows.find(r => r.getAttribute("r") === "1");
  const label = r => { const c = rowCells(r)[4]; return c ? String(cellVal(B, c)).trim() : ""; };
  const month = r => { const c = rowCells(r)[2]; const v = c ? String(cellVal(B, c)).trim() : ""; return /^\d{5}$/.test(v) ? v : ""; };
  const months = [...new Set(rows.filter(r => r !== header).map(month).filter(Boolean))].sort();
  // the layout: the rows of the file's last month (else the standard 8), without B rows when there's no 间接上级 sheet
  const lastBlock = months.length ? rows.filter(r => month(r) === months[months.length - 1]) : [];
  let layout = lastBlock.length ? lastBlock.map(r => ({ label: label(r), row: r }))
    : STAT_ROWS.map(([, l]) => ({ label: l, row: rows.find(r => r !== header && label(r) === l) || rows.find(r => +r.getAttribute("r") === 2) || null }));
  const kindOf = l => statKind(l);
  if (!hasBoss()) layout = layout.filter(({ label: l }) => { const k = kindOf(l); return !(k.key && k.key[0] === "B") && k.sum !== "B" && k.open !== "indirect"; });
  // every list always has its yellow 未完成 row (owner, 2026-11-30: the group's files differ, this tool always has them):
  // a file without one gets it after that list's 汇总 row, with the look of its count rows and a yellow fill
  [["A", "direct", "来自直接上级未完成"], ["B", "indirect", "来自间接上级未完成"]].forEach(([letter, list, l]) => {
    if ((list === "indirect" && !hasBoss()) || layout.some(x => kindOf(x.label).open === list)) return;
    const mine = layout.map((x, i) => [x, i]).filter(([x]) => { const k = kindOf(x.label); return (k.key && k.key[0] === letter) || k.sum === letter; });
    if (!mine.length) return;
    const at = (mine.find(([x]) => kindOf(x.label).sum === letter) || mine[mine.length - 1])[1] + 1;
    const like = (mine.find(([x]) => kindOf(x.label).key) || mine[0])[0].row;
    layout.splice(at, 0, { label: l, row: like, yellow: true });
  });
  // every day cell of a row gets the style most of its day cells have (older versions left some without borders)
  const look = t => {
    const st = styleMap(t), n = {};
    for (let day = 1; day <= 31; day++) { const v = st[4 + day]; if (v && v !== "0") n[v] = (n[v] || 0) + 1; }
    const day = (Object.entries(n).sort((x, y) => y[1] - x[1])[0] || [])[0];
    if (day) for (let k = 1; k <= 31; k++) st[4 + k] = day;
    return st;
  };
  const styles = layout.map(({ row, yellow }) => { const st = row ? look(row) : {}; if (yellow) for (let k = 1; k <= 36; k++) st[k] = yellowStyle(B, st[k]); return st; });
  rows.forEach(r => { if (r !== header) sd.removeChild(r); });
  const vals = statValues();
  const dataMonths = Object.keys(vals).map(k => k.split("|")[0]).sort();
  const first = months[0] || dataMonths[0];
  let m = first ? new Date(2000 + +first.slice(1, 3), +first.slice(3) - 1, 1) : new Date(DAY.getFullYear(), DAY.getMonth(), 1);
  let r = 2;
  while (m <= DAY) {
    const mc = monthCode(m), days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    const open = { direct: openPerDay("direct", m), indirect: openPerDay("indirect", m) };
    const start = r, rowOf = {};       // label kind -> row numbers in this block, for the 汇总 formulas
    layout.forEach(({ label: l, row: t }, k) => {
      const st = styles[k], row = d.createElementNS(NS, "row"), kind = kindOf(l);
      row.setAttribute("r", r);
      ["s", "customFormat", "ht", "customHeight"].forEach(a => { if (t && t.getAttribute(a) != null) row.setAttribute(a, t.getAttribute(a)); });
      if (kind.key) (rowOf[kind.key[0]] ||= []).push(r);
      const sumRows = kind.sum ? rowOf[kind.sum] || [] : null;
      const range = col => sumRows.length ? col + Math.min(...sumRows) + ":" + col + Math.max(...sumRows) : null;
      row.append(cell(d, "A" + r, st[1], "num", bizYear(m)), cell(d, "B" + r, st[2], "num", mc),
        sumRows ? (range("C") ? cell(d, "C" + r, st[3], "f", `SUM(${range("C")})`) : cell(d, "C" + r, st[3], "num", "")) : cell(d, "C" + r, st[3], "num", 1),
        cell(d, "D" + r, st[4], "str", l));
      for (let day = 1; day <= 31; day++) {
        const col = colName(4 + day), date = new Date(m.getFullYear(), m.getMonth(), day);
        const fill = day <= days && date <= DAY && WORKDAYS.includes(date.getDay());
        if (sumRows) { row.append(range(col) ? cell(d, col + r, st[4 + day], "f", `IF(COUNT(${range(col)}),SUM(${range(col)}),"")`) : cell(d, col + r, st[4 + day], "num", "")); continue; }
        const v = kind.key ? (vals[mc + "|" + kind.key] || {})[day] : kind.open ? (fill ? open[kind.open][day] : null) : null;
        row.append(cell(d, col + r, st[4 + day], "num", v != null ? v : fill && (kind.key || kind.open) ? 0 : ""));
      }
      // 月汇总: sum of the month; empty for 未完成 (a count of open tasks doesn't add up), as in Janie's file
      row.append(kind.open ? cell(d, "AJ" + r, st[36], "num", "") : cell(d, "AJ" + r, st[36], "f", sumRows ? (range("AJ") ? `SUM(${range("AJ")})` : "0") : `SUM(E${r}:AI${r})`));
      sd.append(row); r++;
    });
    m = new Date(m.getFullYear(), m.getMonth() + 1, 1);
  }
  const dim = d.getElementsByTagName("dimension")[0]; if (dim) dim.setAttribute("ref", "A1:BF" + (r - 1));
  filterRecentMonths(B, sheet, d, sd, r - 1);
  B.put(sheet.file, xmlText(d));
}

// ---------- the stored Excel (the imported file is the template of every download) ----------
// Kept in the browser's database (IndexedDB, room for big files), not in localStorage (about 5 MB).
function b64(u8) { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); }
function unb64(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
function idb(mode, fn) {
  return new Promise((ok, no) => {
    const open = indexedDB.open("journal", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("files");
    open.onerror = () => no(open.error);
    open.onsuccess = () => {
      const t = open.result.transaction("files", mode), q = fn(t.objectStore("files"));
      t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error);
    };
  });
}
// the imported file; null when an imported list has lost its file (then nothing may be downloaded)
async function templateBytes() {
  const id = TD().templateId;
  if (id) { try { const v = await idb("readonly", s => s.get(id)); if (v) return new Uint8Array(v); } catch (e) {} return null; }
  try { const t = localStorage.getItem(TEMPLATE_KEY); if (t) return unb64(t); } catch (e) {}
  return unb64(DEFAULT_XLSX);
}
async function storeTemplate(u8) {
  const id = "xlsx-" + Date.now();
  await idb("readwrite", s => { s.clear(); return s.put(u8, id); });
  try { localStorage.removeItem(TEMPLATE_KEY); } catch (e) {}
  return id;
}

async function buildXlsx() {
  followClock();
  const td = TD();
  // 须知 6: 先前已传 = 1 (row hidden) for an item closed before the day (sentOn); a row that gets it new is rewritten
  td.items.forEach(x => { if (sentOn(x) && !x.sent) x.edited = true; });
  const bytes = await templateBytes();
  if (!bytes) throw new Error("找不到导入时存下的Excel，请再导入一次你最新的Excel");
  const B = book(await unzip(bytes.buffer));
  // 01 sheets in code order: oldest code first (same code: by number); 旧编码 sheet in the file's order
  const order = (a, b) => (codeDate(a) || 0) - (codeDate(b) || 0) || a.code.localeCompare(b.code) || (a.ord ?? 1e9) - (b.ord ?? 1e9);
  const fileOrder = (a, b) => (a.ord ?? 1e9) - (b.ord ?? 1e9);
  const srcs = readSources(B);
  const list = k => td.items.filter(x => sheetOf(x) === k);
  // a file with no 间接上级 sheet: those tasks are on 01直接上级 (sheetOf); a sheet that is empty in the file
  // gets the 直接上级 sheet's columns and header
  const fromDirect = () => B.text(B.direct.file).replace(/ xr:uid="\{[^}]*\}"/g, "").replace(/<pageSetup([^>]*?) r:id="[^"]*"/, "<pageSetup$1")
    .replace(/<(legacyDrawing|drawing)[^>]*\/>/g, "").replace(/<tabColor[^>]*\/>/, "").replace(/ tabSelected="1"/, "");
  rebuildList(B, "direct", list("direct").sort(order), srcs, B.text(B.direct.file));
  if (B.indirect) { const own = B.text(B.indirect.file); rebuildList(B, "indirect", list("indirect").sort(order), srcs, /<row /.test(own) ? own : fromDirect()); }
  const unread = list("unread").sort(fileOrder);
  if (unread.length && !B.unread) addUnreadSheet(B);
  if (B.unread) rebuildList(B, "unread", unread, srcs, B.text(B.unread.file));
  (td.fsheets || []).forEach(f => {
    const sh = B.sheets.find(s => s.name === f.name);
    if (sh) fillInPlace(B, sh, td.items.filter(x => sheetOf(x) === f.name).sort(fileOrder), f.cols);
  });
  if (B.stats) fillStatsRebuild(B, B.stats);
  // formulas changed: Excel recalculates on opening; the old calculation chain is dropped
  const calc = B.wb.getElementsByTagName("calcPr")[0]; if (calc) calc.setAttribute("fullCalcOnLoad", "1");
  B.put("xl/workbook.xml", xmlText(B.wb));
  B.files = B.files.filter(f => f.name !== "xl/calcChain.xml");
  B.put("xl/_rels/workbook.xml.rels", B.text("xl/_rels/workbook.xml.rels").replace(/<Relationship [^>]*calcChain[^>]*\/>/, ""));
  B.put("[Content_Types].xml", B.text("[Content_Types].xml").replace(/<Override [^>]*calcChain[^>]*\/>/, ""));
  return zip(B.files);
}

// ---------- never lose a task (owner, 2026-11-27) ----------
// td.tally = tasks at import, +1 for each one added here, -1 for each one deleted. At every download the page
// reads its new Excel back and checks: tally = tasks in the list = tasks in the file, and every task of the list
// is in the file (same code, description and notes). If not, a warning names what is missing; 「取消」 = no download.
function tasksTally() { const td = TD(); if (td.tally == null) td.tally = td.items.length; return td.tally; }
const taskKey = x => [x.code, x.desc, x.notes].map(v => String(v || "").replace(/\r/g, "").trim()).join("|");
async function checkNoTaskLost(blob) {
  const td = TD(), want = tasksTally();
  let back;
  try { back = (await importXlsx(blob)).items; } catch (e) { return "下载的文件读不回来：" + e.message; }
  const inFile = {}; back.forEach(x => { const k = taskKey(x); inFile[k] = (inFile[k] || 0) + 1; });
  const missing = td.items.filter(x => { const k = taskKey(x); if (inFile[k]) { inFile[k]--; return false; } return true; });
  const out = [];
  if (want !== td.items.length) out.push(`清单里有 ${td.items.length} 条，应该有 ${want} 条（导入 + 新加 − 删除）。`);
  if (back.length !== td.items.length) out.push(`下载的文件里有 ${back.length} 条，清单里有 ${td.items.length} 条。`);
  if (missing.length) out.push("文件里找不到：\n" + missing.slice(0, 10).map(x => (x.code || "（无编码）") + " " + x.desc.slice(0, 30)).join("\n") + (missing.length > 10 ? `\n……共 ${missing.length} 条` : ""));
  return out.length ? "⚠ 任务数对不上，可能丢了任务：\n" + out.join("\n") : "";
}
async function downloadXlsx() {
  const td = TD();
  if (!td.fileBase.trim()) { toast("先在上面填写文件名"); return; }
  const blob = await buildXlsx();
  const lost = await checkNoTaskLost(blob);
  if (lost && !confirm(lost + "\n\n仍然下载？（按“取消”不下载）")) return;
  const now = new Date(), name = fileName();
  const a = el("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  td.sends.push({ day: today(), time: String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0") });
  td.sends = td.sends.slice(-200);
  syncWeekItems(); save(); renderTodo(); refresh();
  toast("已下载 " + name);
}

// reading the current Excel once: items from both 01 sheets and the F sheets, each remembering its row;
// the file becomes the template. 状态 OK in the file = closed, with or without the X.
async function importXlsx(file) {
  const buf = await file.arrayBuffer(), B = book(await unzip(buf.slice(0)));
  if (!B.direct) throw new Error("找不到“01日常清单-直接上级”子表");
  const items = [], fsheets = [];
  const isOk = v => String(v || "").normalize("NFKC").trim().toUpperCase() === "OK";
  const finish = (x, st) => {
    if (isOk(st) && status(x) !== "OK") x.keptOk = true;
    if (!x.got) { const d = pastDate(x.code.slice(0, 4), x.xDate ? fromIso(x.xDate) : DAY); x.got = d ? iso(d) : today(); }
    // an open task with an empty 进展备注 gets the first action line every task starts with (owner, 2026-11-26)
    if (!x.notes.trim() && status(x) !== "OK") { x.notes = mmdd(fromIso(x.got)) + "已查收"; x.edited = true; }
    items.push(x);
  };
  [B.direct, B.indirect, B.unread].forEach(sh => {
    if (!sh) return;
    const sheet = sh === B.direct ? "direct" : sh === B.indirect ? "indirect" : "unread", notes = sheetComments(B, sh);
    readRows(B, sh).filter(r => r.r > 1).forEach(({ r, cells: c }) => {
      const code = String(c[1] || "").trim(); if (!code && !c[2] && !c[6]) return;
      finish({ code, desc: String(c[2] || ""), notes: String(c[6] || "").replace(/\r/g, ""), xDate: serialToIso(c[4]),
        sent: String(c[5] || "").trim() === "1" ? 1 : 0, got: "", sheet, srcRow: r, ord: items.length, imported: true, comment: notes[r] || "" }, c[3]);
    });
  });
  // F1, F2 … tracking sheets: columns found by their titles
  B.sheets.filter(sh => /^F\d/.test(sh.name)).forEach(sh => {
    const rows = readRows(B, sh), head = rows.find(r => r.r === 1); if (!head) return;
    const titles = Object.entries(head.cells).map(([k, v]) => [+k, String(v || "").trim()]);
    const col = t => (titles.find(([, v]) => v === t) || titles.find(([, v]) => v.startsWith(t)) || [0])[0];
    const cols = { desc: col("事项描述"), st: col("状态"), xd: col("打X登记日期"), sent: col("先前已传"), notes: col("进展备注"), entered: col("入表日期"),
      cats: titles.filter(([, v]) => /^分类\d/.test(v)).sort((a, b) => a[1].localeCompare(b[1])).map(([k]) => k) };
    if (!cols.desc || !cols.notes) return;
    fsheets.push({ name: sh.name, cols });
    const notes = sheetComments(B, sh);
    rows.filter(r => r.r > 1).forEach(({ r, cells: c }) => {
      if (!c[cols.desc] && !c[cols.notes]) return;
      const entered = serialToIso(c[cols.entered]);
      finish({ code: "", desc: String(c[cols.desc] || ""), notes: String(c[cols.notes] || "").replace(/\r/g, ""), xDate: serialToIso(c[cols.xd]),
        sent: String(c[cols.sent] || "").trim() === "1" ? 1 : 0, got: entered || today(), entered, sheet: sh.name,
        cats: cols.cats.map(k => String(c[k] || "").trim()), srcRow: r, ord: items.length, imported: true, comment: notes[r] || "" }, c[cols.st]);
    });
  });
  return { items, fsheets, bytes: new Uint8Array(buf), hasBoss: !!B.indirect };
}
