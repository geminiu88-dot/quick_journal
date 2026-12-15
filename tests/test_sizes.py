"""The 尺码 tab (sizes.html): type a size in one box, read the other boxes.

The table below is what the page showed on 2026-11-27 with the brand charts
copied that day. If a chart is changed on purpose, change the table here too.
Boxes: 0 = mm, 1 = EU, 2 = UK, 3 = US. Default chart 自动.
"""
import tempfile
from pathlib import Path

from openpyxl import Workbook

from browser import Journal

# (box typed in, text typed) -> (mm, EU, UK, US shown, chart used)
AUTO = [
    ((1, "38"), ("253", "38", "5", "5-5.5", "Birkenstock")),       # EU: Birkenstock first (adults)
    ((1, "42"), ("280", "42", "8", "9-9.5", "Birkenstock")),
    ((1, "25"), ("167", "25", "7.5", "8", "Clarks")),               # kids' EU: Clarks
    ((2, "7"), ("273", "41", "7", "8", "Clarks")),                  # UK: Clarks
    ((3, "9"), ("283", "42.5", "8", "9", "Nike")),                  # US: Nike
    ((0, "25"), ("25", "37.5", "4.5", "7", "Clarks")),              # under 60 in the mm box = cm
]


def boxes(j, box, text):
    j.pg.fill(f"#b{box}", text)
    n = j.pg.locator("#boxes input").count()
    return tuple(j.pg.input_value(f"#b{k}") for k in range(n))


def test_auto_chart_table():
    for (box, text), (*want, chart) in AUTO:
        j = Journal("2026-11-27", page="sizes.html")     # a fresh page each time: the UK/US switches remember the last part used
        got = boxes(j, box, text)
        assert got == tuple(want), f"typed {text} in box {box}: {got}, expected {tuple(want)}"
        assert chart in j.pg.text_content("#src"), j.pg.text_content("#src")
        j.done()


def test_mm_is_eu_divided_by_015():
    # the owner's one formula: mm = EU / 0.15 (shoe/last length)
    j = Journal("2026-11-27", page="sizes.html")
    for eu in ["36", "38", "40", "42", "44"]:
        assert boxes(j, 1, eu)[0] == str(round(int(eu) / 0.15)), eu
    j.done()


def test_between_two_sizes_follows_the_half_size_rule():
    j = Journal("2026-11-27", page="sizes.html")
    boxes(j, 1, "18")                                   # kids: one size up
    assert "童鞋取大一码：18.5" in j.pg.text_content("#near"), j.pg.text_content("#near")
    j.done()


def test_every_chart_opens():
    j = Journal("2026-11-27", page="sizes.html")
    for i in range(j.js("CHARTS.length")):
        j.pg.select_option("#chart", str(i))
        assert boxes(j, 1, "40")[1] == "40"
    j.done()


