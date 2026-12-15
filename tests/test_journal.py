"""The journal tab: the text the page writes from the form, and what happens on a new day.

Dates used: Wed 2026-11-25, Thu 11-26, Fri 11-27 (week 48), Mon 11-30 (week 49).
The page starts with the template's example journal (made-up names), so
these tests change only the part they check.
"""
from browser import Journal

# an item as the page stores it (start date, category, text, plan date)
ITEM = "(start, cat, text, plan, closed = '') => ({ id: 'i' + Math.random(), start, cat, text, plan, closed })"


def test_example_journal_loads():
    j = Journal("2026-11-27")
    t = j.text()
    assert t[0] == "@邮件回复1h（MDC，TTT为主）", t[0]
    assert "@总计7h15+" in t
    assert "▲提醒：本周第48周" in t
    assert t[-1] == "*日常清单表：若有未完成的记录，无论有无更新，每周一传递；"
    j.done()


def test_hours_written_like_the_group_leader():
    # one entry: its text in brackets; several: each with its time; 4h15 = 4 h 15 min; 45 = 45 min
    j = Journal("2026-11-27")
    j.set("S.entries = [{cat: 0, text: '寄样给ABC', min: 255, sign: ''}, {cat: 1, text: 'A款', min: 45, sign: ''},"
          " {cat: 1, text: 'B', min: 30, sign: '+'}]")
    t = j.text()
    assert t[0] == "@邮件回复4h15（寄样给ABC）", t[0]
    assert t[1] == "@立项开发1h15+（A款45，B 30+）", t[1]
    assert t[2] == "@搜款推客0h", t[2]
    assert t[8] == "@总计5h30+", t[8]
    j.done()


def test_plus_when_the_line_differs_from_the_last_journal():
    # owner, 2026-12-01: + = the line is not in the last journal saved before today; changing it back gives - again
    j = Journal("2026-11-25")
    j.set(f"const it = {ITEM}; S.focus = [it('1120', '品质', '鞋底开胶', '1203')]")
    assert "-1120品质：鞋底开胶1203" in j.text()                         # no earlier journal: -
    j.open("2026-11-26")
    assert "-1120品质：鞋底开胶1203" in j.text()                         # same as on 11-25
    j.set("S.focus[0].text = '鞋底开胶，1126已换料'")
    assert "+1120品质：鞋底开胶，1126已换料1203" in j.text()
    j.set("S.focus[0].text = '鞋底开胶'")                                 # a slip, typed back
    assert "-1120品质：鞋底开胶1203" in j.text()
    j.set("S.focus[0].text = '鞋底开胶，1126已换料'; S.entries = [{cat: 0, text: '回邮件', min: 30, sign: ''}]")  # hours: 11-26 is kept
    j.open("2026-11-27")
    assert "-1120品质：鞋底开胶，1126已换料1203" in j.text()
    j.done()


def test_clicking_the_sign_turns_it_round_for_that_day_only():
    # owner, 2026-12-02: click + or - to get the other sign; only for that day
    j = Journal("2026-11-26")
    j.set(f"S.archive['2026-11-25'] = '-1120品质：鞋底开胶1203'; const it = {ITEM}; S.focus = [it('1120', '品质', '鞋底开胶', '1203')]")
    j.pg.click("#tabJournal")
    j.pg.click(".icard .sign")
    assert "+1120品质：鞋底开胶1203" in j.text()
    j.set("S.entries = [{cat: 0, text: '回邮件', min: 30, sign: ''}]")    # hours: 11-26 is kept
    j.open("2026-11-27")
    assert "-1120品质：鞋底开胶1203" in j.text()                         # next day: the rule again
    j.done()


def test_earlier_day_compares_with_the_journal_before_it():
    j = Journal("2026-12-01")
    j.set("S.archive['2026-11-25'] = '-1120品质：鞋底开胶1203'; S.archive['2026-11-27'] = '+1120品质：鞋底开胶，1127已换料1203';"
          f" const it = {ITEM}; S.focus = [it('1120', '品质', '鞋底开胶，1127已换料', '1203')]")
    assert "-1120品质：鞋底开胶，1127已换料1203" in j.text()             # same as 11-27
    j.pg.fill("#day", "2026-11-27")
    assert "+1120品质：鞋底开胶，1127已换料1203" in j.text()             # differs from 11-25
    j.done()


