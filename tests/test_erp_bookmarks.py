"""Playwright tests for the old-ERP bookmarklets in erp.html (复制本页 / 粘贴表单)."""
import json
import re
from urllib.parse import unquote

import browser


def _load_bookmarks():
    j = browser.Journal("2026-12-08", page="erp.html")
    items = j.js("""() => [...document.querySelectorAll('.bms > div')].map(div => {
        const a = div.querySelector('a.bm');
        const span = div.querySelector('span');
        return {
            label: a.textContent.trim(),
            href: a.getAttribute('href') || '',
            ver: span ? span.textContent.trim() : '',
        };
    })""")
    j.done()
    assert len(items) == 4, items
    links = {}
    for item in items:
        assert item["href"].startswith("javascript:"), item
        assert re.fullmatch(r"版本 \d{4}-\d{2}-\d{2}", item["ver"]), item
        links[item["label"]] = unquote(item["href"][len("javascript:"):])
    return links


FORM_HTML = """<!doctype html><meta charset="utf-8"><title>Test ERP</title>
<form>
  <input id="f_style" name="style_no" type="text" value="AB123">
  <textarea id="f_notes" name="notes">1201test note</textarea>
  <select id="f_factory" name="factory">
    <option value="A">Factory A</option>
    <option value="B" selected>Factory B</option>
  </select>
  <input id="f_urgent" name="urgent" type="checkbox" checked>
  <label for="f_urgent">加急</label>
  <input id="pack_single" name="pack" type="radio" value="single">
  <label id="lbl_single" for="pack_single" style="display:inline-block;min-width:40px;min-height:16px">单色装</label>
  <input id="pack_mix" name="pack" type="radio" value="mix" checked>
  <label id="lbl_mix" for="pack_mix" style="display:inline-block;min-width:40px;min-height:16px">混色装</label>
  <input id="f_grey" name="grey_box" type="text" value="locked" style="background-color: whitesmoke">
  <input id="f_skip" name="x_guest_date" type="text" value="2026-01-01">
</form>
<table id="t1">
  <tr><th>订单</th><th>数量</th></tr>
  <tr><td>AB123</td><td>100</td></tr>
</table>"""

TARGET_HTML = """<!doctype html><meta charset="utf-8"><title>Target ERP</title>
<form>
  <input id="f_style" name="style_no" type="text" value="OLD00">
  <textarea id="f_notes" name="notes">original note</textarea>
  <select id="f_factory" name="factory">
    <option value="A" selected>Factory A</option>
    <option value="B">Factory B</option>
  </select>
  <input id="f_urgent" name="urgent" type="checkbox">
  <input id="pack_single" name="pack" type="radio" value="single" checked>
  <label for="pack_single">单色装</label>
  <input id="pack_mix" name="pack" type="radio" value="mix">
  <label for="pack_mix">混色装</label>
  <input id="f_grey" name="grey_box" type="text" value="stay" style="background-color: whitesmoke">
  <input id="f_skip" name="x_guest_date" type="text" value="keep">
</form>"""

TABLE_ONLY_HTML = """<!doctype html><meta charset="utf-8"><title>Table Only</title>
<table id="t2">
  <tr><th>客户</th><th>数量</th></tr>
  <tr><td>TEST1</td><td>50</td></tr>
</table>"""


def _setup_ctx():
    ctx = browser.browser().new_context()
    pages = {
        "http://erp.local/pageA": FORM_HTML,
        "http://erp.local/pageB": TARGET_HTML,
        "http://erp.local/table_only": TABLE_ONLY_HTML,
    }
    ctx.route(
        "http://erp.local/**",
        lambda route: route.fulfill(
            status=200,
            content_type="text/html; charset=utf-8",
            body=pages[route.request.url],
        ),
    )
    pg = ctx.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    return ctx, pg, errors


