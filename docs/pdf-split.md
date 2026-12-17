# Split and rename PDFs

[Split & Rename PDFs](https://yepmix.com/split-rename-pdf) helps a finance or operations team turn an export of multiple invoices into named documents. It also renames existing files without changing their bytes.

## Why combine the two steps

[EverMap AutoSplit](https://evermap.com/autosplit.asp) advertises text-based splitting and automatic naming in a Windows Acrobat plug-in starting at $99. [PDFsam Visual](https://pdfsam.org/pdfsam-visual/) supports splitting on a change in text at a selected position. These products suggest a market for repeat document sorting. They do not predict willingness to pay for YepMix. The browser workflow uses labels and page text without requiring Acrobat, a spreadsheet or a linked account.

## Handling rules

- Upload up to 50 PDFs, 100 MB and 1,000 pages in total. Use unsigned, unencrypted documents without form fields. The shared PDF worker checks the files. PDF.js reads selectable text in the browser. Image-only scans need manual names. No OCR service is used.
- The invoice and order rules look for a known label followed by an identifier containing a digit. Choose a custom label for other formats. The value comes from the rest of the line or the next line. Complex reading order, missing fonts or text beyond the first 400 lines or 24,000 characters on a page may prevent matching. Verify the suggested output against the preview.
- By reference groups consecutive pages with the same nonempty value within each source. Unmatched pages start new files. Grouping by the first line can join unrelated documents with the same heading. For fixed-size bundles, select Every N pages. To override a boundary, open the relevant page and toggle Start a file on this page. Review the page ranges before exporting.
- Names can be changed individually. Unsafe path characters are replaced and duplicates get numeric suffixes. Review the ZIP index in a text editor if spreadsheet software interprets values as dates or numbers. The index includes original filenames. Share only the files the recipient should see.
- When the whole file stays together the ZIP contains the original bytes. When splitting, page links and document bookmarks are omitted. Other page annotations block splitting to prevent loss of visible review marks. Splitting does not sanitize a PDF or guarantee that unused resources contain no confidential information.
- Output PDFs are capped at 160 MB combined. Repeated resources may enlarge split files. Use smaller batches for complex documents. The ZIP and CSV index together count as one batch. Repeating an unchanged export within 24 hours is free. Built-in sample exports do not consume credit. No new endpoint is required.

Run `node --test tests/pdf-split.test.mjs` and `node tests/pdf-split-browser.mjs` with the local Worker running. Browser validation uses Chromium and Poppler on generated files. Recheck `tests/stamp-browser.mjs` when changing shared PDF parsing or validation.
