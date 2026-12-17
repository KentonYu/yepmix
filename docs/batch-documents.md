# Local PDF batches

All three tools use the shared export allowance. A single result downloads as a PDF and multiple results as a single ZIP. Samples and CSV templates are free. Downloading an unchanged batch again uses the existing repeat policy. All processing happens in the browser.

## Redaction

Open [Batch PDF Redactor](https://yepmix.com/batch-pdf-redactor) and choose up to 25 unlocked files, 50 MB and 100 pages in total. Set the scope before drawing each rectangle. A rectangle can cover all pages, the same page number across files, a whole file or just the current page. Changing the scope affects subsequent rectangles.

Review every page, including those without masks. Cover the full sensitive area with a margin. Positions scale with the displayed page. Check different layouts and rotations separately. Undo removes the last mask. Removing a repeated mask removes it everywhere it was applied.

Each output page contains one new opaque image with black pixels in the marked areas. No original PDF objects are copied. Text search, accessibility tags, signatures and interactive fields are lost. Inspect the downloaded copies before sharing. Details outside the rectangles remain visible. Numbered filenames follow the input order and omit source filenames.

## PDF mail merge

Open [Bulk Fill PDF Forms](https://yepmix.com/bulk-fill-pdf-forms), load a CSV or XLSX file and choose a trusted, blank AcroForm. Use up to 200 data rows, 100 fields, 25 pages per template and 1,000 pages in total. Each input file may be up to 10 MB. Scanned, XFA, signed and password-protected forms are unsupported.

Review the column mapping. Unmapped fields are cleared. Enter Yes or No for checkboxes and exact option labels for choices. Check text length, glyphs and field alignment in preview. Flattening fixes appearances on the page. Keep it off for editable fields. A filled form can still contain template data. Use the redaction tool before sharing sensitive documents.

## Invoices and quotes

Open [Batch Invoices & Quotes](https://yepmix.com/invoice-quote-generator). Download the CSV template or map your own worksheet. Use one line per item. Repeat the document number for every line and provide the customer on the first one. Different customers, addresses or dates on the same number stop the batch. Up to 5,000 lines and 500 documents are supported.

Set the currency, seller and terms. Dates are displayed as supplied. Use positive quantities, nonnegative unit prices before tax and no grouping separators. Choose the decimal mark to match your sheet. A rate of 5 or 5% adds five percent. Blank rates mean zero. Line amounts are rounded half up, then tax on each rounded line is rounded half up. JPY and KRW use zero decimal places. Other supported currencies use two. Verify local invoicing and tax requirements before issuing the documents.

## Regression checks

Use Node 24, Chromium and Poppler utilities. Run the unit suite and tests/batch-docs-browser.mjs against a local Worker. The browser test checks PDF text, page pixels, attachment removal, field values, repeated exports and payment requests with generated documents.
