# Batch PDF watermarking and numbering

Use [PDF Watermark & Bates Numbering](https://yepmix.com/batch-pdf-watermark) to prepare review copies or index a set of records. A procurement team might mark supplier quotes as drafts. A reviewer might assign a distinct reference to every page of an evidence packet.

## Why this workflow

[iLovePDF pricing](https://www.ilovepdf.com/pricing) lists a two-file limit per task for page numbers and watermarks on Basic and ten files on Premium. It advertises Premium at US$9 monthly or US$60 annually. [Adobe documents multi-file watermarking](https://helpx.adobe.com/acrobat/using/add-watermarks-pdfs.html) and [Bates numbering in Acrobat Pro](https://helpx.adobe.com/acrobat/desktop/edit-documents/apply-bates-numbering/add-bates.html). These paid features suggest a reason to test batch processing. Neither source estimates conversion for YepMix.

## Workflow

1. Choose up to 50 ordinary PDF files with up to 1,000 pages and 100 MB combined. Remove encryption, signatures or forms in the source application where appropriate. Keep original signed documents intact.
2. Arrange files using the arrows. Bates numbering continues in list order. Set an ASCII prefix, start value and minimum digit count. Restarting within each file can produce repeated IDs. Page numbers always refer to the current file.
3. Enter optional watermark text and adjust color, opacity, angle and size. Watermarks are rendered with the device's fonts. Check the preview at full size and inspect the output before distributing it. An overlay can be removed. Underlying content, links and metadata may remain. This tool cannot redact, sanitize or certify a document.
4. Each page is stamped relative to its visible crop and rotation. Export preserves the PDF page content. A single file yields a PDF. More than one yields a ZIP of numbered files and a CSV index with first and last labels. Check the index in a text editor if spreadsheet software interprets leading zeros as numbers.

Processing runs locally in a dedicated worker. The browser loads PDF.js and its worker from the same origin for previews. Unusual encodings, missing fonts and large scans can affect preview fidelity. The preview limits decoded images to 32 megapixels. Files with very small page boxes or unsupported rotations are rejected. Multi-file PDF data is capped at 160 MB on output, and a worker operation has a two-minute timeout. Smaller batches reduce memory use.

The built-in two-file example is free. Real downloads use the existing allowance and paid access check. The batch identity includes file order, names, sizes, contents and options. Only an opaque identifier, tool code and plan go to access checks.

## Validation

Use Node 24 and Poppler's pdftotext. Run `node --test tests/stamp.test.mjs` for PDF structure and geometry checks and `node tests/stamp-browser.mjs` against the local Worker for end-to-end coverage. The tests generate synthetic documents.
