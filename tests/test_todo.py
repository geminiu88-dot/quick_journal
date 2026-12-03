"""The 日常清单 tab: codes in pasted messages, status, the journal's counts line, the Excel download.

Made-up tasks only. Codes: MMDD + letter + "-" + number (1124G-02). Letters
of group B01 (SOURCES in the page): none = 大老板 (his own list, 01间接上级),
G = 大老板 to the whole group, A = 组长, Z = 全组通知, X = 小组通知.
"""
import openpyxl

from browser import Journal

# a task as the page stores it
TASK = "(code, notes, got, more = {}) => Object.assign({ code, desc: '描述', notes, xDate: '', sent: 0, okSent: false, got }, more)"


def tasks(j, *rows):
    """Replace the to-do list with these tasks: (code, notes, got date[, extra fields])."""
    j.js(f"rows => {{ const t = {TASK}; TD().items = rows.map(r => t(...r)); TD().items.forEach(syncOk); save(); }}", list(rows))


def test_codes_found_anywhere_in_a_message():
    j = Journal("2026-11-27")
    got = j.js("parseMessages('大老板：1124G-2 下周一前回复样品意见\\n补充：要照片\\n组长 1125A-01，报价单发我')")
    assert [x["code"] for x in got] == ["1124G-02", "1125A-01"], got
    assert "下周一前回复样品意见 补充：要照片" in got[0]["desc"], got[0]["desc"]      # the line after belongs to it
    j.done()


def test_status_ok_and_g():
    # 须知 5: OK when the last note line ends in X; G when a note line starts with today's date
    j = Journal("2026-11-27")
    s = j.js("""[{ notes: '1124已查收\\n1126已回复X' }, { notes: '1124已查收\\n1127在等工厂1201' }, { notes: '1124已查收1201' }]
               .map(x => status(x))""")
    assert s == ["OK", "G", ""], s
    j.done()


def test_plan_date_also_on_a_line_without_its_date():
    # 须知 5: the last line ends with the plan date; the card's plan box and the red check read it the same way
    j = Journal("2026-11-27")
    tasks(j, ("1124A-01", "1124已查收\n等回复1130", "2026-11-24"))
    assert j.js("x => [readNotes(TD().items[0]).plan, iso(planDate(TD().items[0]))]") == ["1130", "2026-11-30"]
    j.pg.click("#tabTodo")
    assert j.pg.input_value(".cardbtns input.short") == "1130"
    assert not any("计划日期" in p for p in j.js("problems(TD().items[0])"))
    j.done()


def test_past_plan_date_said_once_and_buttons_stay_on_one_line():
    # owner, 2026-12-02: a passed plan date was said twice and squeezed the buttons into one-character columns
    j = Journal("2026-12-02")
    tasks(j, ("1124A-01", "1124已查收\n1127问工厂，寄样7天内/时效快1130", "2026-11-24"))
    j.pg.set_viewport_size({"width": 1000, "height": 600})
    j.pg.click("#tabTodo")
    bar = j.pg.inner_text(".cardbtns")
    assert bar.count("1130 已过") == 1 and "要晚于今天" not in bar, bar
    assert all(h < 30 for h in j.js("[...document.querySelectorAll('.cardbtns button')].map(b => b.offsetHeight)"))
    j.done()


def test_journal_line_counts():
    j = Journal("2026-11-27")      # Friday
    tasks(j, ("1127A-01", "1127已查收1201", "2026-11-27"),            # came in today
             ("1120G-01", "1120已查收\n1127已回复X", "2026-11-20"),    # closed today
             ("1118Z-01", "1118已查收1203", "2026-11-18"))             # still open
    assert j.js("[todoCount('tdIn'), todoCount('tdDone'), todoCount('tdOpen'), todoCount('tdSent')]") == [1, 1, 2, "未传"]
    assert "*组内日常清单表：1127当天接收1，当天完成1，未结2，传递：未传" in j.text()
    j.done()


def test_nothing_new_means_wuchuan_except_monday_with_open_tasks():
    j = Journal("2026-11-27")      # Friday: nothing in, nothing closed -> 无传
    tasks(j, ("1118Z-01", "1118已查收1203", "2026-11-18"))
    assert j.js("todoCount('tdSent')") == "无传"
    j.open("2026-11-30")           # Monday: open tasks are sent every Monday -> 未传
    assert j.js("todoCount('tdSent')") == "未传"
    j.done()