def test_pick_copy_and_paste_subset():
    bms = _load_bookmarks()
    copy_js = bms["复制本页"]
    paste_js = bms["粘贴表单"]
    ctx, pg, errors = _setup_ctx()
    try:
        pg.goto("http://erp.local/pageA")
        pg.evaluate(copy_js)

        assert pg.locator("#smol-copy-bar").is_visible()
        assert pg.locator("#smol-pick-n").text_content() == "0"
        assert pg.locator("#smol-btn-last").is_disabled()
        assert pg.locator("#smol-btn-go").text_content() == "复制全部"

        # Greyed and skipped fields are not pickable
        assert pg.get_attribute("#f_grey", "data-smol-pickable") is None
        assert pg.get_attribute("#f_skip", "data-smol-pickable") is None
        pg.click("#f_grey")
        pg.click("#f_skip")
        assert pg.locator("#smol-pick-n").text_content() == "0"

        # Pick style_no directly and pack via its label
        pg.click("#f_style")
        pg.click("#lbl_mix")
        assert pg.locator("#smol-pick-n").text_content() == "2"
        assert pg.locator("#smol-btn-go").text_content() == "复制 (2)"

        # Execute copy
        pg.click("#smol-btn-go")
        assert pg.locator("#smol-copy-bar").count() == 0
        assert pg.locator("#smol-copy-box").is_visible()
        assert pg.get_attribute("#f_style", "data-smol-pickable") is None

        saved = json.loads(pg.evaluate("localStorage.getItem('smolFormCopy')"))
        assert saved["picked"] == ["style_no", "pack"]
        # Underlying copy still includes every editable box and table
        assert saved["boxes"]["style_no"] == "AB123"
        assert saved["boxes"]["notes"] == "1201test note"
        assert saved["boxes"]["factory"] == "B"
        assert saved["boxes"]["urgent"] is True
        assert saved["boxes"]["pack=mix"] is True
        assert saved["boxes"]["pack=single"] is False
        assert len(saved["tables"]) == 1

        last_map = json.loads(pg.evaluate("localStorage.getItem('smolFormPicked')"))
        assert last_map["/pageA"] == ["style_no", "pack"]

        # Paste onto target page: only style_no and pack should change
        pg.goto("http://erp.local/pageB")
        pg.evaluate(paste_js)
        assert pg.input_value("#f_style") == "AB123"
        assert pg.is_checked("#pack_mix") is True
        assert pg.input_value("#f_notes") == "original note"
        assert pg.input_value("#f_factory") == "A"
        assert pg.is_checked("#f_urgent") is False
        assert "仅粘贴已选的 2 个框" in pg.locator("#smol-paste-box").text_content()

        # Undo on style_no restores its original value
        pg.locator("#f_style + .smol-note").click()
        assert pg.input_value("#f_style") == "OLD00"

        assert not errors, errors
    finally:
        ctx.close()


def test_last_picked_select_all_cancel_and_full_copy():
    bms = _load_bookmarks()
    copy_js = bms["复制本页"]
    paste_js = bms["粘贴表单"]
    ctx, pg, errors = _setup_ctx()
    try:
        pg.goto("http://erp.local/pageA")
        pg.evaluate(
            "localStorage.setItem('smolFormPicked', JSON.stringify({'/pageA': ['style_no', 'factory']}))"
        )
        pg.evaluate(copy_js)

        # Last picked restores saved selection for this path
        assert not pg.locator("#smol-btn-last").is_disabled()
        pg.click("#smol-btn-last")
        assert pg.locator("#smol-pick-n").text_content() == "2"

        # Select all toggles to 5/5 and 清空, then back to 0/5
        pg.click("#smol-btn-all")
        assert pg.locator("#smol-pick-n").text_content() == "5"
        assert pg.locator("#smol-btn-all").text_content() == "清空"
        assert pg.locator("#smol-btn-go").text_content() == "复制全部"
        pg.click("#smol-btn-all")
        assert pg.locator("#smol-pick-n").text_content() == "0"
        assert pg.locator("#smol-btn-all").text_content() == "全选"

        # Cancel exits cleanly without saving smolFormCopy
        pg.click("#smol-btn-cancel")
        assert pg.locator("#smol-copy-bar").count() == 0
        assert pg.evaluate("localStorage.getItem('smolFormCopy')") is None

        # Clicking 复制本页 twice toggles pick mode off
        pg.evaluate(copy_js)
        assert pg.locator("#smol-copy-bar").is_visible()
        pg.evaluate(copy_js)
        assert pg.locator("#smol-copy-bar").count() == 0

        # Copying with 0 selected copies full form without `picked`
        pg.evaluate(copy_js)
        pg.click("#smol-btn-go")
        saved = json.loads(pg.evaluate("localStorage.getItem('smolFormCopy')"))
        assert "picked" not in saved

        pg.goto("http://erp.local/pageB")
        pg.evaluate(paste_js)
        assert pg.input_value("#f_style") == "AB123"
        assert pg.input_value("#f_factory") == "B"
        assert pg.is_checked("#f_urgent") is True
        assert pg.is_checked("#pack_mix") is True

        assert not errors, errors
    finally:
        ctx.close()