def test_x_item_shown_on_its_day_then_gone():
    j = Journal("2026-11-25")
    j.set(f"const it = {ITEM}; S.focus = [it('1120', '', '样品寄出', '1130')]")
    j.open("2026-11-26")
    j.set("S.focus[0].plan = 'X'; S.focus[0].closed = today()")
    assert "+1120样品寄出X" in j.text()
    j.open("2026-11-27")
    assert not [l for l in j.text() if "样品寄出" in l]
    j.done()


def test_plan_date_must_be_after_today():
    j = Journal("2026-11-27")
    j.set(f"const it = {ITEM}; S.focus = [it('1120', '', '今天到期', '1127'), it('1120', '', '明天', '1128'),"
          " it('1120', '', '假日期', '0230'), it('1120', '', '十一月没有31号', '1131')]")
    bad = dict(j.js("genLines().filter(l => l.sec === 'focus').map(l => [l.t, l.bad])"))
    assert bad["-1120今天到期1127"] == "计划日期要晚于今天"
    assert bad["-1120明天1128"] == ""
    assert bad["-1120假日期0230"] == "计划日期要晚于今天"
    assert bad["-1120十一月没有31号1131"] == "计划日期要晚于今天"
    assert j.js("iso(nearestDay('0229', fromIso('2027-12-01')))") == "2028-02-29"
    assert j.js("nearestDay('0229', fromIso('2026-01-15'))") is None
    j.done()


def test_space_after_date_only_before_letter_or_digit():
    j = Journal("2026-11-27")
    j.set(f"const it = {ITEM}; S.focus = [it('1120', '', 'CGA样品', '1201'), it('1120', '', '工厂回复', '1201')]")
    t = j.text()
    assert "-1120 CGA样品1201" in t and "-1120工厂回复1201" in t
    j.done()


def test_new_day_starts_empty_with_grey_hints():
    j = Journal("2026-11-25")
    j.set("S.entries = [{cat: 0, text: '回邮件', min: 60, sign: ''}]; S.f.d2 = '无'; S.f.w5 = '还有一笔'")
    j.open("2026-11-26")
    s = j.js("({ entries: S.entries.length, d2: S.f.d2, prev: S.prev.f.d2, w5: S.f.w5 })")
    assert s == {"entries": 0, "d2": "", "prev": "无", "w5": "还有一笔"}, s      # weekly boxes stay until Friday
    assert "@总计" in j.text()[8]
    j.done()


def test_friday_starts_the_weekly_review():
    # owner, 2026-12-01: only by the 周五更新统计 button, shown on Fridays; opening a Friday changes nothing
    j = Journal("2026-11-26")
    assert j.pg.is_hidden("#week")
    j.set("S.f.w1n = '2'; S.f.w15n = '3'")
    j.open("2026-11-27")
    assert j.js("[S.f.w1n, S.weekDate]") == ["2", "2026-11-20"]
    j.pg.click("#week")                                                # the confirm() is answered OK
    s = j.js("({ w1n: S.f.w1n, w15p: S.f.w15p, weekDate: S.weekDate, hint: S.prev.f.w1n })")
    assert s == {"w1n": "", "w15p": "3", "weekDate": "2026-11-27", "hint": "2"}, s   # this week's 超30天 becomes 上周
    assert "●●每周回顾：以下统计值每周5更新：1127更新" in j.text()
    j.done()


def test_new_week_moves_w_reminders():
    j = Journal("2026-11-27")
    j.set(f"const it = {ITEM}; S.remind = [it('W48', '', '周一传未完日常清单表', '1130')]")
    j.open("2026-11-30")
    t = j.text()
    assert "▲提醒：本周第49周" in t
    assert "+W49周一传未完日常清单表，1130未传，1207" in t, [l for l in t if "W4" in l]   # the page changed the line
    j.done()


def test_c1_count_by_short_name():
    # ABC1/ABCB on one block = 2 clients; the same 简称 on another block counts once
    j = Journal("2026-11-27")
    j.set("S.clients = [{name: 'ABC1/ABCB', role: '前', lines: [{product: '鞋1', orders: {}, items: []}]},"
          " {name: 'ABC1', role: '后', lines: [{product: '鞋2', orders: {}, items: []}]}]")
    assert "●C1有单老客：2客" in j.text()
    j.done()


