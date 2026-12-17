# Address labels from a spreadsheet

The [Address Label Maker](https://yepmix.com/address-label-maker) serves small stores, clubs and offices that already have a list and need a sheet of addresses for a mailing. One person can finish a run without moving their contacts into a cloud document or connecting a shop.

## Why this workflow

[Labelmaker](https://labelsmerge.com/pricing) reports five million users and advertises unlimited labels at $9.99 monthly or $29.99 annually. Its [mail merge guide](https://labelsmerge.com/guides/how-to-make-labels-google-docs) describes choosing stock, adding fields from a spreadsheet and checking print settings. Those are signs of demand for repeat printing. They do not establish how many users pay or what YepMix will earn.

A seller can start with a small mailing, then come back each time they have a batch to ship. The template, sample PDF and numbered alignment page are free. A PDF based on a user's file counts as one batch across all pages and copies. The existing shared allowance and repeat-download policy apply. The billing service receives a batch identifier, tool identifier and plan. File contents, headers and layout text stay in the browser.

## Print checks

- Use one CSV or XLSX up to 10 MB. Confirm the selected worksheet, address fields and postal codes. The editor suggests shipping fields ahead of generic names and flags blank mapped street or postal fields. It cannot verify deliverability, restore zeros already lost in a spreadsheet, purchase postage or create tracking numbers.
- Select the next unused slot, counting across each row from the top left. Optional duplicate removal compares the rendered lines after whitespace cleanup, before making copies. Up to 1,000 labels fit in one export.
- Print the free alignment PDF at actual size (100%) on plain paper. Hold it against the stock before printing. Check both ends of the sheet. Use the horizontal and vertical adjustments for a consistent shift of up to 2 mm. If the shift grows down the page, check the paper size and printer scaling.
- Check the preview for long addresses and missing glyphs. The renderer can shrink text to 7 pt and blocks overflowing rows. Lines outside Helvetica's WinAnsi coverage use local fonts rendered at 300 dpi. Check those characters on the device doing the export.

## Stock references and tests

The Letter presets for 5160 and 5163 use 2⅝ × 1 inch and 4 × 2 inch labels with ⅛ inch gaps across columns. For A4 label sizes and counts see Avery [L7160](https://www.avery.co.uk/template-l7160) and [L7163](https://www.avery.co.uk/template-l7163). [OL875](https://www.onlinelabels.com/products/ol875) and [OL125](https://www.onlinelabels.com/products/ol125) have their own pitches. Roll presets use a single label per page.

Run `node --test tests/mail-merge.test.mjs` for geometry and merge logic. With the local worker running, `node tests/labels-browser.mjs` uses Chromium and Poppler's `pdftotext` to check the exported PDF, printed coordinates and billing with synthetic records. The automated tests do not measure physical printer feed.
