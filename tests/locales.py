"""Check localized HTML, navigation, interactions and layouts with Chromium."""
from pathlib import Path
import json,os,re,xml.etree.ElementTree as ET
from playwright.sync_api import sync_playwright, expect

base=os.getenv('YEPMIX_URL','http://127.0.0.1:4173').rstrip('/')
def check(page):
    urls=[e.text.removeprefix('https://yepmix.com') for e in ET.parse('dist/sitemap.xml').iterfind('.//{*}loc')]
    assert len(set(urls))==6*(7+len(json.loads(Path('src/locales/zh.json').read_text())['tools']))
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:120]) if m.type=='error' else None)
    page.set_default_timeout(10000)
    for lang in ['zh','ja','es','de','fr']:
        d=json.loads(Path('src/locales/'+lang+'.json').read_text())
        tr=d['messages']
        for path in (s for s in urls if s=='/'+lang or s.startswith('/'+lang+'/')):
            r=page.goto(base+path)
            page.locator('#root[data-ready]').wait_for()
            assert r.status==200 and 'no-transform' in r.headers['cache-control'],path
            assert page.locator('html').get_attribute('lang')==lang
            assert page.locator('link[rel=canonical]').get_attribute('href')=='https://yepmix.com'+path
            assert page.locator('link[hreflang]').count()==7
            assert page.locator('h1').count()==1
            slug=path.split('/')[-1]
            if slug in d['tools']:
                title=d['tools'][slug]['name']
                assert page.locator('h1').inner_text()==title and title in page.title(),path
                graph=json.loads(page.locator('script[type="application/ld+json"]').text_content())['@graph']
                assert any(g.get('name')==title and g.get('inLanguage')==lang for g in graph)
                assert page.locator('.faq summary').count()>=3
            bad=page.locator('a[href^="/"]').evaluate_all('(a,p)=>a.map(l=>l.pathname).filter(h=>h!==p&&!h.startsWith(p+"/"))','/'+lang)
            assert not bad,(path,bad)
            for width in (320,390,768,1024,1440):
                page.set_viewport_size({'width':width,'height':850})
                if not page.evaluate('document.documentElement.scrollWidth <= innerWidth'):
                    errors.append((path,width,page.evaluate('document.documentElement.scrollWidth')))
            if slug==lang:
                if os.getenv('YM_SHOTS'):page.screenshot(path='/tmp/ym-home-'+lang+'.png')
                page.get_by_label(tr['Search tools'],exact=True).fill(d['tools']['sku-generator']['name'])
                expect(page.locator('.card')).to_have_count(1)
            if slug in ['invoice-quote-generator','bulk-fill-pdf-forms','batch-pdf-redactor']:
                page.set_viewport_size({'width':320,'height':820})
                page.get_by_role('button',name=tr['Try a sample']).click()
                try:
                    page.locator('.areaCanvas img' if slug=='batch-pdf-redactor' else '.stampPaper img').wait_for()
                except Exception:
                    print(path, errors[:6], page.locator('main').inner_text()[:900])
                    raise
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),path
            if slug in ['invoice-to-excel','bank-statement-to-excel']:
                page.set_viewport_size({'width':320,'height':820})
                page.get_by_role('button',name=tr['Try a sample']).click()
                page.locator('.stampPaper img').wait_for()
                expect(page.locator('.financeFields input' if slug=='invoice-to-excel' else '.extractTable tr')).to_have_count(7 if slug=='invoice-to-excel' else 4)
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),path
            if slug=='pdf-to-excel':
                expect(page.locator('.exportMeter strong')).to_contain_text(' / 3')
                page.set_viewport_size({'width':320,'height':820})
                page.get_by_role('button',name=tr['Try a sample']).click()
                page.locator('.stampPaper img').wait_for()
                expect(page.locator('.extractTable tr')).to_have_count(5)
                page.get_by_role('button',name=tr['Next table']).click()
                expect(page.locator('.extractTable td input').nth(4)).to_have_value('00005')
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),path
            if slug=='split-rename-pdf':
                expect(page.locator('.exportMeter strong')).to_contain_text(' / 3')
                page.set_viewport_size({'width':320,'height':820})
                page.get_by_role('button',name=tr['Try a sample']).click()
                page.locator('.stampPaper img').wait_for()
                expect(page.locator('.cutList button')).to_have_count(3)
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),path
                page.get_by_role('combobox',name=tr['Split method']).click()
                page.get_by_role('option',name=tr['Rename only'],exact=True).click()
                expect(page.locator('.cutList button')).to_have_count(1)
            if slug=='batch-pdf-watermark':
                expect(page.locator('.exportMeter strong')).to_contain_text(' / 3')
                page.set_viewport_size({'width':320,'height':820})
                page.get_by_role('button',name=tr['Try a sample']).click()
                page.locator('.stampPaper img').wait_for()
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),path
                page.get_by_role('button',name=tr['Next page']).click()
                page.locator('.stampPaper img').wait_for()
            if slug=='packing-slip-generator':
                expect(page.locator('.exportMeter strong')).to_contain_text(' / 3')
                page.set_viewport_size({'width':320,'height':820})
                page.get_by_role('button',name=tr['Try a sample']).click()
                expect(page.locator('.mailPreview svg')).to_contain_text(tr['Pick list'])
                page.locator('.mailSettings summary').click()
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),path
                page.get_by_role('button',name=tr['Next page']).click()
                expect(page.locator('.mailPreview svg')).to_contain_text('04101')
            if slug=='address-label-maker':
                expect(page.locator('.exportMeter strong')).to_contain_text(' / 3')
                page.set_viewport_size({'width':320,'height':820})
                page.get_by_role('button',name=tr['Try a sample']).click()
                expect(page.locator('.mailZoom')).to_contain_text('04101')
                page.locator('.mailSettings summary').click()
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),path
            if slug=='bulk-product-photo-editor':
                expect(page.locator('.exportMeter strong')).to_contain_text(' / 3')
                page.set_viewport_size({'width':320,'height':820})
                page.get_by_role('button',name=tr['Try a sample']).click()
                page.locator('.photoStage img').wait_for()
                page.get_by_role('button',name=tr['Custom size'],exact=True).click()
                page.get_by_label(tr['Width (px)'],exact=True).fill('400')
                page.get_by_label(tr['Height (px)'],exact=True).fill('320')
                page.get_by_role('combobox',name=tr['Format']).click()
                page.get_by_role('option',name='PNG',exact=True).click()
                page.locator('.photoSettings summary').first.click()
                page.get_by_role('combobox',name=tr['Watermark type']).click()
                page.get_by_role('option',name=tr['Text'],exact=True).click()
                page.get_by_label(tr['Watermark text'],exact=True).fill('Studio')
                page.locator('.photoStage img').wait_for()
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),path
            if slug=='ebay-fee-calculator':
                page.set_viewport_size({'width':320,'height':820})
                page.get_by_label(tr['Basic or higher eBay Store']).check()
                category=page.get_by_role('combobox',name=tr['Listing category'])
                category.click()
                page.get_by_role('option',name=tr['Electronics'],exact=True).click()
                hint=page.locator('.categoryHint')
                expect(hint).to_contain_text(tr['Most categories'])
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),path
                category.click()
                page.get_by_role('option',name=tr['Tripods & supports'],exact=True).click()
                expect(hint).to_have_count(0)
            if slug=='discount-calculator':
                page.locator('.fields input').first.fill('9.99' if lang in ['ja','zh'] else '9,99')
                page.locator('.fields input').last.fill('50')
                expect(page.locator('.results strong').first).to_have_text('USD 5.00' if lang in ['ja','zh'] else 'USD 5,00')
            if slug=='split-csv-by-column':
                page.set_viewport_size({'width':375,'height':845})
                page.get_by_text(tr['Try a sample'],exact=True).click()
                page.get_by_role('combobox',name=tr['Split by column'],exact=True).click()
                page.get_by_role('option',name='Store',exact=True).click()
                page.get_by_text(tr['Prepare ZIP'],exact=True).click()
                expect(page.get_by_role('button',name=tr['Download ZIP'],exact=True)).to_be_visible()
                if os.getenv('YM_SHOTS'): page.screenshot(path='/tmp/ym-split-'+lang+'.png',full_page=True)
                page.locator('input[type=file]').set_input_files({'name':'bad.csv','mimeType':'text/csv','buffer':b'x,x\n1,1\n'})
                expect(page.get_by_role('alert')).to_have_text(tr['Give each column a unique, non-empty header.'])
            if slug=='compare-excel-files':
                page.get_by_text(tr['Try a sample'],exact=True).click()
                page.locator('.key .dropdown').click()
                page.get_by_role('option',name='SKU',exact=True).click()
                expect(page.locator('.diffTable tbody td').first).to_have_text(tr['Changed'])
        print(lang,'checked',errors[:6])
    page.goto(base+'/de/merge-csv-files')
    page.locator('.dropdown.language').click()
    page.get_by_role('option',name='日本語',exact=True).click()
    page.wait_for_url(base+'/ja/merge-csv-files')
    assert not errors, errors[:20]
    print('PASS localized pages, hreflang, links, layouts, search, CSV, Excel and decimal inputs')

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("CHROME","/usr/bin/chromium"))
    check(browser.new_page())
    browser.close()