def test_table_only_page_enters_column_pick_and_full_copy():
    bms = _load_bookmarks()
    copy_js = bms["复制本页"]
    ctx, pg, errors = _setup_ctx()
    try:
        pg.goto("http://erp.local/table_only")
        pg.evaluate(copy_js)
        assert pg.locator("#smol-copy-bar").is_visible()
        assert pg.locator("tr[data-smol-col-row]").count() == 1
        assert pg.locator("#smol-btn-last").count() == 0

        # Clicking 复制全部 with 0 columns picked copies full table JSON and cleans up checkbox row
        pg.click("#smol-btn-go")
        assert pg.locator("#smol-copy-bar").count() == 0
        assert pg.locator("tr[data-smol-col-row]").count() == 0
        assert pg.locator("#smol-copy-box").is_visible()
        saved = json.loads(pg.evaluate("localStorage.getItem('smolFormCopy')"))
        assert saved["boxes"] == {}
        assert len(saved["tables"]) == 1
        assert saved["tables"][0]["heads"] == ["客户", "数量"]
        assert saved["tables"][0]["rows"] == [["TEST1", "50"]]
        assert not errors, errors
    finally:
        ctx.close()


def test_table_column_pick_filter_copy_text_and_reader_mode():
    bms = _load_bookmarks()
    copy_js = bms["复制本页"]
    ctx = browser.browser().new_context()
    # Build a synthetic ASP.NET-like table with dates relative to today so the
    # 7-day filter is deterministic regardless of wall-clock date.
    from datetime import date, timedelta

    today = date.today()
    d_recent = today - timedelta(days=3)
    d_edge = today - timedelta(days=7)
    d_old = today - timedelta(days=25)
    d_future = today + timedelta(days=5)

    summary_html = f"""<!doctype html><meta charset="utf-8"><title>客户小结测试</title>
<form>
  <select name="year_filter"><option value="2026" selected>2026</option></select>
</form>
<table id="grid">
  <tr><th>月份</th><th>互动简评</th><th>本周小结</th><th>编辑者</th><th>完成日期</th></tr>
  <tr>
    <td>{d_recent.month}</td>
    <td>{d_recent.strftime('%Y%m%d')}客人确认 + 4款3000双 → 待回样</td>
    <td>{d_recent.strftime('%m%d')}推进OK，- 包装待定？</td>
    <td>甲</td>
    <td>{d_recent.strftime('%Y-%m-%d')} 10:00</td>
  </tr>
  <tr>
    <td>{d_edge.month}</td>
    <td>{d_edge.strftime('%m%d')}边缘第7天记录 ○ 跟进中</td>
    <td>{d_edge.strftime('%m%d')}确认1200双！</td>
    <td>乙</td>
    <td>{d_edge.strftime('%Y-%m-%d')} 09:00</td>
  </tr>
  <tr>
    <td>{d_old.month}</td>
    <td>{d_old.strftime('%m%d')}很久以前的记录，下周计划{d_future.strftime('%m%d')}</td>
    <td>{d_old.strftime('%m%d')}旧小结</td>
    <td>丙</td>
    <td>{d_old.strftime('%Y-%m-%d')} 08:00</td>
  </tr>
</table>"""

    ctx.route(
        "http://erp.local/summary",
        lambda route: route.fulfill(
            status=200,
            content_type="text/html; charset=utf-8",
            body=summary_html,
        ),
    )
    pg = ctx.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    try:
        pg.goto("http://erp.local/summary")
        pg.evaluate(copy_js)

        # Checkbox row injected directly above header row
        assert pg.locator("tr[data-smol-col-row]").count() == 1
        assert pg.locator("#smol-col-panel").is_hidden()

        # Pick 月份 via checkbox row and 本周小结 via header cell click
        pg.locator("[data-smol-col-pick='0:0']").click()
        pg.locator("[data-smol-col-head='0:2']").click()
        assert pg.locator("[data-smol-col-pick='0:0']").get_attribute("aria-checked") == "true"
        assert pg.locator("[data-smol-col-pick='0:2']").get_attribute("aria-checked") == "true"
        assert pg.locator("#smol-col-n").text_content() == "2"
        assert pg.locator("#smol-col-panel").is_visible()
        assert pg.input_value("#smol-days") == "7"
        assert "匹配 2 / 3 行" in pg.locator("#smol-match-stat").text_content()

        # Setting days to 0 matches all 3 rows; back to 7 matches 2
        pg.fill("#smol-days", "0")
        assert "匹配 3 / 3 行" in pg.locator("#smol-match-stat").text_content()
        pg.fill("#smol-days", "7")
        assert "匹配 2 / 3 行" in pg.locator("#smol-match-stat").text_content()

        # Clear columns hides colPanel, then re-pick 3 columns
        pg.click("#smol-btn-clearcols")
        assert pg.locator("#smol-col-n").text_content() == "0"
        assert pg.locator("#smol-col-panel").is_hidden()

        pg.locator("[data-smol-col-pick='0:0']").click()
        pg.locator("[data-smol-col-pick='0:1']").click()
        pg.locator("[data-smol-col-pick='0:2']").click()

        # Test 复制文本: intercept execCommand('copy') to inspect clipboard payload
        pg.evaluate("""() => {
            window.__copied = '';
            const orig = document.execCommand.bind(document);
            document.execCommand = (cmd) => {
                if (cmd === 'copy' && document.activeElement) window.__copied = document.activeElement.value || '';
                return orig(cmd);
            };
        }""")
        pg.click("#smol-btn-text")
        assert pg.locator("#smol-copy-bar").count() == 0
        assert pg.locator("tr[data-smol-col-row]").count() == 0
        copied = pg.evaluate("window.__copied")
        assert "最近 7 天 · 2/3 条" in copied
        assert "推进OK" in copied
        assert "边缘第7天记录" in copied
        assert "旧小结" not in copied

        # Re-open pick mode and test 舒适查看 (reader mode in new tab)
        pg.evaluate(copy_js)
        pg.locator("[data-smol-col-pick='0:0']").click()
        pg.locator("[data-smol-col-pick='0:1']").click()
        pg.locator("[data-smol-col-pick='0:2']").click()
        with ctx.expect_page() as pop_info:
            pg.click("#smol-btn-read")
        reader = pop_info.value
        reader.wait_for_load_state("domcontentloaded")
        reader_errors = []
        reader.on("pageerror", lambda e: reader_errors.append(str(e)))

        assert "显示 2 / 3 条" in reader.locator("#r-stat").text_content()
        assert reader.locator(".card").count() == 2
        # Verify symbol & date color-coding classes rendered
        assert reader.locator(".tok-date.recent").count() >= 2
        assert reader.locator(".tok-pos").count() >= 2
        assert reader.locator(".tok-neg").count() >= 2
        assert reader.locator(".tok-mid").count() >= 2
        assert reader.locator(".tok-arr").count() >= 1
        assert reader.locator(".tok-num").count() >= 2

        # Live filter inside 舒适查看: set days to 0 -> 3 cards, keyword filter -> 1 card
        reader.fill("#r-days", "0")
        assert reader.locator(".card").count() == 3
        reader.fill("#r-q", "旧小结")
        assert reader.locator(".card").count() == 1
        reader.close()

        assert not reader_errors, reader_errors
        assert not errors, errors
    finally:
        ctx.close()


