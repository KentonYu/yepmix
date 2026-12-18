# YepMix

A static multilingual directory of browser tools for spreadsheets, purchasing, e-commerce, finance, image privacy and PDF documents. Node 24 and npm are used to build the site.

See the [Chinese directory of all 100 tools](docs/100-tools.md) for links, use cases, file requirements and product references.

## Workbook reports

Each operation in `src/jobs` is loaded on demand. Register a new tool in the catalog, icon map, billing keys and five translation dictionaries. Supply an independently calculated example in `tests/jobCases.json`. Use `npm test` for calculation, invalid-input and mapping checks. The browser suites below expect a local production build with a local Worker configured for allowance checks. They use synthetic data and a fresh browser context per tool. Set `YEPMIX_URL` to change the default origin at `http://127.0.0.1:4173`.

```sh
node tests/batch-browser.mjs
node tests/workbook-files-browser.mjs
node tests/workbook-limits-browser.mjs
```

Append a space-separated list of tool slugs to either of the first two commands to run a subset. The first suite checks six locales, file exports, request privacy and free batches. The second downloads each Chinese CSV template, imports a two-sheet Excel workbook with reversed columns and numeric date cells, then checks every exported sheet and cell. The third checks full-size orders and unpivot exports and verifies that over-limit inputs and outputs are rejected.

## Development

```sh
npm ci
npm run dev
npm test
npm run build
node tests/seo.mjs
npm run preview
```

`src/catalog.ts` defines the tool names, URLs, categories, page copy and FAQs. Update the catalog, page dispatch and icons together when adding a tool. The build renders the catalog, tool pages, help, pricing, policy and support pages plus a 404 page into `dist/`. It generates canonical tags, JSON-LD, Open Graph tags and a sitemap. The production build also generates `llms.txt` from the catalog and current prices. The client hydrates that HTML with the same initial view selected by `src/workspace.tsx`. Keep each entry path in sync with its dynamic import so the renderer can preload the correct module from the Vite manifest. The dev server uses client rendering only. Use the built site to test indexing and server behavior.

Run `node tests/seo.mjs` after building to check static metadata, language links, pricing, FAQ content and the initial JavaScript budget. Use `BUILD_DIR=dist node tests/site-speed.mjs` to measure cold loads in Chromium with a mobile viewport, 4× CPU slowdown, 80 ms latency and 4 Mbps downloads. To check a deployed site instead, set `YEPMIX_URL=https://yepmix.com` and omit `BUILD_DIR`. The script prints three samples and their median per route. Set `CHROME` to your Chromium path if needed. These lab measurements do not represent real-user Web Vitals.

### New tool release checklist

- Register the slug in the catalog, workspace, icons and billing map. Use the shared download handler. Check a sample, a real export, a repeat and the exhausted allowance with simulated payment responses.
- For SEO and generative search (GEO), provide a distinct title, a self-contained summary, instructions, limitations and visible FAQs in each supported language. Link related tools. Verify that the static HTML, JSON-LD, sitemap and `llms.txt` agree with the product and pricing.
- Load only the current workspace. Keep parsers and export libraries off the initial load. Run `npm run build && node tests/seo.mjs` to check the directory and per-route size budgets, then compare cold loads for both the home page and the new tool with `BUILD_DIR=dist ROUTES='/ /invoice-reconciliation' node tests/site-speed.mjs`, substituting the new route.
- Test a narrow screen, keyboard input, error handling, actual downloaded contents and request privacy. Run `npm test`, `python3 tests/browser.py`, `python3 tests/locales.py` and the relevant browser suites before deployment.

See [local finance reports and PDF tools](docs/local-reports.md) for the nine workflows, file limits and browser acceptance tests.

### Invoice and payment reconciliation

