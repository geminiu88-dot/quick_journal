"""Playwright tests for the old-ERP bookmarklets in erp.html (复制本页 / 粘贴表单)."""
from html.parser import HTMLParser
import json
from urllib.parse import unquote

import browser


class _BookmarkParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self._href = None
        self._text = []
        self.links = {}

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            d = dict(attrs)
            if "bm" in d.get("class", "").split():
                self._href = d.get("href", "")
                self._text = []

    def handle_data(self, data):
        if self._href is not None:
            self._text.append(data)

    def handle_endtag(self, tag):
        if tag == "a" and self._href is not None:
            label = "".join(self._text).strip()
            if self._href.startswith("javascript:"):
                self.links[label] = unquote(self._href[len("javascript:"):])
            self._href = None


def _load_bookmarks():
    p = _BookmarkParser()
    p.feed((browser.PAGES / "erp.html").read_text(encoding="utf-8"))
    return p.links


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


def test_table_only_page_copies_immediately():
    bms = _load_bookmarks()
    copy_js = bms["复制本页"]
    ctx, pg, errors = _setup_ctx()
    try:
        pg.goto("http://erp.local/table_only")
        pg.evaluate(copy_js)
        assert pg.locator("#smol-copy-bar").count() == 0
        assert pg.locator("#smol-copy-box").is_visible()
        saved = json.loads(pg.evaluate("localStorage.getItem('smolFormCopy')"))
        assert saved["boxes"] == {}
        assert len(saved["tables"]) == 1
        assert not errors, errors
    finally:
        ctx.close()
