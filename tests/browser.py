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


def choose(page, label, option):
    page.get_by_role("combobox", name=label, exact=True).click()
    page.get_by_role("option", name=option, exact=True).click()


def workbook(folder, name, rows):
    path = folder / name
    book = Workbook()
    for row in rows:
        book.active.append(row)
    book.save(path)
    return path


def download(page):
    with page.expect_download() as pending:
        page.locator(".export button.btn.primary").click()
    text = pending.value.path().read_bytes().decode("utf-8-sig")
    return list(csv.reader(io.StringIO(text)))


def test_site(page, folder):
    errors, sent = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    def audit(r):
        if r.method == "GET":
            return
        if r.url == base + "/api/payments/pro" and r.method == "POST" and r.post_data_json == {"action":"status"}:
            return
        if r.url == base + "/api/payments/access" and r.method == "POST" and set(r.post_data_json)=={"batch","plan","tool"}:
            return
        sent.append((r.method,r.url))
    page.on("request", audit)
    page.set_default_timeout(8000)
    page.goto(base + "/")
    cases=json.loads(Path('tests/jobCases.json').read_text())
    expect(page.locator(".card")).to_have_count(49+len(cases))
    page.get_by_label("Search tools").fill("merge csv files")
    expect(page.locator(".card")).to_have_count(1)
    page.locator(".star").click()
    page.locator('aside a[href="#favorites"]').click()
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
    page.locator(".key .dropdown, .alert").first.wait_for()
    assert not page.locator(".alert").count(), page.locator(".alert").all_inner_texts()
    choose(page, "Match rows by", "SKU")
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

    page.goto(base + "/")
    page.get_by_label("List view").click()
    page.reload()
    expect(page.get_by_label("List view")).to_have_attribute("aria-pressed","true")
    page.keyboard.press("/")
    expect(page.get_by_label("Search tools")).to_be_focused()
    page.get_by_label("Search tools").fill("split orders by store")
    expect(page.locator(".card a")).to_have_attribute("href", "/split-csv-by-column")
    page.keyboard.press("Enter")
    page.wait_for_url(base + "/split-csv-by-column")
    page.set_viewport_size({"width":375,"height":820})
    page.goto(base + "/")
    page.get_by_label("Open tools menu").click()
    expect(page.get_by_label("Close sidebar")).to_be_focused()
    page.keyboard.press("Escape")
    expect(page.get_by_label("Open tools menu")).to_be_focused()
    for category in ["finance", "commerce", "pricing", "data", "images", "pdf"]:
        page.locator(f'.quickNav a[href="#{category}"]').click()
        count={"finance":7,"data":12,"pdf":14,"commerce":11,"images":2}.get(category,3) + sum(c["category"]==category for c in cases.values())
        expect(page.locator(".card")).to_have_count(count)
        expect(page.locator(".card."+category)).to_have_count(count)
    page.goto(base + "/compare-excel-files")
    page.get_by_text("Try a sample").click()
    choose(page, "Match rows by", "SKU")
    row = page.locator(".diffTable tbody tr").first
    expect(row.locator('td').nth(3)).to_have_text("12")
    expect(row.locator('td').nth(4)).to_have_text("15")
    for cell in row.locator("td").all():
        box = cell.bounding_box()
        assert box and box["x"] >= 0 and box["x"]+box["width"] <= 375
    print("PASS view preference, search by task, keyboard, mobile nav and Excel before/after")

    page.goto(base + "/sku-generator")
    choose(page, "Separator", "Underscore (_)")
    with page.expect_download() as pending:
        page.get_by_role("button", name="Download CSV").click()
    rows = list(csv.reader(io.StringIO(pending.value.path().read_bytes().decode("utf-8-sig"))))
    assert len(rows)==7 and rows[1]==["TEE_NAVY_S","TEE","NAVY","S"] and rows[-1][0]=="TEE_SAGE_L"
    page.get_by_label("Colors").fill("blue, Blue")
    expect(page.get_by_role("alert")).to_be_visible()
    expect(page.get_by_role("button", name="Download CSV")).to_have_count(0)
    page.get_by_text("Reset example").click()
    expect(page.locator(".skuList tbody tr")).to_have_count(6)
    print("PASS SKU download, duplicate detection and reset")

    result = page.locator(".results strong").first
    for slug, value, expected in [("marketplace-fee","100","USD 64.70"),("roas","250","0.50×"),
                                   ("break-even","150","10")]:
        page.goto(base + "/" + slug + "-calculator")
        page.locator(".fields input").first.fill(value)
        expect(result).to_have_text(expected)
        choose(page, "Currency", "GBP")
        page.get_by_text("Reset example").click()
        expect(page.get_by_role("combobox", name="Currency", exact=True)).to_have_text("USD")
    page.goto(base + "/unit-price-calculator")
    page.get_by_label("Include shipping").check()
    page.get_by_label("Shipping B").fill("6")
    expect(result).to_have_text("Pack A")
    page.goto(base + "/sales-tax-calculator")
    page.get_by_label("Tax included").check()
    page.get_by_label("Total with tax").fill("108.25")
    expect(result).to_have_text("USD 100.00")
    page.goto(base + "/currency-converter")
    expect(result).to_have_text("GBP 79.20")
    choose(page, "To currency", "EUR")
    rate = page.get_by_label("EUR per 1 USD")
    expect(rate).to_have_value("")
    rate.fill("0.92")
    expect(result).to_have_text("EUR 91.08")
    print("PASS fees, ROAS, break-even, shipping, reverse tax and manual FX")


    info = ["/", "/help", "/privacy", "/terms", "/pricing", "/refunds", "/contact"]
    paths = info + [ "/split-csv-by-column", "/compare-excel-files",
             "/merge-csv-files", "/split-excel-by-column", "/remove-duplicates-csv", "/excel-lookup-merge", "/bulk-barcode-generator", "/margin-calculator", "/unit-price-calculator", "/discount-calculator",
             "/sku-generator", "/marketplace-fee-calculator", "/roas-calculator",
             "/accounts-receivable-aging", "/bank-transaction-categorizer", "/duplicate-payment-finder", "/merge-organize-pdf", "/compress-scanned-pdf", "/images-to-pdf", "/pdf-to-images", "/compare-pdf-files", "/pdf-to-text-ocr", "/invoice-reconciliation", "/currency-converter", "/sales-tax-calculator", "/break-even-calculator","/image-redactor", "/csv-editor", "/csv-diff", "/json-to-csv", "/csv-to-sqlite", "/company-name-cleaner", "/phone-number-extractor", "/face-redactor", "/etsy-fee-calculator", "/ebay-fee-calculator", "/bulk-product-photo-editor", "/address-label-maker", "/packing-slip-generator", "/batch-pdf-watermark", "/split-rename-pdf", "/pdf-to-excel","/invoice-to-excel","/bank-statement-to-excel","/batch-pdf-redactor","/bulk-fill-pdf-forms","/invoice-quote-generator"]
    paths += ['/inventory-reorder-calculator','/abc-inventory-analysis'] + ['/'+s for s in cases]
    with page.context.browser.new_context(java_script_enabled=False) as ctx:
        raw = ctx.new_page()
        for path in paths:
            response = raw.goto(base + path)
            assert response.status == 200
            assert "no-transform" in response.headers.get("cache-control", ""), path
            assert raw.locator("script[src^='https://']").count() == 0, path
            assert raw.locator("h1").count() == 1
            assert raw.locator('link[rel="canonical"]').get_attribute("href") == "https://yepmix.com"+path
            data = json.loads(raw.locator('script[type="application/ld+json"]').text_content())
            if path not in info:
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
    print(f"PASS {len(paths)} pages at 5 widths, no browser exceptions or unexpected requests")


if __name__=="__main__":
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/chromium"))
        test_site(browser.new_page(), Path(temp))
        browser.close()
