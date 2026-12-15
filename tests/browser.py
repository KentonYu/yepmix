"""Smoke-test a running static build using Playwright, Chromium and openpyxl."""
import csv
import io
import os
import json
import tempfile
from pathlib import Path

from openpyxl import Workbook
from playwright.sync_api import sync_playwright, expect

base = os.environ.get("YEPMIX_URL", "http://127.0.0.1:4173").rstrip("/")


def workbook(folder, name, rows):
    path = folder / name
    book = Workbook()
    for row in rows:
        book.active.append(row)
    book.save(path)
    return path


def download(page):
    with page.expect_download() as pending:
        page.locator("a[download]").click()
    text = pending.value.path().read_bytes().decode("utf-8-sig")
    return list(csv.reader(io.StringIO(text)))


def test_site(page, folder):
    errors, sent = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: sent.append(r.method) if r.method != "GET" else None)
    page.set_default_timeout(8000)
    page.goto(base + "/")
    expect(page.locator(".card")).to_have_count(6)
    page.get_by_label("Search tools").fill("merge")
    expect(page.locator(".card")).to_have_count(1)
    page.locator(".star").click()
    page.get_by_text("Favorites", exact=True).click()
    expect(page.locator(".card")).to_have_count(1)
    page.locator(".card a").click()
    page.locator("input[type=file]").set_input_files([
        {"name": "one.csv", "mimeType": "text/csv", "buffer": b"id,city\r\n001,London\r\n"},
        {"name": "two.csv", "mimeType": "text/csv", "buffer": b"city;id\nBoston;002\n"}
    ])
    assert download(page) == [["id", "city"], ["001", "London"], ["002", "Boston"]]
    page.get_by_label("Move file 2 up").click()
    expect(page.locator("th").first).to_have_text("city")
    assert download(page)[1] == ["Boston", "002"]
    print("PASS directory, favorites, search, CSV order and download")

    page.goto(base + "/compare-excel-files")
    a = workbook(folder, "original.xlsx", [["SKU","Stock"],["001",30],["002",40],["003",50]])
    b = workbook(folder, "updated.xlsx", [["Stock","SKU"],[40,"002"],[31,"001"],[100,"004"]])
    page.locator("input[type=file]").set_input_files([a,b])
    page.locator(".key select, .alert").first.wait_for()
    assert not page.locator(".alert").count(), page.locator(".alert").all_inner_texts()
    page.get_by_label("Match rows by").select_option("SKU")
    assert download(page)[1:] == [
        ["Changed","001","Stock","30","31"],
        ["Removed","003","","",""],
        ["Added","004","","",""]
    ]
    print("PASS XLSX matching, reordered columns and report download")

    for slug, value, result in [("margin", "50", "50.00%"), ("discount","100","USD 75.00"), ("unit-price","1","Pack A")]:
        page.goto(base + "/" + slug + "-calculator")
        page.locator(".fields input").first.fill(value)
        expect(page.locator(".results strong").first).to_have_text(result)
        page.locator(".fields input").first.fill("-1")
        expect(page.get_by_role("alert")).to_be_visible()
        page.get_by_text("Reset example").click()
        expect(page.get_by_role("alert")).to_have_count(0)
    print("PASS calculators, validation and resets")
    page.goto(base + "/#recent")
    expect(page.locator(".cards article")).to_have_count(5)

    paths = ["/", "/help", "/privacy", "/split-csv-by-column", "/compare-excel-files",
             "/merge-csv-files", "/margin-calculator", "/unit-price-calculator", "/discount-calculator"]
    with page.context.browser.new_context(java_script_enabled=False) as ctx:
        raw = ctx.new_page()
        for path in paths:
            assert raw.goto(base + path).status == 200
            assert raw.locator("h1").count() == 1
            assert raw.locator('link[rel="canonical"]').get_attribute("href") == "https://yepmix.com"+path
            data = json.loads(raw.locator('script[type="application/ld+json"]').text_content())
            if path in paths[3:]:
                assert any(g["@type"]=="WebApplication" for g in data["@graph"])
                assert raw.locator(".faq summary").count() >= 3
        assert raw.goto(base + "/no-such-tool").status == 404
    print("PASS HTML without JS, canonical URLs, structured data and 404")
    for path in paths:
        page.goto(base+path)
        for width in (320, 390, 768, 1024, 1440):
            page.set_viewport_size({"width":width, "height":870})
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),(path,width)
    assert not errors and not sent, (errors,sent)
    print("PASS 9 pages at 5 widths, no browser exceptions or non-GET requests")


if __name__=="__main__":
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/chromium"))
        test_site(browser.new_page(), Path(temp))
        browser.close()