def test_paged_gridview_inside_layout_table_is_recognized():
    bms = _load_bookmarks()
    copy_js = bms["复制本页"]
    ctx = browser.browser().new_context()
    paged_html = """<!doctype html><meta charset="utf-8"><title>客户总表测试</title>
<table id="outer_layout">
  <tr><td>搜索栏</td><td>工具栏</td></tr>
  <tr><td colspan="2">
    <table id="GridView1">
      <tr><th>组长</th><th>业务</th><th>客户</th></tr>
      <tr><td>甲</td><td>乙</td><td>TEST_A</td></tr>
      <tr><td>丙</td><td>丁</td><td>TEST_B</td></tr>
      <tr><td colspan="3"><table><tr><td><span>1</span></td><td><a>2</a></td><td><a>3</a></td></tr></table></td></tr>
    </table>
  </td></tr>
</table>"""
    ctx.route(
        "http://erp.local/paged",
        lambda route: route.fulfill(
            status=200,
            content_type="text/html; charset=utf-8",
            body=paged_html,
        ),
    )
    pg = ctx.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    try:
        pg.goto("http://erp.local/paged")
        pg.evaluate(copy_js)

        # Only GridView1 gets a checkbox row — not outer_layout, not the 1-row pager table
        assert pg.locator("tr[data-smol-col-row]").count() == 1
        assert pg.locator("#GridView1 tr[data-smol-col-row]").count() == 1

        # Picking 客户 column with days=0 matches the 2 real data rows (pager row excluded)
        pg.locator("[data-smol-col-pick='0:2']").click()
        pg.fill("#smol-days", "0")
        assert "匹配 2 / 2 行" in pg.locator("#smol-match-stat").text_content()

        # Full copy also captures GridView1 with its 2 data rows (excluding pager)
        pg.click("#smol-btn-go")
        saved = json.loads(pg.evaluate("localStorage.getItem('smolFormCopy')"))
        assert len(saved["tables"]) == 1
        assert saved["tables"][0]["id"] == "GridView1"
        assert saved["tables"][0]["rows"] == [["甲", "乙", "TEST_A"], ["丙", "丁", "TEST_B"]]
        assert not errors, errors
    finally:
        ctx.close()