Open `/invoice-reconciliation` with two CSV or XLSX files. Use a unique invoice number per currency, a positive invoice total and one signed value per payment. Add invoice references to bank exports before importing them. Allocate a transfer covering several invoices into separate rows with distinct allocation IDs. Use the optional payment ID mapping to reject duplicate records. Excel uses displayed values. Enter plain amounts up to 99,999,999.99 in magnitude without currency symbols or grouping separators. The report includes balances, exceptions and individual payments. Filtering changes only the preview. Run `node tests/reconcile-browser.mjs` against the local production build to verify this workflow.

### Processing and downloads

Spreadsheet input and downloads stay in the browser. The directory saves the preferred view and lists of favorite and recent tool IDs in local storage. All tools share three free full results per browser each calendar month. Successful processing unlocks the result automatically. Repeats within 24 hours, including downloads in other formats, are included. Samples, templates and single calculations stay free. After the allowance is exhausted the user can choose to unlock the result. Run `node tests/result-access-browser.mjs` against a local production build to verify gating and migration. Only order and entitlement data goes to the payment service. See [anonymous usage statistics and private reporting](docs/analytics.md). Quick Excel comparison reads the first worksheet and matches unique IDs. Quick CSV merge requires matching headers. Advanced mode supports sheet selection and highlighted difference reports for Excel, or a union of headers and optional deduplication for CSV.

The browser imports spreadsheet files in a worker. Excel splitting accepts a grouping field or row count and outputs a ZIP or one workbook with multiple tabs. Excel lookup supports different key names and a separate unmatched file. Advanced exports use displayed text without copying formulas, formatting or charts. Save formulas as values first. CSV duplicate removal supports multiple keys and a decision report. CSV formula protection defaults to enabled. The barcode generator accepts Code 128, EAN-13 and UPC-A and exports PDF or SVG. Print a sample and test scanning before a large batch.

The eight calculators also accept CSVs based on a downloadable template. Their batch outputs use the same decimal calculation functions and settings as the individual tools. Pricing calculations use decimal arithmetic. The currency converter uses a manually entered quote and clears it when either currency changes. Other currency selectors set the display unit. The marketplace fee calculator uses one percentage plus a fixed charge. SKU generation supports up to 1,000 variants and exports CSV.

## Table editor and advanced splitting

See [the feature comparison](docs/data-tools.md) for limits and coverage. The six new table tools share a local worker and the two existing splitters expose the same editor under Advanced. Use Save steps to download a JSON recipe for tables with matching headers. Recipes can contain literals such as search terms and replacement values. Direct cell edits, selected row deletions and edits to specific row numbers cannot be saved as reusable steps. A search or view filter narrows the displayed rows and sets the default scope for Bulk edit, Convert values and Find and replace. Other table actions still process the full table. Use Filter → Apply to restrict the input for those actions.

In the editor, choose Split into columns to apply several separators at once. For example, with comma and space selected, enable Merge consecutive separators and set Column count to 2. The value `Boston, MA USA` becomes `Boston` and `MA USA`. Uncheck part 1 to keep just the second new column alongside the source. Extract text supports `LEFT(value, 3)`, `RIGHT(value, 3)` and `MID(value, 2, 3)`. The latter starts at the second Unicode code point and takes up to three.

### Edit, merge and paste records

Open **New record** or the icon beside any row number. This form includes hidden columns. Enter saves single-line fields, while Escape lets you cancel. Click a grid cell and press Escape to focus it. Use arrow keys to move, Space to open its record, and Ctrl/Cmd+A to select all matches across pages. See **Keyboard shortcuts** below the table.

Check two or more records and choose **Merge selected**. Confirm the primary row and inspect each conflicting value. The default removes the other checked rows. Clear **Delete secondary rows** to keep them. **Export selected** downloads just the checked rows in CSV or Excel. **Copy visible cells** copies tab-separated values without headers.

Use **Paste rows** for spreadsheet data. Toggle **First row contains headers** to match by name or position. Choose **Map columns**, review the sample and map each incoming field before appending. A single value pasted directly onto a focused table cell replaces that cell. Record forms, manual merges and clipboard imports support Undo and Redo but cannot be saved as reusable steps.

### Manage columns

