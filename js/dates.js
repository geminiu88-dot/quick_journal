// Dates: MMDD codes, ISO weeks, the business year. Used by every tab.
"use strict";

// ---------- dates ----------
function iso(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function fromIso(s) { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); }
// the real date today (the date box may show another day: DAY)
const realToday = () => { const n = new Date(); return iso(new Date(n.getFullYear(), n.getMonth(), n.getDate())); };
function mmdd(d) { return String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0"); }
function isoWeek(d) {
  const t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  t.setDate(t.getDate() + 3 - (t.getDay() + 6) % 7);
  const w1 = new Date(t.getFullYear(), 0, 4);
  return 1 + Math.round(((t - w1) / 864e5 - 3 + (w1.getDay() + 6) % 7) / 7);
}
function monday(d) { const t = new Date(d); t.setDate(t.getDate() - (t.getDay() + 6) % 7); return t; }
function lastFriday(d) { const t = new Date(d); t.setDate(t.getDate() - (t.getDay() + 2) % 7); return t; }
// A 4-digit MMDD has no year. Three ways to pick it, each named for its rule:
//   nearestDay    the year that puts it within half a year of ref (plan dates in the journal, 每周回顾 dates)
//   dayOnOrBefore the latest such day on or before ref (a code or a record line is never from the future)
//   dayOnOrAfter  the first such day on or after ref (a to-do plan date after its line's date; a closing date)
function nearestDay(s, ref) {
  if (!/^\d{4}$/.test(s)) return null;
  const m = +s.slice(0, 2), d = +s.slice(2);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  let y = ref.getFullYear(), t = new Date(y, m - 1, d);
  if (t - ref > 182 * 864e5) y--;
  else if (ref - t > 182 * 864e5) y++;
  t = new Date(y, m - 1, d);
  return t.getMonth() === m - 1 && t.getDate() === d ? t : null;
}

function dayOnOrBefore(md, ref) {
  if (!/^\d{4}$/.test(md)) return null;
  let d = new Date(ref.getFullYear(), +md.slice(0, 2) - 1, +md.slice(2));
  if (d.getMonth() !== +md.slice(0, 2) - 1) return null;
  if (d > ref) d = new Date(ref.getFullYear() - 1, +md.slice(0, 2) - 1, +md.slice(2));
  return d;
}
function dayOnOrAfter(md, ref = DAY) {
  if (!/^\d{4}$/.test(md)) return null;
  ref ||= DAY;
  const m = +md.slice(0, 2) - 1, day = +md.slice(2);
  const d = new Date(ref.getFullYear(), m, day);
  if (d.getMonth() !== m || d.getDate() !== day) return null;
  return d < ref ? new Date(ref.getFullYear() + 1, m, day) : d;
}

const y2 = y => "2" + String(y % 100).padStart(2, "0");                              // 2024 -> "224"
const monthCode = d => y2(d.getFullYear()) + String(d.getMonth() + 1).padStart(2, "0");    // -> "22401"
const bizYear = d => y2(d.getFullYear() + (d.getMonth() >= 10 ? 1 : 0));                    // business year starts in November
