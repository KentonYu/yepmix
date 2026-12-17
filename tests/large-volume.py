"""Opt-in end-to-end ZIP64 test. Requires about 9 GB of free local disk."""
import os
import tempfile
import time
import zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright

HEADER = b'ID,Note\r\n'
TOTAL = 10_241_000
FIRST = 10_240_000
SIZE = 420
BASE = os.getenv('YEPMIX_URL', 'http://127.0.0.1:4173').rstrip('/')


def make_file(path):
    with path.open('wb') as f:
        f.write(HEADER)
        for i in range(TOTAL // 1000):
            row = f'{i:05},'.encode() + b'a' * 412 + b'\r\n'
            f.write(row * 1000)


def verify(source, archive):
    with zipfile.ZipFile(archive) as z, source.open('rb') as original:
        assert z.namelist() == ['001.csv', '002.csv']
        assert z.infolist()[0].file_size > 2**32
        assert z.infolist()[1].header_offset > 2**32
        assert original.readline() == HEADER
        for info, rows in zip(z.infolist(), [FIRST, TOTAL - FIRST]):
            assert info.file_size == rows * SIZE + len(HEADER)
            with z.open(info) as part:
                assert part.readline() == HEADER
                # Reading to EOF also checks each entry's CRC.
                while data := part.read(4 * 1024**2):
                    assert data == original.read(len(data))
        assert not original.read(1)


def run(page, source):
    errors, sent = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: sent.append(r.url) if r.method != 'GET' and r.url != BASE + '/api/payments/access' else None)
    page.set_default_timeout(300_000)
    page.goto(BASE + '/split-csv-by-column')
    page.locator('input[type=file]').set_input_files(source)
    page.get_by_label('Rows per file', exact=True).fill(str(FIRST))
    page.get_by_role('button', name='Prepare ZIP', exact=True).click()
    start = time.monotonic()
    ready = page.get_by_role('button', name='Download ZIP', exact=True)
    while not ready.is_visible():
        if errors or page.locator('.stError').count() or time.monotonic() - start > 300:
            raise AssertionError((errors, page.locator('.largeCSV').inner_text()[:500]))
        print('Processing', page.locator('.largeCSV progress').evaluate_all('(els)=>els[0]?.value'), flush=True)
        page.wait_for_timeout(3000)
    print('Prepared', page.locator('.stFiles').inner_text(), flush=True)
    assert '10,241,000' in page.locator('.largeCSV h2').last.inner_text()
    with page.expect_download() as saved:
        ready.click()
    assert not saved.value.failure()
    verify(source, saved.value.path())
    assert not errors and not sent, (errors, sent)
    print('PASS ZIP64, 10,241,000 rows, 4,301,220,009 bytes, both CRCs and source bytes')


with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
    if os.getenv("YM_LARGE_FIXTURE"):
        source = Path(os.environ["YM_LARGE_FIXTURE"]).resolve()
    else:
        source = Path(temp) / "large.csv"
        make_file(source)
    assert source.stat().st_size == TOTAL * SIZE + len(HEADER)
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium'))
    try:
        run(browser.new_page(), source)
    finally:
        browser.close()
