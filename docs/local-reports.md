# Local finance and PDF workflows

## Finance

Use a UTF-8 CSV or XLSX file up to 10 MB with one header row and up to 10,000 records on the selected sheet. Map the fields before generating a report. Each workbook contains the full summary or review list and all details. Searching and switching tabs only change the preview.

- [/accounts-receivable-aging](https://yepmix.com/accounts-receivable-aging) groups open balances at the chosen cutoff by customer and currency. Provide the balance outstanding on that date. Values due that day are current. Credits have a separate column. Invoice numbers must be unique per customer and currency.
- [/bank-transaction-categorizer](https://yepmix.com/bank-transaction-categorizer) accepts signed amounts or separate nonnegative credit and debit columns. Write one rule per line, such as `Shipping = fedex,dhl`. The first case-insensitive substring match wins. Review the matched keyword and uncategorized transactions before posting.
- [/duplicate-payment-finder](https://yepmix.com/duplicate-payment-finder) flags repeated payment IDs, invoice references with the same payee and amount, and payments to the same payee for the same signed amount within 0–90 days. Currencies are checked separately. The related record numbers point to examples, not every possible pair. Review recurring payments and installments manually.

Use up to eight integer digits and two decimal places without grouping or currency symbols. Map currency when the file contains several currencies. Choose the order of month and day for text dates. Two-digit years refer to 2000–2099. Native Excel dates are read using the workbook's calendar.

## Documents

The PDF workflows address recurring tasks offered by [PDFsam Visual](https://pdfsam.org/pdfsam-visual/) and [iLovePDF](https://www.ilovepdf.com/pricing). They use local page copying, rendering and recognition. Choose up to 25 files, 50 MB and 100 pages total. PDF inputs must be unsigned and unencrypted, without form fields. Preview before exporting.

- [/merge-organize-pdf](https://yepmix.com/merge-organize-pdf) copies selected pages in file order. Set a sequence such as `3,1-2`, rotate individual files and trim all four edges. Omit unwanted pages. Annotations and links on selected pages are unsupported. Cropping hides content and must never be used for redaction.
- [/compress-scanned-pdf](https://yepmix.com/compress-scanned-pdf) renders each file as a new image-only PDF. Compare the sizes and legibility before saving. Keep the originals for searchable text and links.
- [/images-to-pdf](https://yepmix.com/images-to-pdf) places JPG and PNG images on automatic, A4 or Letter pages. Images up to 32 MP are flattened on white and encoded as JPEG.
- [/pdf-to-images](https://yepmix.com/pdf-to-images) renders one JPG or PNG per selected page. Rendering is limited to 2,800 pixels per edge and six megapixels per page. File names contain source positions and page numbers.
- [/compare-pdf-files](https://yepmix.com/compare-pdf-files) compares exactly two files by page position. Darker changes appear in red and lighter changes in blue. Insertions can shift later pages. The English legend describes pixel changes only. Check contractual content separately.
- [/pdf-to-text-ocr](https://yepmix.com/pdf-to-text-ocr) uses the text layer when available. OCR can process up to 25 pages using English, German, French, Spanish, Japanese or Simplified Chinese models served by YepMix. Check names, numbers, columns and reading order. TXT and Markdown include page boundaries.

## Verification

Samples, templates and previews are free. Multiple result files download in a single ZIP. The shared export handler applies the existing monthly allowance and payment plans. No document or spreadsheet data is needed by the payments service.

Run `npm test`, `npm run build` and `node tests/seo.mjs`. With the production build served by a local Worker on port 4173, run `node tests/local-tools-browser.mjs`. The test opens exported files, recognizes scans, checks batch reuse, exercises the exhausted allowance without checkout and tests narrow screens. Set `SCREEN_DIR` to an existing directory to save screenshots.