Open **Manage columns** in the editor. Choose a column to rename it, add a note, set a type or require unique values. Type suggestions use the first 100 rows. Keep SKUs and postal codes as Text. Enable **Enforce data type** for ongoing validation. Click **Check all rows** to review conflicts and download any issues. Resolve conflicts before saving. **Save steps** includes names, descriptions and rules for reuse on matching tables.

Drag the grip to reorder columns or use the arrow buttons. Drag a header border to resize it. The eye hides a column without deleting its values. Hidden columns are included in downloads by default. Enable **Export visible columns only** to omit them from the main download and filtered CSV. Check diagnostic files separately before sharing.

### Update a table from a second file

In `/csv-editor`, choose both files together and select **Update from file**. Choose the base file, then match one or more ID columns. Review the destination of each incoming column. **Fill empty fields** keeps existing values. To refresh prices, for example, use **Replace with non-empty values**. Enable **Add unmatched rows** only if you want new IDs added. **Preview changes** shows samples and offers a complete change log. Resolve any duplicate or missing IDs before applying.

Use **Save steps** to repeat the mapping later. Import the two new files in the same order with the same headers. Choose **Update from file**, select the same base position, then **Open base without updates → Load steps**.

### Convert column values

Choose **Convert values**, a source column and the desired output. Check a known amount or date in **Preview changes** before applying. For example, `02/05/2023` with `dd/MM/yyyy` is 2 May. For checkboxes enter checked values and optionally explicit unchecked values. **Download unmatched values** lists inputs that failed conversion. Results go to a new column by default. For conversions across the whole table you can also write to an existing column. JSON and Excel use the converted types when values can be represented safely.

### Filter, sort and edit matching rows

In `/csv-editor`, choose **Filter**, select a column and comparison, then use **Add condition** or **Add group**. Each group can match all or any conditions. Set how groups combine. For example, match Country in France or Germany and Role in Founder or CEO. **Show matches** leaves the table intact. Click the arrows on a column heading to sort the view ascending, descending or in original order. **Export matches** downloads the displayed subset as CSV, including matches on other pages. The main download defaults to the whole table in view order. In **Export**, choose matching or selected rows and turn off **Keep current sort order** to restore source order. **Apply** keeps just the matching rows, and Undo restores the previous table.

Open **Saved filters** to name, update, rename, download, reload or delete conditions. Named filters live in the current editor session. Download the JSON to keep them after closing the tab. The file includes column names and filter values. Review it before sharing.

**Bulk edit** and **Find and replace** target checked rows first, then the current view, then all rows. Shift-click a checkbox to extend a selection across pages. Search or filter changes clear the selection. Click **Preview changes** to inspect affected counts and examples before applying. A new preview is required if any option changes. Set value supports templates such as `Hello {{Name}}`. Regular expressions support numbered and named captures. The expression runs in an isolated local worker with an eight-second time limit.

### Inspect and merge duplicate rows

In `/csv-editor` or either Advanced splitter, choose **Duplicates → Review and merge**. Check the columns that identify a record. Exact matching is the default. For approximate matches, choose Levenshtein or Jaro-Winkler and set a candidate threshold and a higher automatic threshold. Select **Find duplicates** to see a read-only preview. Expand **Why matched** for the selected keys and connecting scores.

For mixed data, set **Matching → Per column**. For example, choose Email for a contact column and URL for the website. Enable Multiple values for semicolon-separated addresses. Ignore subdomains, paths or query strings only when those differences are unimportant. These rules affect matching and leave source values intact. Matching every key is the default. Use a combined score to permit partial matches. Double Metaphone suggests similarly pronounced Latin names. Check the spelling and any conflicting information before applying a merge.

Merge records fills missing fields from complementary rows. Conflicting values stay pending until you choose a field rule for all groups or click a source cell for just this group. Click a row number to choose the destination. The × button excludes the row from matching while retaining it in the table. Remove duplicates keeps the destination as it is, discarding other matched rows in ready groups. Use Skip group for records that must stay separate.