def test_boss_list_has_its_own_line():
    j = Journal("2026-11-27")
    tasks(j, ("1127-01", "1127已查收1201", "2026-11-27", {"sheet": "indirect"}),
             ("1127A-01", "1127已查收1201", "2026-11-27"))
    t = j.text()
    assert "*组内日常清单表：1127当天接收1，当天完成0，未结1，传递：未传" in t
    assert "*老板日常清单表：1127当天接收1，当天完成0，未结1，传递：未传" in t
    j.done()


def test_boss_line_can_be_left_out_of_the_journal():
    boss = lambda j: next((l for l in j.text() if l.startswith("*老板日常清单表：")), "")
    j = Journal("2026-11-27")
    tasks(j, ("1127-01", "1127已查收1201", "2026-11-27", {"sheet": "indirect"}))
    j.set("")                                               # redraw the form, as after reading the Excel
    assert boss(j)
    j.pg.check("#bossLine")
    assert not boss(j)
    assert any(l.startswith("*组内日常清单表：") for l in j.text())
    assert j.js('todoCount("tdBOpen")') == 1               # the 日常清单 tab still counts them
    j.open("2026-11-27")                                    # remembered after a reload
    assert j.pg.is_checked("#bossLine") and not boss(j)
    j.pg.uncheck("#bossLine")
    assert boss(j).startswith("*老板日常清单表：1127当天接收1")
    j.done()


def download(j):
    """Press 下载Excel and open the file."""
    with j.pg.expect_download() as d:
        j.js("downloadXlsx()")
    path = str(d.value.path()) + ".xlsx"
    d.value.save_as(path)
    return openpyxl.load_workbook(path)


def stats(wb, month):
    """02新增统计 of one month (e.g. '22611'): {row label: [day 1 .. day 31]}."""
    out = {}
    for row in wb["02新增统计"].iter_rows(min_row=2, values_only=True):
        if str(row[1]) == month:
            out[str(row[3]).strip()] = list(row[4:35])
    return out


def test_excel_tasks_and_new_counts():
    j = Journal("2026-11-27")
    tasks(j, ("1124G-01", "1124已查收1201", "2026-11-24"),
             ("1124G-02", "1124已查收\n1126已回复X", "2026-11-24"),
             ("1125A-01", "1125已查收1202", "2026-11-25"),
             ("1126-01", "1126已查收1203", "2026-11-26", {"sheet": "indirect"}))
    wb = download(j)
    rows = [r for r in wb["01日常清单-直接上级"].iter_rows(min_row=2, values_only=True) if r[0]]
    assert sorted(r[0] for r in rows) == ["1124G-01", "1124G-02", "1125A-01"], rows
    s = stats(wb, "22611")       # 月份 = 2 + YY + MM: November 2026 = 22611
    a1, a2, b1 = s["A来自直接上级-单独通知"], s["A来自直接上级-全组大群通知"], s["B来自间接上级-单独通知"]
    assert (a2[23], a1[24], b1[25]) == (2, 1, 1), (a2[20:27], a1[20:27], b1[20:27])
    assert a1[22] == 0 and a1[27] is None and a1[28] in (None, ""), a1[20:30]   # past weekday 0, Sat empty
    j.done()


def test_x_date_is_the_date_of_the_x_line():
    # owner, 2026-12-01: 打X登记日期 = the date the X line starts with, also typed by hand; no date: the journal's day
    j = Journal("2026-12-01")
    tasks(j, ("1125A-01", "1125已查收\n1127已完成X", "2026-11-25"), ("1126A-01", "1126已查收\n已完成X", "2026-11-26"))
    assert j.js("TD().items.map(x => x.xDate)") == ["2026-11-27", "2026-12-01"]
    j.done()


def test_open_count_as_on_the_journals_day():
    # 未结 on a picked day: tasks that had come in by then and weren't closed by then
    j = Journal("2026-12-01")
    tasks(j, ("1125A-01", "1125已查收1205", "2026-11-25"),              # open
             ("1130A-01", "1130已查收1205", "2026-11-30"),              # came in after the 27th
             ("1120A-01", "1120已查收\n1128已完成X", "2026-11-20"))      # closed on the 28th
    assert j.js("todoCount('tdOpen')") == 2
    j.pg.fill("#day", "2026-11-27")
    assert j.js("[todoCount('tdOpen'), todoCount('tdIn'), todoCount('tdDone')]") == [2, 0, 0]
    j.pg.fill("#day", "2026-11-28")
    assert j.js("[todoCount('tdOpen'), todoCount('tdDone')]") == [1, 1]
    j.done()


