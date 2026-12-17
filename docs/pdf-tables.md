# PDF Tables to Excel

Open [/pdf-to-excel](https://yepmix.com/pdf-to-excel) and try the sample or choose unlocked PDFs. The browser reads the text positions and looks for rows separated by whitespace. Files stay on the device. For image-only documents, enable local OCR and select a language before importing. The browser downloads the recognition engine and language data when needed.

## Review before export

- Check the list of missed pages. If adjacent columns run together, try Tight spacing when importing. If descriptions split into several columns, try Wide.
- Compare each table with its source page. Edit individual cells and exclude unwanted rows or whole tables. Check amounts and column alignment carefully, particularly on scans, tables with merged cells and wrapped descriptions.
- By default the first included row becomes the header. Tables with identical, nonempty headers can share a sheet. Disable headers for a statement that starts with transaction data. Keep the source filename and page columns to trace records.
- Text is the default for all extracted values. Choose the matching decimal format to make plain amounts usable in calculations. Leading-zero identifiers, long numbers and formula-like text remain text.
- One workbook export uses the site's existing batch allowance. The built-in sample is free.

## Limits

A batch accepts up to 50 PDFs, 100 MB and 300 pages in total. OCR tries the first 10 pages in the batch where text extraction finds no table. Each table can have up to 100 source columns. Keep batches within 300 tables and 200,000 source cells. Very dense pages and cells longer than Excel's text limit can also require splitting the document.