def test_import_reads_back_what_the_page_wrote():
    # the page's own journal, pasted into 导入现有日志, must give the same journal back
    # (import doesn't know what was changed today, so + items come back as -: start with none)
    j = Journal("2026-11-27")
    j.set("[...S.focus, ...S.remind, ...S.clients.flatMap(c => c.lines.flatMap(l => l.items))].forEach(x => { x.edited = ''; });"
          " Object.keys(S.f).forEach(k => { S.f[k] = S.f[k].replace(NOTE_RE, ''); })")
    r = j.js("""() => { const t = journalText(), p = parseJournal(t); S = p.s; render();
                        return { missed: p.missed, before: t.split('\\r\\n'), after: journalText().split('\\r\\n') }; }""")
    assert r["missed"] == [], r["missed"]
    diff = [(a, b) for a, b in zip(r["before"], r["after"]) if a != b]
    assert not diff and len(r["before"]) == len(r["after"]), diff[:3]
    j.done()


def test_empty_box_leaves_out_its_clause():
    # an empty box: its clause is not written and nothing is red; import reads the shorter line back
    j = Journal("2026-11-27")
    j.set("S.f.w8a = '2'; S.f.w8b = ''; S.f.d4n = ''; S.f.d4q = '1'; S.f.d4c = ''")
    t = j.text()
    assert "*进度核对/船期预警：1127进度核对2；持续关注区登记：进度核对" in "".join(t), [x for x in t if "进度核对/" in x]
    line = next(x for x in t if x.startswith("*客户投诉"))
    assert line.startswith("*客户投诉：1127,知会QC/QA：1条，今入持续关注区登记客诉："), line
    assert j.js("genLines().filter(l => l.t.startsWith('*客户投诉') || l.t.startsWith('*进度核对')).every(l => !l.bad)")
    f = j.js("() => parseJournal(journalText()).s.f")
    assert (f["w8a"], f["w8b"], f["d4n"], f["d4q"], f["d4c"]) == ("2", "", "", "1", ""), f
    j.done()


def test_client_role_is_a_plain_text_box():
    j = Journal("2026-11-27")
    assert j.js("[...document.querySelectorAll('input[list]')].length") == 0
    assert "不写数量" not in j.js("document.body.innerText")
    j.done()


def test_import_keeps_unread_lines_as_own_lines():
    j = Journal("2026-11-27")
    r = j.js("""() => { const t = journalText().split('\\r\\n'); t.splice(12, 0, '这行谁也看不懂'); const p = parseJournal(t.join('\\n'));
                        S = p.s; render(); return { missed: p.missed, after: journalText().split('\\r\\n') }; }""")
    assert r["missed"] == ["这行谁也看不懂"], r["missed"]
    assert r["after"][12] == "这行谁也看不懂", r["after"][10:14]       # kept where it was
    j.done()


def test_own_line_stays_under_its_line():
    j = Journal("2026-11-27")
    j.set(f"const it = {ITEM}; S.focus = [it('1120', '', '第一件', '1201'), it('1120', '', '第二件', '1201'), it('1120', '', '第三件', '1201')];"
          " ensureIds(); S.extra = [{ id: 'e1', after: 'i:' + S.focus[1].id, sec: 'focus', text: '我自己的一行' }]")
    under = lambda: (lambda t: t[t.index("我自己的一行") - 1])(j.text())
    assert under() == "-1120第二件1201"
    # the line it was under is gone: it stays above the line that was below it
    j.set("S.focus.splice(1, 1)")
    assert under() == "-1120第一件1201"
    # both lines around it gone: end of its section, in red
    j.set("S.focus.splice(1, 1)")
    bad = j.js("genLines().find(l => l.t === '我自己的一行').bad")
    assert bad.startswith("它上下的行都没了"), bad
    j.done()


def test_backup_and_restore():
    j = Journal("2026-11-27")
    j.set("S.f.w5 = '备份测试'")
    with j.pg.expect_download() as d:
        j.pg.click("#export")
    path = d.value.path()
    k = Journal("2026-11-27")        # another, empty browser
    k.pg.set_input_files("#import", path)
    k.pg.wait_for_timeout(300)
    assert k.js("S.f.w5") == "备份测试"
    assert k.text() == j.text()
    j.done(), k.done()