def test_import_custom_xlsx_and_persist():
    # Made-up chart only (no real client data): verifies .xlsx import, #/mm cleanup,
    # custom 中底长 preservation + EU/0.15 fallback, category switches, reload & delete.
    with tempfile.TemporaryDirectory() as tmp:
        xlsx_path = Path(tmp) / "测试尺码表.xlsx"
        wb = Workbook()
        ws = wb.active
        ws.append(["类别", "AU", "EU", "中底长(mm)"])
        ws.append(["小童", 5, 24, ""])          # blank mm -> round(24 / 0.15) = 160
        ws.append(["女鞋", 7, 38, 250])         # custom mm preserved (vs round(38 / 0.15) = 253)
        ws.append(["男鞋", 9, "43#", "288mm"])  # strips # and mm suffix
        wb.save(xlsx_path)

        j = Journal("2026-12-14", page="sizes.html")
        # Type in the 4th box (US) of a 4-box chart first, then import a 3-box chart
        boxes(j, 3, "9")
        j.pg.set_input_files("#xlsxIn", str(xlsx_path))
        j.pg.wait_for_function("() => document.querySelector('#chart').selectedOptions[0].textContent === '★ 测试尺码表'")
        assert not j.pg.is_hidden("#delChart")
        assert not j.pg.is_hidden("#customTag")
        assert j.pg.locator("#chart optgroup[label='已导入（自定义）'] option").count() == 1

        # Switching back to 4-box chart and back to the 3-box custom chart with text in box 3 shouldn't crash
        j.pg.select_option("#chart", "1")
        assert j.pg.is_hidden("#customTag")
        boxes(j, 3, "9")
        j.pg.select_option("#chart", str(j.js("CHARTS.length - 1")))

        # Custom mm preserved + #/mm cleaned (defaults to 男鞋, the last category)
        assert boxes(j, 2, "9")[:3] == ("288", "43", "9")
        assert boxes(j, 1, "43")[:3] == ("288", "43", "9")
        assert boxes(j, 0, "288")[:3] == ("288", "43", "9")

        # Category switches: 女鞋 and 小童 (with blank mm -> EU / 0.15)
        j.pg.click("#s2 button:has-text('女鞋')")
        assert boxes(j, 2, "7")[:3] == ("250", "38", "7")
        j.pg.click("#s2 button:has-text('小童')")
        assert boxes(j, 2, "5")[:3] == ("160", "24", "5")

        # Reload keeps the custom chart in localStorage
        j.pg.reload()
        assert j.pg.eval_on_selector("#chart", "s => s.selectedOptions[0].textContent") == "★ 测试尺码表"
        assert not j.pg.is_hidden("#customTag")
        assert boxes(j, 1, "38")[:3] == ("250", "38", "7")

        # Delete removes the custom chart and returns to 自动
        j.pg.click("#delChart")
        assert j.pg.is_hidden("#delChart")
        assert j.pg.is_hidden("#customTag")
        assert "自动" in j.pg.eval_on_selector("#chart", "s => s.selectedOptions[0].textContent")
        j.done()


def test_import_multi_sheet_xlsx():
    # Made-up multi-sheet workbook: 2 valid chart sheets + 1 notes sheet that is skipped.
    with tempfile.TemporaryDirectory() as tmp:
        xlsx_path = Path(tmp) / "总表.xlsx"
        wb = Workbook()
        ws_a = wb.active
        ws_a.title = "客户A"
        ws_a.append(["AU", "EU", "中底长(mm)"])
        ws_a.append([6, 37, 240])
        ws_a.append([7, 38, 248])

        ws_note = wb.create_sheet("说明")
        ws_note.append(["这里只是备注，没有尺码"])

        ws_b = wb.create_sheet("客户B")
        ws_b.append(["类别", "UK", "EU", "中底长(mm)"])
        ws_b.append(["女鞋", 4, 37, 244])
        ws_b.append(["男鞋", 8, 42, 275])
        wb.save(xlsx_path)

        j = Journal("2026-12-14", page="sizes.html")
        j.pg.set_input_files("#xlsxIn", str(xlsx_path))
        j.pg.wait_for_function("() => document.querySelector('#chart').selectedOptions[0].textContent === '★ 客户A'")

        src = j.pg.text_content("#src")
        assert "已导入 2 张表：客户A、客户B（跳过：说明）" in src, src
        opts = j.pg.locator("#chart optgroup[label='已导入（自定义）'] option").all_text_contents()
        assert opts == ["★ 客户A", "★ 客户B"], opts

        assert boxes(j, 2, "6") == ("240", "37", "6")
        j.pg.select_option("#chart", str(j.js("CHARTS.length - 1")))
        assert j.pg.eval_on_selector("#chart", "s => s.selectedOptions[0].textContent") == "★ 客户B"
        assert boxes(j, 2, "8") == ("275", "42", "8")

        j.pg.reload()
        opts = j.pg.locator("#chart optgroup[label='已导入（自定义）'] option").all_text_contents()
        assert opts == ["★ 客户A", "★ 客户B"], opts

        # Deleting 客户B leaves 客户A intact
        j.pg.click("#delChart")
        opts = j.pg.locator("#chart optgroup[label='已导入（自定义）'] option").all_text_contents()
        assert opts == ["★ 客户A"], opts
        j.done()