def test_send_reminder_follows_the_downloads():
    # owner, 2026-12-01: the list is sent every Monday no matter what; the reminder's 已传 part is written by the page
    j = Journal("2026-11-30")                                           # Monday
    j.set(f"S.remind = [{{ start: 'W49', cat: '', text: '周一传未完日常清单表，1123已传，1126已传，', plan: '1207', closed: '' }}];"
          " S.archive['2026-11-29'] = '-W49周一传未完日常清单表，1130未传，1207'")                 # the last journal
    tasks(j, ("1118Z-01", "1118已查收\n1120已完成X", "2026-11-18"))   # nothing open, nothing new
    assert "-W49周一传未完日常清单表，1130未传，1207" in j.text()
    assert j.js("todoCount('tdSent')") == "未传"                         # Monday: always 未传 until sent
    j.js("TD().sends.push({ day: today(), time: '09:30' }); syncWeekItems(); save()")
    assert "+W49周一传未完日常清单表，1130已传，1207" in j.text()
    j.pg.fill("#day", "2026-12-01")
    assert "-W49周一传未完日常清单表，1130已传，1207" in j.text()
    j.pg.fill("#day", "2026-11-27")                                     # last week: no download recorded
    assert "-W48周一传未完日常清单表，1123未传，1130" in j.text()
    j.done()


def test_sent_follows_the_journals_day():
    # 先前已传: closed before the journal's day (worked out, so going back gives that day's answer)
    j = Journal("2026-12-01")
    tasks(j, ("1125A-01", "1125已查收\n1127已完成X", "2026-11-25"))
    assert j.js("sentOn(TD().items[0])") is True
    j.pg.fill("#day", "2026-11-27")
    assert j.js("sentOn(TD().items[0])") is False
    j.done()


def test_closing_codeless_f_sheet_task_does_not_crash():
    # F-sheet tasks have no boss code (codeDate returns null): closing with X must still set xDate cleanly
    j = Journal("2026-11-27")
    j.js("TD().fsheets = [{ name: 'F1模具周1周4', cols: { desc: 1, st: 2, xd: 3, sent: 4, notes: 5 } }]")
    tasks(j, ("", "1124已查收1201", "2026-11-24", {"sheet": "F1模具周1周4"}))
    j.pg.click("#tabTodo")
    j.pg.click(".cardbtns button:has-text('收官 X')")
    assert j.js("[status(TD().items[0]), TD().items[0].xDate]") == ["OK", "2026-11-27"]
    j.done()


def test_plan_box_does_not_overwrite_trailing_numbers():
    # trailing quantities/years like 5000 or 10110 are not plan dates and must not be eaten by the plan box or 收官 X
    j = Journal("2026-11-27")
    tasks(j, ("1127A-01", "1127工厂下单5000", "2026-11-27"),
             ("1127A-02", "1127确认10110", "2026-11-27"))
    assert j.js("TD().items.map(x => readNotes(x).plan)") == ["", ""]
    j.pg.click("#tabTodo")
    plan_box = j.pg.locator(".card").nth(0).locator(".cardbtns input.short")
    plan_box.fill("1205")
    assert j.js("TD().items[0].notes") == "1127工厂下单5000 1205"
    plan_box.fill("1210")
    assert j.js("TD().items[0].notes") == "1127工厂下单5000 1210"
    # 收官 X on a line ending in a non-date 4-digit number keeps that number
    j.js("TD().items[0].notes = '1127工厂下单5000'; renderTodo()")
    j.pg.locator(".card").nth(0).locator(".cardbtns button:has-text('收官 X')").click()
    assert j.js("TD().items[0].notes") == "1127工厂下单5000。X"
    j.done()


def test_reopening_sent_task_clears_sent():
    # reopening a previously closed+sent task clears x.sent so it isn't hidden on export
    j = Journal("2026-11-27")
    tasks(j, ("1120A-01", "1120已查收\n1122已完成X", "2026-11-20", {"sent": 1, "xDate": "2026-11-22"}))
    assert j.js("sentOn(TD().items[0])") is True
    j.pg.click("#tabTodo")
    j.pg.click("details.fold summary")
    notes = j.pg.locator("details.fold textarea.notes").first
    notes.fill("1120已查收\n1122已完成X\n1127客户要改1205")
    assert j.js("[status(TD().items[0]), TD().items[0].sent, sentOn(TD().items[0])]") == ["G", 0, False]
    j.done()