def test_data_saved_by_an_older_page_is_brought_up_to_date():
    # 2026-12-02: data saved before the version number gets its fixes once, at load (upgrade), not on every redraw
    labels = ["邮件回复", "立项开发", "搜款推客", "其他开发", "定单相关", "单据", "整样", "其他事务"]
    old = {"hours": [{"label": l, "h": "1h" if i == 0 else "", "note": "回邮件" if i == 0 else ""} for i, l in enumerate(labels)],
           "f": {}, "weekDate": "2026-11-20", "remind": [], "c1none": [], "c2": [], "archive": {}, "prev": None,
           "lastDay": "2026-11-27", "cur": "2026-11-27",
           "focus": [{"start": "1120", "cat": "品质", "text": "鞋底开胶", "plan": "1203", "closed": "", "edited": "2026-11-20"}],
           "clients": [{"name": "ABC1", "role": "前", "lines": [{"product": "鞋1", "qty": "226单5000双，估4000双", "items": []}]}],
           "todo": {"items": [], "sends": [], "openLog": {"2026-11-20": 3}}}
    j = Journal("2026-11-27", state=old)
    t = j.text()
    assert t[0] == "@邮件回复1h（回邮件）", t[0]
    assert "226单5000双，估4000双" in t
    assert j.js("[S.v, 'hours' in S, 'edited' in S.focus[0], 'openLog' in S.todo, 'qty' in S.clients[0].lines[0], S.todo.fileBase]") == \
        [1, False, False, False, False, "日常清单-B01组-姓名"]
    j.done()


def test_looking_at_a_later_day_keeps_todays_x_lines():
    # items closed with X today stay in today's journal, also after picking tomorrow in the date box and coming back
    j = Journal("2026-11-27")
    j.set(f"const it = {ITEM}; S.focus = [it('1120', '品质', '做完了', 'X', today())]")
    j.js("() => { DAY = fromIso('2026-11-28'); markPicked(); render(); }")
    assert not any("做完了" in l for l in j.text())        # tomorrow: gone from the journal
    j.js("() => { DAY = fromIso('2026-11-27'); markPicked(); render(); }")
    assert any(l.endswith("1120品质：做完了X") for l in j.text())
    j.done()


def test_date_box_always_shows_the_pages_day():
    # a sleeping tab comes back with its old date box value restored by the browser (2026-11-30 bug)
    j = Journal("2026-11-30")
    j.js("document.getElementById('day').value = '2026-11-27'; window.dispatchEvent(new PageTransitionEvent('pageshow'))")
    assert j.js("[today(), document.getElementById('day').value]") == ["2026-11-30", "2026-11-30"]
    assert j.pg.get_attribute("#day", "autocomplete") == "off"
    j.done()


def test_picked_day_survives_reload_and_is_yellow():
    j = Journal("2026-11-30")
    j.pg.fill("#day", "2026-11-27")
    assert j.js("[today(), document.getElementById('day').classList.contains('picked')]") == ["2026-11-27", True]
    j.pg.reload()
    assert j.js("[today(), document.getElementById('day').value, document.getElementById('day').classList.contains('picked')]") == ["2026-11-27", "2026-11-27", True]
    j.pg.fill("#day", "2026-11-30")          # back to today: not yellow, and a reload stays on today
    j.pg.reload()
    assert j.js("[today(), document.getElementById('day').classList.contains('picked')]") == ["2026-11-30", False]
    j.done()


def test_number_box_shows_its_whole_hint():
    j = Journal("2026-11-27")
    j.set("S.prev = { f: { w8a: '不知，E组没给数据' } }; S.f.w8a = ''")
    # the hint's width in the box's font must fit inside the box
    w = j.pg.eval_on_selector_all(".field.short input", """bs => bs.filter(b => !b.value).map(b => { const s = document.createElement('span'), cs = getComputedStyle(b);
        s.style.font = cs.font; s.style.position = 'absolute'; s.style.whiteSpace = 'pre'; s.textContent = b.placeholder; document.body.append(s);
        const room = b.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
        const ok = s.offsetWidth <= room + 1; s.remove(); return [b.placeholder, ok]; })""")
    cut = [p for p, fits in w if not fits]
    assert not cut, cut
    j.done()