Download groups exports the entire match set before processing. Apply ready groups affects all ready groups, including groups hidden by search and filters. Review and skipped groups remain intact. Download changes exports the last batch with original and destination values. Use Undo and Redo to revisit changes. Saved steps can reuse field rules. Per-row choices, skips, match confirmations and exclusions bind the operation to the current table and disable Save steps. Review reports before sharing them.

### Match records across files

In `/csv-editor`, choose two or more files at once and select **Match across files**. Pick one sheet per workbook. Select the key columns in the first file and check the proposed mappings for each other file. For example, map Work Email to Email Address, choose the Email method, then select **Find overlaps**. Groups must include rows from at least two files.

View **Why matched**, skip a group, exclude a row, or confirm a possible match. Use **Merge here** to keep one row, choose a destination column and click a value in any member or type a replacement. Save the merge before downloading. The Result files section describes the original matches. Choose a source file for matches, records needing review, unmatched rows or a crosswalk with a row for each pair. Detailed groups includes all files.

**Clean copies** defaults to manual merges only. You can also remove matches from one file or keep matches only in the selected file. Both automatic modes leave groups that lack that file untouched. Review the affected counts and choose **Prepare copies** to download CSVs and change logs. No workbook or input file is overwritten. Changes, exclusions and mapping choices last only for this comparison. Changing sheets or switching back to stacking resets the comparison. See [limits and examples](docs/data-tools.md#cross-file-verification).

### Check a column and export errors

In `/csv-editor` or the Advanced CSV and Excel splitters, select **Data validation** from **Action**. Select a column, choose a type, and set a condition. For example, to check quantities, choose Whole number, At least, and enter 1. Select Preview changes to count affected rows and review up to five original values. The rule checks the full table, including rows hidden by search. Use Filter first to restrict the input.

Report only is the default. To clear a value, replace it, or remove a row, first preview the current rule and then select Apply. Changing the rule or column invalidates the preview. Undo removes the last rule and its report. Download report saves all validation failures, or use the download inside a rule for just that rule. A report contains original cell values, so review it before sharing. Saved steps include allowed lists and replacement literals. They can be replayed against matching headers, including steps that change or remove rows. Step files are limited to 1 MiB.

## Large CSV

Use Large CSV on `/split-csv-by-column` for a single UTF-8 CSV, TSV or delimited text file. Files over 10 MiB selected in Quick mode open here automatically. Choose records, physical lines, bytes, file count or a column. Enter the number of records to skip and the number of headers to repeat. Headerless files use a 1-based column number. A record stays intact even if it spans several lines. The ZIP stores the original record bytes without compression, including potential spreadsheet formulas. Review warnings and group names before sharing or opening files. Keep the source unchanged until the download finishes.

The input and total output data limits are each 16 GiB. Column mode supports 25,000 groups, other modes support 10,000 files. Device capacity can limit practical size. See [large CSV verification](docs/data-tools.md#large-csv-verification) for memory, storage and test requirements. Up to three files are free. A local digest of block hashes and settings identifies a paid batch in this browser. Only the random batch ID, tool and plan go to the payment status endpoint. File contents, filenames, hashes and grouping values stay local. Repeating the same split with a different filename prefix retains its batch ID.

## Product photos

The [product photo editor](docs/product-photos.md) combines resizing, conversion, compression, watermarking and renaming in one local export. Run the browser acceptance test with the built Worker.

## Seller tools

See [inventory reports](docs/inventory.md) for SKU replenishment, supplier budgets and ABC classification.

See [marketplace estimates](docs/seller-pricing.md) for Etsy and US eBay fee assumptions. SKU lists, barcodes, order worksheets and privacy tools use the shared [full result allowance](docs/pricing-proposal.md).

## Image Redactor

The `/image-redactor` works entirely in the browser. Use a rectangle or brush to cover content with an opaque black fill, stripes or a random tile pattern independent of source pixels. Review each image. Download a flattened PNG or a ZIP of PNGs with generic names. Only IHDR, IDAT and IEND PNG chunks are retained. Transparent areas flatten to white and animated inputs yield a single frame. Limits are 10 images, 12 MiB and 16 megapixels each, 8192 pixels per side and 24 megapixels per batch.

The optional OCR scan reads the currently rendered pixels. It suggests full lines with email addresses, phone numbers, IP addresses, payment numbers, credentials or long IDs, or all detected text. It may miss text. Cover extra space and check visible context. No recognizer can certify anonymity. Tesseract.js, its WebAssembly core and the six compact language models are copied from locked npm packages by `scripts/ocr.mjs` during dev and build. The OCR worker has its own same-origin CSP. No images, names or OCR results are sent to a server.

The optional face scan in `/face-redactor` loads a local WebAssembly worker and [YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) on demand. The March 2023 model SHA-256 is `8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4`. Model and runtime notices are in public/yunet-license.txt, public/onnx-license.txt and public/onnx-notices.txt. The [example photograph](https://github.com/scikit-image/scikit-image/blob/v0.24.0/skimage/data/astronaut.png) of Eileen Collins is public domain, courtesy of NASA. Detections can miss faces and do not identify people. Review every image and use opaque masks for sensitive areas. Soft blur is a visual effect and may leave identifiable features.

## Languages

English keeps its original URLs. German, French, Spanish, Japanese and Simplified Chinese use /de, /fr, /es, /ja and /zh with the same tool slugs. A language switch opens a new page, which clears any unsaved inputs. The browser loads the dictionary for the selected locale only. Keep file contents, output headers, sample column names and IDs stable across languages.

The Simplified Chinese pages use the same USD plans and allowance as the other languages. The PDF text extractor tries Chinese OCR at 144 DPI first, then retries low-confidence pages at 200 DPI. Text, numbers and reading order still need review. Run `node tests/chinese-browser.mjs` with Chromium and a Simplified Chinese font (such as Noto Sans CJK SC) for the synthetic scan test. No real payment is made.

The build renders each language from the same HTML template. It generates canonical pages for every route in all six languages with reciprocal hreflang links, structured data and a shared sitemap. Update src/locales, src/i18n.ts, scripts/render.mjs, public/_headers, payments/worker.ts, wrangler.jsonc and tests/locales.py when adding a language. Review translations in context on a narrow screen.

See [splitting and renaming PDFs](docs/pdf-split.md) for document boundaries, text matching and archive output. The [PDF stamping guide](docs/pdf-stamps.md) covers local rendering, numbering and export limits. See [PDF tables to Excel](docs/pdf-tables.md) for column spacing, optional local OCR and workbook settings. See [batch documents](docs/batch-documents.md) for redaction, form filling, invoices and quotes. Install Poppler's `pdftotext` and `pdftoppm` to run the PDF regression tests.

## Validation

Unpack the provided YepMix-Kit.zip outside this repository. With Python 3.9+ and a trusted copy of the kit, use the included Python oracle for the 18 additional split cases.

```sh
YEPMIX_ACCEPTANCE=/path/to/acceptance npm test
```

To exercise production-style routing and security headers, run Wrangler 4.173.1 locally after building. The browser smoke tests require Python Playwright, openpyxl and Chromium. Set CHROME to override /usr/bin/chromium.

```sh
wrangler d1 migrations apply yepmix-checkout-prod --local
wrangler dev --local --port 4173 --var CREEM_API_KEY:creem_local_fixture --var CREEM_WEBHOOK_SECRET:local-hook --var SESSION_SECRET:local-session
# In a second terminal
python3 tests/browser.py
python3 tests/locales.py
node tests/chinese-browser.mjs
node tests/local-tools-browser.mjs
node tests/home-browser.mjs
node tests/inventory-browser.mjs
node tests/p0-browser.js
node tests/dropdowns.mjs
node tests/site-pages.mjs
node tests/pricing-browser.mjs
node tests/allowance-browser.mjs
node tests/studio-browser.mjs
node tests/edit-browser.mjs
node tests/update-browser.mjs
node tests/columns-browser.mjs
node tests/rows-browser.mjs
node tests/validation-browser.mjs
node tests/duplicates-browser.mjs
node tests/cross-browser.mjs
node tests/large-csv-browser.mjs
node tests/redactor-browser.mjs
node tests/face-browser.mjs
node tests/seller-browser.mjs
node tests/photos-browser.mjs
node tests/labels-browser.mjs
node tests/packing-browser.mjs
node tests/stamp-browser.mjs
node tests/pdf-split-browser.mjs
node tests/pdf-tables-browser.mjs
node tests/pdf-finance-browser.mjs
node tests/batch-docs-browser.mjs
```

The tests use generated examples. To check a deployed build set YEPMIX_URL to its HTTPS origin. Never use real customer spreadsheets as test data.

## Cloudflare

The apex domain is bound to Workers Static Assets via wrangler.jsonc. Serve the files with extensionless paths, no SPA fallback and the custom 404. The production CSP permits local Blob workers and same-origin requests for payment verification and optional anonymous statistics. HTML responses set no-transform to prevent automatic Cloudflare Web Analytics script injection. D1 stores purchase and entitlement records. Never put Cloudflare credentials in frontend code or build variables exposed by Vite.

For an authorized release, verify the build and tests, run `wrangler deploy --dry-run`, then `wrangler deploy`. Check the canonical pages, robots.txt, sitemap.xml, the 404 response and browser downloads. Record the version ID for rollback. To revert a subsequent release use `wrangler rollback <previous-version-id>` after confirming the target.

## Production billing

The pricing page opens a batch picker for single exports. Opening a 24-hour pass dialog checks /api/payments/day with a status action. Only an explicit checkout requests start. The pass uses the same session, D1 order key and webhook handling as the tool checkouts. Return URLs convey no entitlement.

The default build uses the live catalog in `src/offers.ts`. An IndexedDB transaction counts each new result download once across tabs. Repeat exports with the same processing settings within 24 hours are free, even over the local month boundary. The counter is per browser and can be reset by clearing local data. Paid access is verified by the Worker. Further batches cost $1.00 for a single export job, $2.99 for a 24-hour pass, or $5.99 for monthly Pro. Verify the seven live product IDs (including CREEM_SINGLE_ALL for tools without a dedicated product) in `wrangler.jsonc` against the Creem store before changing pricing. Retain verification for previously sold products.

The production Worker handles /api/* and localized checkout returns. A same-origin status request establishes a signed session before checkout starts. The Worker uses `yepmix-checkout-prod` and the encrypted bindings `CREEM_API_KEY`, `CREEM_WEBHOOK_SECRET` and `SESSION_SECRET`. Apply any new migrations with `wrangler d1 migrations apply yepmix-checkout-prod --remote --config wrangler.jsonc`. Configure the webhook below at https://yepmix.com/api/payments/webhook and verify delivery signatures. Keep the live API key in the Worker, never in Vite. Use `CHECKOUT_ENABLED=false` to pause new orders while maintaining verification and refunds.

Run `npm run build`, `node tests/checkout-browser.mjs --prod` and the validation suite above. The browser checkout suite mocks the provider and does not charge a card. Verify that /help#pro and all tool pages show production prices and no test instructions. A checkout redirect alone never grants access.

## Creem test checkout

The invite-only test build offers one-time USD purchases and an optional monthly subscription. This environment retains its original prices and test orders.

| Tool | Free allowance | Larger batch | Test product binding |
| --- | --- | --- | --- |
| Split CSV | 3 groups | $1.99 | CREEM_SINGLE_CSV |
| Split Excel | 3 groups or row chunks | $1.99 | CREEM_SINGLE_EXCEL |
| Excel lookup | 500 main table data rows | $1.99 | CREEM_SINGLE_LOOKUP |
| Bulk barcodes | 20 valid label copies | $1.99 | CREEM_SINGLE_BARS |

The $3.99 pass (CREEM_DAY_PRODUCT_ID) unlocks all four tools across batches for 24 hours from payment confirmation in the same browser. Both options are one-time purchases. There is no automatic renewal. Clearing the session cookie loses access. The server checks active grants before creating an order and before each download. A refund or dispute revokes the affected order.

The included samples remain free. A single purchase unlocks every output format for a batch. Use the same browser, input data, sheet selection and processing settings to recover an order for 24 hours. Changing paper size or CSV formula protection does not change the batch. Files and salted fingerprints stay local. The Worker accepts a random batch ID, a tool identifier and a plan (single, day or month). It uses separate D1 batch namespaces and verifies the product, amount and payment status with Creem. One-time orders use `v2:<tool>:<batch>` or `v2:day` per signed session. Keep the previous CREEM_PRODUCT_ID, CREEM_EXCEL_PRODUCT_ID, CREEM_LOOKUP_PRODUCT_ID and CREEM_BARS_PRODUCT_ID bindings to verify existing orders at their original prices.

### Pro Monthly in the sandbox

The optional $6.99/month product (`CREEM_MONTH_PRODUCT_ID`) is recurring, billed every month in USD with tax included and a license key feature. Apply migration `0002_pro.sql` before deploying. The four checkout panels and `/help#pro` offer Pro. The customer signs into [Creem](https://creem.io/portal/login) by email to review invoices, change billing details, cancel or retrieve a license key. Restore on another invited browser using the original email and key. Only a digest of the pair is stored. Signing out removes this browser's link and leaves the subscription and one-time grants intact.

The Worker verifies a recurring paid checkout and reads the current subscription from Creem. Access requires the expected product, customer, paid USD 699-cent invoice and an unexpired billing period. A scheduled cancellation keeps access through the paid term. Paused, unpaid, past-due, canceled and expired subscriptions do not grant Pro. Configure checkout, refund and dispute events plus `subscription.paid`, `subscription.active`, `subscription.update`, `subscription.scheduled_cancel`, `subscription.canceled`, `subscription.expired`, `subscription.paused`, `subscription.past_due` and `subscription.unpaid`. An event invalidates cached status. Reconcile on demand after 60 seconds or at expiry. The D1 database stores subscription, order, customer and payment IDs, status, timestamps and browser links. Never log emails, keys or raw event bodies.

### Verification and deployment

Run `npm run build:checkout` and `node tests/checkout-browser.mjs` for Chromium checks with simulated order responses. The test server listens only on localhost. Run `node --test --test-isolation=none tests/*.test.mjs` for Worker and tool tests. The browser tests do not complete an external card payment.


Use npm run build:checkout for the separate dist-test build and wrangler.checkout.jsonc for the invite-only test Worker. It uses a dedicated D1 database with the migrations under payments/migrations. Run wrangler d1 migrations apply yepmix-checkout-test --config wrangler.checkout.jsonc --remote on initial setup. Deploy with wrangler deploy --config wrangler.checkout.jsonc after configuring Worker secrets CREEM_API_KEY (test only), CREEM_WEBHOOK_SECRET, SESSION_SECRET (random), and TEST_INVITE (random URL-safe). Keep secrets outside the repo and Vite. Rotate TEST_INVITE to stop new access with old links. Rotate SESSION_SECRET only if you intend to invalidate all recovery cookies.

Open /try/<TEST_INVITE> on the test host to set a secure browser session. Select Test a paid batch, then Store. Use the official Creem test card only. Expect a pending order, confirmation and download, then restore in the same browser after reselecting the file. Creem sends checkout.completed, refund.created and dispute.created to /api/payments/webhook. Never log incoming payloads. Turn CHECKOUT_ENABLED off to pause new checkouts while retaining verification. Test data is isolated and requires manual cleanup after testing.

The paywall controls the provided UI. Local processing cannot prevent a technically inclined visitor from implementing their own ZIP export. Keep sandbox products, webhooks, secrets and database separate from production.