def test_each_day_keeps_its_own_daily_part():
    # owner, 2026-12-01: going back to a day shows that day as it was; a day never opened starts empty
    j = Journal("2026-12-01")
    j.set("S.f.d2 = '一号的'; S.entries = [{cat: 0, text: '回邮件', min: 60, sign: ''}]")
    j.pg.fill("#day", "2026-11-27")
    assert j.js("[S.f.d2, S.entries.length]") == ["", 0]                 # never opened: empty
    j.set("S.f.d2 = '廿七的'; S.entries = [{cat: 0, text: '回邮件', min: 30, sign: ''}]")    # kept: it has hours
    assert "*接单/出货系统更新：1127廿七的" in j.text()
    j.pg.fill("#day", "2026-11-28")
    assert j.js("[S.f.d2, S.prev.f.d2]") == ["", "廿七的"]              # empty, 27th's value as the grey hint
    j.pg.fill("#day", "2026-11-27")
    assert j.js("S.f.d2") == "廿七的"
    j.pg.fill("#day", "2026-12-01")
    assert j.js("[S.f.d2, S.entries.length]") == ["一号的", 1]
    j.pg.reload()                                                        # stored, not only in the open page
    assert j.js("[today(), S.f.d2]") == ["2026-12-01", "一号的"]
    j.done()


def test_history_only_for_days_with_hours():
    # owner, 2026-12-01: a day is kept (「以前的日志」, its own part) only when it has hours
    j = Journal("2026-12-01")
    j.set("S.entries = []")
    assert "2026-12-01" not in j.js("Object.keys(S.archive)")
    j.set("S.entries = [{cat: 0, text: '回邮件', min: 30, sign: ''}]")
    assert "2026-12-01" in j.js("Object.keys(S.archive)")
    j.pg.fill("#day", "2026-11-27")                                    # only looked at: nothing kept
    j.pg.fill("#day", "2026-12-01")
    assert j.js("['2026-11-27' in S.days, '2026-11-27' in S.archive]") == [False, False]
    j.done()


def test_empty_focus_outputs_wu_and_reimports_cleanly():
    # owner, 2026-12-10: when 持续关注 has no active items, output 无 and ignore it on import
    j = Journal("2026-12-10")
    j.set("S.focus = []")
    t = j.text()
    idx = next(i for i, l in enumerate(t) if l.startswith("▲持续关注"))
    assert t[idx + 1] == "无", t[idx:idx + 3]
    p = j.js("() => { const r = parseJournal(journalText()); return { missed: r.missed, focus: r.s.focus.length, extra: r.s.extra }; }")
    assert p == {"missed": [], "focus": 0, "extra": []}, p
    j.done()


def test_weekly_review_due_highlight():
    # owner, 2026-12-10 / 2026-12-11: #week button lives on the weekly card header, turns red with the card when due/overdue
    due = lambda j: j.js("[document.getElementById('week').classList.contains('due'), document.querySelector(\"details[data-k='weekly:head']\").classList.contains('due')]")
    j = Journal("2026-11-26")                                           # Thursday, weekDate = 2026-11-20
    assert j.js("Boolean(document.querySelector(\"details[data-k='weekly:head'] > summary > #week\") && !document.querySelector('.bar #week'))")
    assert j.pg.is_hidden("#week") and due(j) == [False, False]
    j.open("2026-11-27")                                                # Friday before update: visible + red
    assert not j.pg.is_hidden("#week") and due(j) == [True, True]
    j.pg.click("#week")                                                 # updated on Friday: clears red
    assert not j.pg.is_hidden("#week") and due(j) == [False, False]
    j.set("S.weekDate = '2026-11-20'")                                  # simulate missed Friday, opened Monday
    j.open("2026-11-30")
    assert not j.pg.is_hidden("#week") and due(j) == [True, True]
    j.pg.click("#week")                                                 # caught up on Monday: clears red & hides button
    assert j.js("S.weekDate") == "2026-11-30"
    assert j.pg.is_hidden("#week") and due(j) == [False, False]
    j.done()
