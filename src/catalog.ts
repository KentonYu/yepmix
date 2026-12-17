import { batchPricing } from './paymentCopy'
import { tr, translated } from './i18n'
export const categories = {
  data: tr('Data & Spreadsheets'),
  pricing: tr('Purchasing & Pricing'),
  commerce: tr('E-commerce'),
  finance: tr('Finance'),
  images: tr('Images & Privacy'),
  pdf: tr('PDF tools'),
}
export type Category = keyof typeof categories
type Definition = {
  slug: string
  name: string
  category: Category
  short: string
  intro: string
  title: string
  questions: [string, string][]
  keywords: string
}
// Batch workspaces share limits, pricing and privacy disclosures across locales.
function batchTool<S extends string,C extends Category>(slug:S,category:C,name:string,short:string,inputs:string) {
  const local=translated(slug)
  const title=local?.name??name
  const summary=local?.short??short
  const fields=inputs.split('|').map(tr).join(' · ')
  return {
    slug,category,name:title,title:title+' – CSV & Excel',short:summary,
    intro:summary,
    keywords:name+' '+fields,
    questions:[
      [tr('Which columns do I need?'),fields],
      [tr('What are the limits?'),tr('One CSV or XLSX file up to 10 MB. Use up to 10,000 rows per sheet. Preview the sample before exporting to Excel.')],
      [tr('Where is my data processed?'),tr('Files and values are processed in this browser. You do not need an account.')],
      [tr('Pricing'),batchPricing(slug)||tr('Free to use.')],
    ] as [string,string][],
    batch:true as const
  }
}
const english = [
  {
    slug: 'split-csv-by-column',
    name: 'Split CSV by Column',
    category: 'data',
    short: 'Create a separate CSV for each unique value in a column.',
    title: 'Split CSV by Column Value Online',
    intro:
      'Split orders by store, supplier or customer. Check each group and download one ZIP with a CSV for each unique value.',
    keywords:
      'divide export files zip sales reports big large csv gigabytes rows size bytes lines parts zeilen lignes filas 行数',
    questions: [
      [
        'How do I split a CSV by store?',
        'Choose a CSV, select Store as the split column and check the row counts. Expand a group to inspect its first three rows. Select Prepare ZIP, then Download ZIP. Rows keep their original order within each file.',
      ],
      [
        'What happens to blank cells or similar names?',
        'Empty cells form a separate group. Spaces, capitalization and leading zeros matter. East and east produce separate files. Numbered file names keep similar groups distinct. The selected values appear in file names, so check them before sharing.',
      ],
      [
        'What are the file limits?',
        'Use UTF-8 CSV with unique headers and a comma, semicolon or tab delimiter. Quick mode accepts 10 MiB, 100,000 rows, 100 columns, 2 million cells and 200 groups. Large CSV reads UTF-8 in blocks and preserves original records. Split into up to 25,000 groups by column or 10,000 files by records, lines, bytes or file count. The input and output limits are 16 GiB each, including repeated headers.',
      ],
      [
        'How do I keep leading zeros in Excel?',
        'Every output CSV retains the original text and headers. In Excel, use Data → From Text/CSV and set ID columns to Text. Double-clicking a CSV can cause Excel to convert identifiers into numbers.',
      ],
    ],
  },
  {
    slug: 'compare-excel-files',
    name: 'Compare Excel Files',
    category: 'data',
    title: 'Compare Two Excel Files Online by Key Column',
    short: 'Find added, removed and changed rows in two spreadsheets.',
    intro:
      'Compare two Excel files by a unique ID, even if the rows moved. Review the differences and download a CSV report.',
    keywords: 'xlsx differences changes diff match lookup inventory',
    questions: [
      [
        'How do I compare two Excel spreadsheets?',
        'Select the original and updated .xlsx workbooks in that order. Choose a column with unique values, such as SKU. The report matches rows by ID and shows one line per changed cell, plus added and removed IDs.',
      ],
      [
        'What if rows or columns are in a different order?',
        'Column names must match exactly, but their order can change. The key must be present and unique in both sheets. Keys are compared as text, including spaces and capitalization. A changed ID counts as a removal and an addition.',
      ],
      [
        'Which Excel features are supported?',
        'Quick mode uses the first worksheet. Advanced mode lets you select other sheets and export a color-coded Excel report. Use a header row and up to 50,000 data rows, 100 columns and 500,000 cells per sheet. The combined file limit is 10 MiB. Formatting is ignored. Formulas are not recalculated. Save copies as values first to avoid stale or empty results. Dates are represented as ISO text.',
      ],
    ],
  },
  {
    slug: 'merge-csv-files',
    name: 'Merge CSV Files',
    category: 'data',
    title: 'Merge CSV Files Online with One Header',
    short: 'Combine multiple CSV files into one with a single header.',
    intro:
      'Stack CSV files in your chosen order. Columns are aligned by name, and the merged file keeps one header and every data row.',
    keywords: 'combine append join concatenate union sheets',
    questions: [
      [
        'How do I combine monthly CSV exports?',
        'Select two or more files and check their order. Use the arrows to move a file up or down. The preview follows this order. Download the combined UTF-8 CSV.',
      ],
      [
        'What if the columns are in different positions?',
        'The first file sets the column order. Other files are reordered by matching header names exactly. Missing, extra or duplicate headers stop the merge so a value never silently moves to the wrong field.',
      ],
      [
        'Are duplicates removed?',
        'Quick mode keeps duplicates. Advanced mode can remove duplicate rows, include extra columns and record source files. Completely empty lines are skipped. Quoted text and leading zeros are preserved. Import identifier columns as Text in Excel.',
      ],
      [
        'What can I merge?',
        'Choose 2–20 UTF-8 files with headers. Comma, tab and semicolon delimiters are detected separately. The combined limits are 10 MiB, 100,000 rows and 2 million data cells, with up to 100 columns.',
      ],
    ],
  },
  {
    slug: 'split-excel-by-column',
    name: 'Split Excel by Column',
    category: 'data',
    short: 'Save each group in a separate Excel workbook.',
    intro:
      'Choose a worksheet and split it by store, region or team. Download separate Excel files in a ZIP or one workbook with a tab for each group.',
    title: 'Split Excel by Column Online',
    questions: [
      [
        'Can I choose a worksheet?',
        'Yes. Select the worksheet with your headers and data. Blank keys form a separate group. Every sheet repeats the header. Choose By row count to create equal-sized batches with a smaller final batch if needed.',
      ],
      [
        'Will my formulas and formatting carry over?',
        'Outputs contain displayed values as text, including formatted IDs. Formulas, styles, charts and macros are not copied. Save a copy as values first.',
      ],
      [
        'How large can my file be?',
        'Use an XLSX file up to 10 MiB, with up to 50,000 rows, 100 columns, 500,000 cells and 200 groups.',
      ],
    ],
    keywords: 'workbooks worksheets split by rows xlsx',
  },
  {
    slug: 'remove-duplicates-csv',
    name: 'Remove CSV Duplicates',
    category: 'data',
    short: 'Find duplicate records by one or more columns.',
    intro:
      'Choose which columns define a duplicate. Review the rows to keep and download removed records separately.',
    title: 'Remove CSV Duplicates Online',
    questions: [
      [
        'How do I remove duplicate emails?',
        'Select only the email column. Turn on Ignore case and Trim spaces to match addresses with different capitalization or extra spaces.',
      ],
      [
        'Which copy is kept?',
        'Choose the first or last occurrence, or remove every member of a duplicate group. Download a decision report to see the outcome and group size for every record.',
      ],
      [
        'Can I keep empty IDs?',
        'Yes. Select Keep blank keys to skip records that have a blank in any selected field.',
      ],
    ],
    keywords: 'clean deduplicate unique records',
  },
  {
    slug: 'excel-lookup-merge',
    name: 'Excel Lookup & Merge',
    category: 'data',
    short: 'Match two tables by ID and append selected fields.',
    intro:
      'Join two spreadsheets by matching keys, even when their column names differ. Preview matches and export missing records.',
    title: 'Excel Lookup & Merge Online',
    questions: [
      [
        'How does this replace VLOOKUP?',
        'Choose a key in each table, then select the columns to add. The first file sets the row order. Unmatched rows get empty fields unless you choose matched rows only.',
      ],
      [
        'What happens to duplicate lookup keys?',
        'Repeated keys in the first file are allowed. In the second file, duplicates stop the merge unless you choose the first or last match. Empty keys never match.',
      ],
      [
        'Which formats are supported?',
        'Combine CSV or XLSX files. Choose one sheet per workbook. Export as text values in XLSX or UTF-8 CSV. Formulas and formatting are not transferred.',
      ],
    ],
    keywords: 'vlookup xlookup join matching columns',
  },
  {
    slug: 'margin-calculator',
    name: 'Margin Calculator',
    category: 'pricing',
    title: 'Profit Margin and Markup Calculator',
    short: 'Calculate gross profit, margin and markup from cost and price.',
    intro:
      'Enter your cost and selling price to see gross profit per item, gross margin and markup.',
    keywords: 'profit retail gross percentage cost',
    questions: [
      [
        'How is profit margin calculated?',
        'Subtract the cost from the selling price, divide by the selling price and multiply by 100. For a $60 cost and a $100 sale, gross profit is $40 and margin is 40%.',
      ],
      [
        'How does markup differ from margin?',
        'Markup uses cost as the denominator. The same $40 profit on a $60 cost represents 66.67% markup. At zero cost, markup is undefined.',
      ],
      [
        'What should I include in cost?',
        'Use consistent figures per item. Include freight, packaging and other direct costs where appropriate. Gross profit does not account for overhead or income tax.',
      ],
    ],
  },
  {
    slug: 'unit-price-calculator',
    name: 'Unit Price Calculator',
    category: 'pricing',
    title: 'Unit Price Calculator to Compare Two Offers',
    short: 'Compare prices across two pack sizes to find the better buy.',
    intro:
      'Compare two offers by dividing each pack price by its quantity. Add delivery costs to compare supplier quotes per unit.',
    keywords: 'cheaper compare pack bulk supplier per cost quote freight shipping procurement',
    questions: [
      [
        'How do I compare supplier quotes?',
        'Use the same currency and unit for both offers. Select Include shipping to add one delivery charge per pack. Each unit price is the delivered pack total divided by its quantity.',
      ],
      [
        'How do I compare pack sizes?',
        'Unit price equals total pack price divided by quantity. A $12 pack of 6 costs $2 each. An $18 pack of 10 costs $1.80 each, so the larger pack saves 10% per item.',
      ],
      [
        'Can I compare prices by weight or volume?',
        'Yes. Convert both amounts to the same unit first. For example, enter 1.5 kg as 1500 if the other quantity is in grams.',
      ],
      [
        'How is the saving calculated?',
        'The difference between the unit prices is divided by the higher unit price. The result is calculated before rounding.',
      ],
    ],
  },
  {
    slug: 'discount-calculator',
    name: 'Discount Calculator',
    category: 'pricing',
    title: 'Discount Calculator for Sale Price and Savings',
    short: 'Find the final price and savings after a percentage discount.',
    intro:
      'Enter a regular price and discount percentage to calculate the sale price and the amount saved.',
    keywords: 'percent off markdown promotion coupon sale retail',
    questions: [
      [
        'How do I calculate a discount?',
        'Multiply the original price by the discount rate divided by 100. A 25% discount on $80 saves $20 and brings the price down to $60.',
      ],
      [
        'Can I combine two discounts?',
        'Apply the second rate to the first sale price. Two successive 10% reductions on $100 give $81, a total discount of 19%.',
      ],
      [
        'Does the sale price include taxes or shipping?',
        'The calculation only applies the specified discount. Add any new shipping costs and taxes separately.',
      ],
    ],
  },
  {
    slug: 'inventory-reorder-calculator',
    category: 'commerce',
    name: 'Inventory Reorder Calculator',
    title: 'Inventory Reorder Point & Purchase Order Calculator',
    short: 'Calculate what to reorder and how much to spend by supplier.',
    intro: 'Turn a CSV or Excel stock report into a purchase list. Check days of cover, reorder points, case quantities and costs by supplier.',
    keywords: 'restock replenishment demand safety stock reorder point inventory forecast moq purchase list supplier warehouse',
    questions: [
      [
        'How is the reorder point calculated?',
        'Multiply daily sales by lead time plus safety days and round up. At or below this point, order enough for that period plus the review interval. Subtract stock on hand and confirmed inbound units. Apply the minimum order and round up to whole cases.',
      ],
      [
        'What does the report assume?',
        'Use one row per SKU and one currency. Enter whole units sold over the same period. The estimate assumes steady demand. Days of cover uses only stock on hand. Check arrival dates separately before ordering.',
      ],
      [
        'What are the file limits?',
        'Choose one CSV or XLSX file up to 10 MB and 10,000 rows per sheet. Preview locally and export an Excel purchase list, supplier totals and the full SKU report.',
      ],
    ],
  },
  {
    slug: 'abc-inventory-analysis',
    category: 'commerce',
    name: 'ABC Inventory Analysis',
    title: 'ABC Inventory Analysis by SKU Revenue',
    short: 'Rank SKUs by sales and see which products drive revenue.',
    intro: 'Group repeated SKUs, set revenue thresholds and export a ranked ABC inventory report with cumulative shares to Excel.',
    keywords: 'pareto 80 20 product ranking stock analysis inventory revenue contribution merchandise sales shopify',
    questions: [
      [
        'How are A, B and C products classified?',
        'Sales are summed by SKU and ranked from highest to lowest. By default, A covers the first 80% of revenue, B the next 15% and C the remaining 5%. Adjust both thresholds before exporting.',
      ],
      [
        'What happens when products have equal sales?',
        'Ties stay together. A group that starts below a threshold stays in the higher grade even when it crosses that threshold. For example, two products worth 45% each are both A. An empty grade is possible.',
      ],
      [
        'Which sales data should I use?',
        'Use non-negative revenue for one period in one currency. Include zero-sales products to see them in C. Choose one CSV or XLSX up to 10 MB with up to 10,000 rows per sheet. The browser creates a ranking and a summary by grade.',
      ],
    ],
  },
  {
    slug: 'sku-generator',
    category: 'commerce',
    name: 'SKU Generator',
    title: 'Bulk SKU Generator for Product Variants',
    short: 'Build unique codes for colors, sizes and custom attributes.',
    intro:
      'Enter a product code and comma-separated options. Preview the stock keeping units for each combination and download a CSV.',
    keywords:
      'product code stock keeping unit variants inventory catalog item list create bulk generate',
    questions: [
      [
        'How do I generate SKUs in bulk?',
        'Enter a product code such as TEE, two colors such as Navy and Sage, and three sizes such as S, M and L. The generator produces six codes, from TEE-NAVY-S to TEE-SAGE-L. Leave either option blank if you do not need it.',
      ],
      [
        'Can two variants get the same code?',
        'Codes use uppercase letters and digits. Spaces and punctuation are removed. If two options collapse to the same code, rename one before exporting. Check for existing codes in your own inventory before importing.',
      ],
      [
        'What can I download?',
        'The UTF-8 CSV contains the SKU, product code, color, size and any extra attributes. It supports up to 1,000 combinations with codes up to 64 characters. Internal SKUs do not replace UPCs or GTINs.',
      ],
    ],
  },
  {
    slug: 'bulk-barcode-generator',
    name: 'Bulk Barcode Generator',
    category: 'commerce',
    short: 'Create PDF labels, SVG files or PNG barcodes in ten formats.',
    intro:
      'Paste codes or choose a spreadsheet. Preview barcodes and print a sheet or thermal labels, or save SVG and PNG files.',
    title: 'Bulk Barcode Generator Online',
    questions: [
      [
        'Which barcode should I use?',
        'Choose Code 128 for internal SKUs. For retail products, supply your assigned 13-digit EAN or 12-digit UPC including its check digit. We do not issue product numbers.',
      ],
      [
        'How can I print multiple copies?',
        'Choose a quantity column containing positive whole numbers for up to 2,000 labels. Copies apply to PDF only. Image downloads contain one code per valid row.',
      ],
      [
        'How do I print labels?',
        'Choose A4, Letter, 5160, L7160 or a thermal roll. Print at actual size. Always test a scan and check alignment before printing a full batch.',
      ],
    ],
    keywords: 'barcode labels print upc ean code 128 code 39 itf postnet codabar png 5160 thermal',
  },
  {
    slug: "merge-organize-pdf",
    category: "pdf",
    name: "Merge & Organize PDFs",
    title: "Merge PDF Files, Reorder Pages, Rotate and Crop",
    short: "Combine PDFs, choose page ranges, rotate files and trim margins.",
    intro: "Combine selected pages into a single PDF. Reorder files, extract pages in a custom sequence, rotate each file and preview the result locally.",
    keywords: "join combine reorder delete remove pages reverse crop rotate pdf binder packet",
    questions: [
      ["How can I reorder and remove PDF pages?","Set the file order, then enter a sequence in each file. For example, 3,1-2 includes page 3 first, followed by pages 1 and 2. Omit pages to remove them. Leave the field empty to include all pages."],
      ["Can I still search the text?","The tool copies the source page content and keeps selectable text. It does not rebuild document bookmarks. Pages with links or annotations are rejected. Cropping changes the visible box only and cannot remove confidential data."],
      ["Which PDFs are supported?","Choose up to 25 unsigned, unlocked PDFs without forms. The combined limits are 100 pages and 50 MB. Files are processed locally."],
    ],
  },
  {
    slug: "compress-scanned-pdf",
    category: "pdf",
    name: "Compress Scanned PDFs",
    title: "Batch Compress Scanned PDF Files Locally",
    short: "Reduce scanned PDF size and check the result before downloading.",
    intro: "Compress multiple scans by adjusting resolution and JPEG quality. Compare sizes and preview each image-only PDF before downloading.",
    keywords: "shrink reduce scan scanned attachment image pdf optimizer size quality offline",
    questions: [
      ["How can I make scans smaller?","Start at 144 DPI and 78% quality. Preview fine print and signatures. If the output is still too large, reduce the resolution or quality. Some files are already optimized and may grow."],
      ["Will text stay searchable?","No. Each page becomes an image. Keep your originals. For a searchable source use Merge & Organize PDFs when you only need to rearrange pages."],
      ["How do I compress a batch?","Choose up to 25 unsigned PDFs without passwords or forms, up to 50 MB and 100 pages combined. Download a single PDF or one ZIP of numbered PDFs. No files are uploaded."],
    ],
  },
  {
    slug: "images-to-pdf",
    category: "pdf",
    name: "Images to PDF",
    title: "Convert JPG and PNG Images to One PDF",
    short: "Combine JPG and PNG images into a printable PDF in your chosen order.",
    intro: "Turn receipts, photos and scans into one PDF. Rotate images, choose paper size and margins, and check every page before saving.",
    keywords: "jpg jpeg png pictures image to pdf letter a4 combine print receipts",
    questions: [
      ["How do I combine images into one PDF?","Select JPG or PNG files, use the arrow buttons to set their order, then prepare a preview. One image is placed on each page."],
      ["Are photos cropped?","Images fit within the margins without stretching or cropping. Auto uses half a PDF point per processed pixel. A4 and Letter center each photo on a portrait sheet. Transparency becomes white."],
      ["What are the image limits?","Choose up to 25 files totaling 50 MB. Each image may have up to 32 megapixels. Long edges are scaled to at most 2,800 pixels and images are encoded as JPEG."],
    ],
  },
  {
    slug: "pdf-to-images",
    category: "pdf",
    name: "PDF to JPG & PNG",
    title: "Batch Convert PDF Pages to JPG or PNG",
    short: "Save selected pages from multiple PDFs as JPG or PNG files.",
    intro: "Render PDF pages as images in your browser. Choose page numbers, output format and resolution, then download one image or a ZIP.",
    keywords: "pdf to jpeg jpg png extract pages thumbnails slides images conversion batch",
    questions: [
      ["Can I export only selected pages?","Set a range for each file such as 1,3-5. The output names contain the file position and original page number. This tool renders the visible page, including text and graphics."],
      ["Should I use JPG or PNG?","PNG keeps sharp edges for charts and text. JPEG quality controls photo size. The output is capped at 2,800 pixels per edge and six megapixels per page."],
      ["How large can a batch be?","Use up to 25 unsigned, unlocked PDFs without forms totaling 50 MB and 100 pages. Split the job if output images exceed 100 MB."],
    ],
  },
  {
    slug: "compare-pdf-files",
    category: "pdf",
    name: "Compare PDF Files",
    title: "Compare Two PDF Files and Highlight Changes",
    short: "Compare two versions page by page and download a color-coded report.",
    intro: "Find visible differences between two PDF versions, including scans and layout changes. Check highlighted pages and save a comparison PDF.",
    keywords: "visual pdf diff compare documents contract revision changes redline",
    questions: [
      ["How are changes detected?","Pages at the same position are rendered and compared by color. Red indicates darker or new pixels and blue indicates lighter or removed pixels. Raise tolerance to ignore small color differences."],
      ["Does this check the meaning of a contract?","No. This is a visual comparison at up to 108 DPI. It can miss tiny changes and hidden text. Inserted pages can shift every later comparison. Page-size changes and extra pages are labeled."],
      ["Can I compare scans privately?","Yes. Two unsigned, unlocked PDFs without forms are compared locally. The combined limits are 50 MB and 100 pages. The output is a visual review copy."],
    ],
  },
  {
    slug: "pdf-to-text-ocr",
    category: "pdf",
    name: "PDF to Text & Markdown",
    title: "Batch PDF to Text or Markdown with Local OCR",
    short: "Extract editable text from PDFs and recognize scanned pages with OCR.",
    intro: "Extract text from selected PDF pages. Use local OCR for scans, correct recognition errors and save your work as TXT or Markdown.",
    keywords: "text recognition pdf to txt markdown ocr scans extract text searchable pages",
    questions: [
      ["How does local OCR work?","Scans only reads embedded text first and uses OCR on pages without text. For a mixed page choose Every page. The recognition engine and language data load from YepMix on demand. Your documents stay in the browser."],
      ["What will the file contain?","One editable text document with file and page numbers. Markdown adds page headings. Reading order, complex columns and character recognition can be wrong. Verify important information before use."],
      ["Which languages and limits are supported?","OCR supports English, German, French, Spanish, Japanese and Simplified Chinese. Use up to 25 unsigned, unlocked PDFs without forms totaling 50 MB and 100 pages. Up to 25 pages can use OCR."],
    ],
  },
  {
    slug: 'batch-pdf-redactor',
    name: 'Batch PDF Redactor',
    title: 'Redact Multiple PDFs Locally – Permanently Mask Private Details',
    category: 'pdf',
    short: 'Cover private details across PDF pages and save image-only copies.',
    intro: 'Draw masks over names, signatures and numbers. Repeat them on matching pages or adjust individual files before exporting.',
    keywords: 'pdf redact privacy hide remove text black out mask sensitive information batch confidential anonymize',
    questions: [
      ['Can the black boxes be removed?', 'The browser paints solid black pixels before creating a new image-only PDF. The original text layer, attachments, links and metadata are omitted. All other visible details remain readable.'],
      ['How do I repeat a mask?', 'Choose a scope before drawing. Apply it to every page, the same page number across files, this file or this page only. Masks scale with each page. Inspect every page and cover the entire value with space around its edges.'],
      ['What changes in the copy?', 'All pages become images, including pages without masks. Text search, accessibility tags, forms and digital signatures are lost. Check for missed details and rendering differences before sharing.'],
      ['What are the limits?', 'Choose up to 25 unlocked PDFs, 50 MB and 100 pages in total. Download one PDF or a ZIP with numbered files. Processing stays in this browser.'],
    ],
  },
  {
    slug: 'bulk-fill-pdf-forms',
    name: 'Bulk Fill PDF Forms',
    title: 'Fill PDF Forms from Excel or CSV – Batch PDF Mail Merge',
    category: 'pdf',
    short: 'Match spreadsheet columns to fillable PDF fields and create one copy per row.',
    intro: 'Start with Excel or CSV, then select a blank PDF form. Preview each completed record and download the batch.',
    keywords: 'acroform mail merge form filler populate checkbox excel csv autofill batch pdf template',
    questions: [
      ['Which forms work?', 'Use a trusted, unsigned AcroForm with text fields, checkboxes, lists, radio buttons or dropdowns. Flat scans, XFA, scripts, signatures and password fields are unsupported. Use a blank template with no private data.'],
      ['How do I match columns?', 'Matching names are selected automatically. Check required fields, choose exact option values and use Yes or No for checkboxes. Unmapped fields are cleared. Check the preview for clipped text.'],
      ['Can I edit the results?', 'Turn off flattening to keep fields editable. Flattening fixes appearances on the page and does not sanitize a document. Use the redaction tool to remove sensitive content.'],
      ['What are the limits?', 'Use up to 200 records, a 10 MB spreadsheet and a 10 MB PDF with up to 100 fields and 25 pages. Up to 1,000 pages per batch. Text must be supported by the PDF font.'],
    ],
  },
  {
    slug: 'invoice-quote-generator',
    name: 'Batch Invoices & Quotes',
    title: 'Generate PDF Invoices and Quotes from Excel or CSV',
    category: 'pdf',
    short: 'Group line items by number and create a PDF invoice or quote for each customer order.',
    intro: 'Choose a spreadsheet, add your business details and check the tax and totals before exporting each document.',
    keywords: 'pdf invoice generator quote quotation estimate billing excel csv batch customer price tax vat',
    questions: [
      ['How do I group items?', 'Repeat the same document number for each item. Include the customer on the first row for each number. Customer, address and dates must agree across rows. Use distinct numbers for different orders.'],
      ['How are totals calculated?', 'Use a positive quantity and a nonnegative price before tax. A tax rate of 5 means 5 percent. Each line amount and its tax are rounded half up to the currency precision before summing. Blank rates mean zero. All documents use one currency.'],
      ['Can I use my own layout?', 'This tool uses a standard A4 layout. Check local tax and invoice requirements before sending. Use the form filler if you already have a fillable template.'],
      ['What are the limits?', 'Choose an Excel or CSV file up to 10 MB with up to 5,000 rows and 500 documents. One download counts as one batch. The sample is free.'],
    ],
  },
  {
    slug: 'invoice-to-excel',
    name: 'Invoices to Excel',
    title: 'Batch Invoice Extractor – PDF Invoices to Excel or CSV',
    category: 'pdf',
    short: 'Collect invoice numbers, suppliers, dates, tax and totals in a spreadsheet.',
    intro: 'Extract one record per invoice page. Compare the fields with the original and correct totals before downloading Excel or CSV.',
    keywords: 'batch invoices receipt supplier tax VAT GST OCR extract pdf to excel csv accounts payable',
    questions: [
      ['Which invoices work best?', 'Choose single-page invoices with labeled fields. Each recognized page becomes a separate record. For a recurring layout, select an area for each value and save a template. Check for repeated invoice numbers on multi-page documents.'],
      ['How are amounts checked?', 'When subtotal, tax and total are all numeric, a warning flags differences. Discounts, shipping and rounding can explain a difference. Check the decimal format, currency and source page before posting.'],
      ['What are the limits?', 'Choose up to 50 unlocked PDFs, 100 MB and 300 pages in total. Optional local OCR tries the first 10 missed pages. Rules can miss fields and entire records. Review skipped pages and all values.'],
      ['What is saved?', 'Your browser saves template names and relative positions only when you save a template. The files stay on your device.'],
    ],
  },
  {
    slug: 'bank-statement-to-excel',
    name: 'Bank Statements to Excel',
    title: 'Bank Statement Converter – PDF Transactions to Excel or CSV',
    category: 'pdf',
    short: 'Turn PDF statements into editable transactions with dates, amounts and balances.',
    intro: 'Combine dated transactions from multiple statements. Review debit and credit columns or signed amounts against the original pages.',
    keywords: 'bank statement converter transaction ledger pdf excel csv balances expenses debit credit accounting reconciliation local ocr',
    questions: [
      ['Which layouts work?', 'Start with a transaction table with a date header and either a signed amount column or debit and credit columns. Include the headers when drawing an area. Later pages can reuse the same columns within that PDF.'],
      ['How are amounts handled?', 'Debit and credit stay in separate columns. Signed amounts keep their sign. Choose the matching decimal separator before exporting. Different layouts appear on separate sheets.'],
      ['What should I verify?', 'Compare the output with the statement. Undated lines, wrapped descriptions and unfamiliar headers may be skipped. Verify transaction counts, signs and balances before importing into accounting software.'],
      ['What are the limits?', 'Use up to 50 unlocked PDFs, 100 MB and 300 pages in total. Local OCR can check the first 10 missed pages. Files and extracted values stay on this device.'],
    ],
  },
  {
    slug: 'pdf-to-excel',
    name: 'PDF Tables to Excel',
    title: 'Batch PDF to Excel – Extract Tables to XLSX Locally',
    category: 'pdf',
    short: 'Extract tables from multiple PDFs and combine matching rows in one Excel workbook.',
    intro: 'Turn statements, invoices and reports into editable Excel tables. Check the source pages and fix cells before you download.',
    keywords: 'pdf to excel xlsx table scanner bank statements extract rows invoices batch spreadsheets reports convert ocr',
    questions: [
      ['Can I reuse a selection?', 'Choose Select area before opening the PDFs. Draw around the table on the preview and save a named template to reuse its relative position on each page. Only the name and coordinates are stored in this browser.'],
      ['Which pages work best?', 'Use tables with at least two aligned rows and two columns. Choose closer spacing for tight columns or wider spacing to keep words together. Wrapped text, merged cells and complex layouts may need manual corrections. Check the list of missed pages before relying on totals.'],
      ['How do I combine pages?', 'Keep the header option on to merge tables with identical nonempty headers in the same order. The workbook uses one header per sheet. Turn off grouping for separate sheets. Source file and page columns help trace each row.'],
      ['What happens to account numbers?', 'Text export preserves the displayed digits. To calculate amounts, choose the decimal format that matches your PDF. Values with leading zeros or more than 15 digits stay as text. Check uncertain values before using them.'],
      ['Can I use scanned documents?', 'Enable local OCR before selecting files. It tries the first 10 pages where no table was found. Review every value. It can miss rows or misread numbers.'],
      ['What are the limits?', 'Use up to 50 unlocked PDFs, 100 MB and 300 pages in total. Export up to 300 tables, 100 columns per table and 200,000 cells. A workbook counts as one batch. The sample is free. Files and extracted text stay in the browser.'],
    ],
  },
  {
    slug: 'split-rename-pdf',
    name: 'Split & Rename PDFs',
    title: 'Batch Split PDF by Text or Page Count and Rename Invoices',
    category: 'pdf',
    short: 'Split documents and name each PDF by invoice number, order number or text.',
    intro: 'Organize invoices and statements. Split by reference or page count, or keep each PDF intact and rename it from its contents.',
    keywords: 'batch split pdf by text invoice file names rename extract pages document separator bank statements purchase order number reference',
    questions: [
      ['How does splitting by reference work?', 'Consecutive pages with the same recognized value stay together within each PDF. A missing or conflicting value starts a new file. Review the page list and use Start a file on this page to split or join pages manually. Every source page is included once.'],
      ['How are names chosen?', 'Select an invoice or order number, the first line or the text after a label like Account ID. Check suggestions against the page preview. Unmatched names fall back to the source file. Repeated names receive a numeric suffix.'],
      ['Can I process scans?', 'Text matching requires selectable text. Split image-only scans by page count and type names manually. No OCR runs.'],
      ['What are the limits?', 'Use up to 50 unsigned, unencrypted PDFs without form fields, 100 MB and 1,000 pages in total. Split copies omit links and bookmarks. Remove other page annotations before splitting. Rename only keeps all original file bytes. Check each PDF before sharing.'],
      ['Where is my data processed?', 'Files and text stay in this browser. The ZIP includes a CSV index of original names, page ranges and output names. The entire archive counts as one export batch.'],
    ],
  },
  {
    slug: 'batch-pdf-watermark',
    name: 'PDF Watermark & Bates Numbering',
    title: 'Batch Watermark PDFs, Add Page Numbers & Bates Stamps',
    category: 'pdf',
    short: 'Stamp multiple PDFs with text, page numbers or a continuous reference number.',
    intro: 'Mark quotes, contracts and records in one batch. Arrange files, preview each page and keep the originals intact.',
    keywords: 'pdf stamp bates numbering watermark bulk confidential draft copy pagination evidence legal documents page numbers contracts proposals batch archive',
    questions: [
      ['How do I number several PDFs in order?', 'Arrange files with the arrows. Choose Bates numbering, a prefix, a starting number and the minimum number of digits. Numbers continue across files unless you choose to restart. Page numbers instead show the current page and total within each file.'],
      ['What do I download?', 'One document produces a PDF. Multiple documents produce a ZIP of separate PDFs and a CSV listing input and output names, page counts and the first and last labels. The entire download counts as one batch.'],
      ['What are the limits?', 'Use up to 50 PDFs, 100 MB and 1,000 pages in total. Choose unsigned, unencrypted files without interactive forms. Check each layout and font in the preview, especially on scanned or rotated pages.'],
      ['Can I use a watermark to conceal private data?', 'No. Marks sit over the original page and can be removed. Text, images and metadata may still be accessible. Only share documents that are already safe for the recipient.'],
      ['Where is my data processed?', 'PDF processing and previews run in your browser. File names, document contents and stamp text stay on this device.'],
    ],
  },
  {
    slug: 'packing-slip-generator',
    name: 'Packing Slip Generator',
    title: 'Bulk Packing Slips & Pick Lists from Shopify, Excel or CSV',
    category: 'commerce',
    short: 'Print a packing slip per order and a combined pick list from one spreadsheet.',
    intro: 'Upload a Shopify order export, CSV or Excel file. Pick products in one pass, then pack each order with a price-free slip.',
    keywords: 'packing slip bulk packing list warehouse picking pick list fulfillment shipping delivery note shopify orders print pdf CSV excel thermal 4x6',
    questions: [
      ['How should I arrange my orders?', 'Use one row per product and repeat the order number on every row. Include quantity and a product name or SKU. Additional rows can leave the shipping details blank. Check the suggested columns before printing.'],
      ['How are quantities counted?', 'The pick list adds quantities for identical SKU, item and variant combinations. Every row counts, including repeated lines. Each packing slip preserves the original lines for that order. No price columns are required.'],
      ['Which orders are skipped?', 'By default, recognized English status fields exclude cancelled, voided, fulfilled, refunded and partial orders, as well as closed lines and Shopify lines marked as not requiring shipping. Check the source for returns, non-shippable items or custom statuses. The file is a snapshot and cannot update your store.'],
      ['What are the limits?', 'Use a CSV or XLSX up to 10 MB, 5,000 rows, 500 orders and 1,200 PDF pages. Choose A4, Letter or 4 × 6 inch paper. Check local fonts for non-Latin text.'],
      ['Where is my data processed?', 'Order details stay in this browser. The template and sample are free. With the same file and settings, downloading the PDF and pick list CSV within 24 hours uses one batch.'],
    ],
  },
  {
    slug: 'address-label-maker',
    name: 'Address Label Maker',
    title: 'Print Address Labels from Excel or CSV – Mail Merge to PDF',
    category: 'commerce',
    short: 'Turn a customer list into printable address labels for sheets or rolls.',
    intro: 'Merge addresses from Excel or CSV into a print-ready PDF. Choose the first unused label and preview every sheet.',
    keywords: 'shipping mailing labels mail merge bulk address stickers avery 5160 8160 5163 8163 L7160 L7163 thermal 4x6 OL875 OL125 print excel csv recipients packing',
    questions: [
      ['Which labels fit?', 'Choose Letter, A4 or thermal stock by code and dimensions. For a partially used sheet, count from the top left, across each row. Print the free alignment sheet at 100% before using label paper.'],
      ['Will postal codes keep leading zeros?', 'CSV values and displayed Excel text keep existing zeros. If the spreadsheet already lost them, fix the source column first. Check the suggested fields, especially when a file contains shipping and billing addresses.'],
      ['What are the limits?', 'Use one CSV or XLSX up to 10 MB and up to 1,000 labels including copies. Empty merged lines are omitted. Check that your device has fonts for the selected language. Labels contain addresses only, without postage or carrier tracking.'],
      ['Where is my data processed?', 'Address lists stay in this browser. The sample, CSV template and blank alignment sheet are free. A PDF with your addresses counts as one batch.'],
    ],
  },
  {
    slug: 'bulk-product-photo-editor',
    name: 'Bulk Product Photo Editor',
    title: 'Bulk Product Photo Editor – Resize, Compress and Watermark',
    category: 'commerce',
    short: 'Resize, compress and rename product photos for multiple listings.',
    intro: 'Prepare listing photos in several sizes at once. Preview crops, add a watermark and download the whole batch.',
    keywords: 'bulk batch resize photos images compress jpeg png webp convert watermark logo thumbnail ecommerce Shopify Etsy eBay Amazon crop square file size KB',

    questions: [
      ['Which files can I use?', 'Choose up to 100 JPG, PNG or WebP files, 12 MB and 16 megapixels each, up to 240 MB in total. The longest side can be 8,192 pixels. Animated inputs produce a still image.'],
      ['How do I keep my product in frame?', 'Fit whole image adds space around the photo. Crop to fill trims the edges. Select each size to check the crop and adjust the position for each photo. Check your marketplace rules before adding text or logos.'],
      ['Can I set a file size limit?', 'Set Max KB per image for JPG or WebP. If compression cannot reach it, reduce the dimensions. The whole export must fit within 120 MB. Multiple sizes in one download count as one batch.'],
      ['Where is my data processed?', 'Images, filenames and watermarks stay in your browser. The example is free to export.'],
    ],
  },
  {
    slug: 'marketplace-fee-calculator',
    category: 'commerce',
    name: 'Marketplace Fee Calculator',
    title: 'Marketplace Fees and Seller Profit Calculator',
    short: 'Estimate selling fees, net payout and profit per order.',
    intro:
      'Use the fees in your seller agreement to estimate how much of each sale you keep after costs.',
    keywords:
      'commission ecommerce sales vendor payment processing store platform transaction ebay etsy amazon seller',
    questions: [
      [
        'How are marketplace fees calculated?',
        'Multiply the buyer payment by the percentage fee and add the flat fee. On a $50 payment with a 10% rate and a $0.30 fixed fee, the platform takes $5.30. The estimated payout is $44.70.',
      ],
      [
        'Does the tool use live seller rates?',
        'Rates are examples. Enter the percentage, processing fees and fixed charge from your agreement. Combine percentage fees only when they apply to the same base.',
      ],
      [
        'How do I include delivery and tax?',
        'Use the amount on which the platform charges its fee. Include fulfillment, product costs and any amounts you must remit in costs. Tiered fees, refunds and minimum charges need a separate adjustment.',
      ],
    ],
  },
  {
    slug: 'etsy-fee-calculator',
    category: 'commerce',
    name: 'Etsy Fee Calculator',
    title: 'Etsy Fee and Profit Calculator with Target Pricing',
    short: 'Estimate listing, transaction, processing and ad fees for Etsy orders.',
    intro:
      'See what you keep after Etsy fees and shipping, or find a price for your target profit.',
    keywords:
      'etsy seller shop fees listing payment offsite ads payout margin revenue marketplace pricing',
    questions: [
      [
        'How are Etsy fees estimated?',
        'Transaction fees apply to item sales, shipping and gift wrap. Payment processing also includes tax collected by the marketplace. Listing charges are per item and the fixed processing charge is per order.',
      ],
      [
        'What should I check?',
        'Use your payment account currency. Check the listing fee conversion, processing rate, local regulatory fees and any discounts. VAT is applied to the fee subtotal before currency conversion charges. Refunds and deposit fees are excluded.',
      ],
      [
        'Can I compare listings?',
        'Download the CSV template, enter one order per row and import it using the same shop settings. Each result includes the fee breakdown and target unit price.',
      ],
    ],
  },
  {
    slug: 'ebay-fee-calculator',
    category: 'commerce',
    name: 'eBay Fee Calculator',
    title: 'eBay US Fee and Profit Calculator by Category',
    short: 'Estimate US seller fees and find a price for your profit goal.',
    intro:
      'Compare US category and store fees, shipping and promotion costs for a single order or a CSV.',
    keywords:
      'ebay seller store fees price profit payout category insertion promoted listing margin return',
    questions: [
      [
        'What does eBay charge fees on?',
        'This estimate includes shipping and marketplace-collected tax in the final value fee base. The percentage tiers apply per item and the order fee applies once.',
      ],
      [
        'Which listings are supported?',
        'For US item sales, choose a category or enter a custom rate. Under Fees, ads and tax, check insertion fees, shipping exceptions, international fees and seller performance. Vehicle sales, real estate and subscriptions are excluded.',
      ],
      [
        'Can I price a catalog?',
        'Use the template to import up to 1,000 orders sharing one fee schedule. The result includes an estimated unit price for your target.',
      ],
    ],
  },
  {
    slug: 'roas-calculator',
    category: 'commerce',
    name: 'ROAS Calculator',
    title: 'ROAS and Break-Even Ad Spend Calculator',
    short: 'Compare ad revenue with spend and find break-even ROAS.',
    intro:
      'Calculate return on ad spend and see whether your margin covers the cost of a campaign.',
    keywords: 'advertising performance ecommerce ads campaign revenue paid marketing return',
    questions: [
      [
        'How do I calculate return on ad spend?',
        'Divide attributed revenue by ad spend. A campaign with $2,000 in sales and $500 in ad costs has a ROAS of 4×. Each dollar of advertising generated four dollars of revenue.',
      ],
      [
        'What is break-even ROAS?',
        'Divide 100 by your contribution margin percentage before ads. At 40% margin, a campaign needs 2.5× ROAS to cover advertising. At zero margin no positive spend can break even.',
      ],
      [
        'Does a high ROAS guarantee a profit?',
        'No. Include variable costs, returns and seller fees in the pre-ad margin. The contribution after ads still needs to cover fixed expenses. Use revenue and spend for the same attribution period.',
      ],
    ],
  },
  {
    slug: "accounts-receivable-aging",
    category: "finance",
    name: "Accounts Receivable Aging",
    title: "Accounts Receivable Aging Report from Excel or CSV",
    short: "Group unpaid balances by customer, currency and days overdue.",
    intro: "Turn an open invoice list into an aging report. Choose a cutoff date to see what is current and what is overdue by 1–30, 31–60, 61–90 or more than 90 days.",
    keywords: "ar debtors aged balances collections invoices dso",
    questions: [
      ["How do I calculate receivables aging?","Use one row per invoice with a customer, invoice number, due date and outstanding balance at the cutoff. An invoice due on the cutoff is current. On the following day it is one day overdue."],
      ["How are partial payments and credits handled?","Use the remaining balance after payments, not the original total. Negative balances appear in Credits and reduce the net balance. Map a currency column to separate currencies. The report cannot reconstruct earlier balances from a current file."],
      ["Which dates and files work?","Use YYYY-MM-DD or choose month-first or day-first dates. Two-digit years mean 2000–2099. Import up to 10,000 records in one CSV or XLSX sheet. Download the customer summary and invoice details together."],
    ],
  },
  {
    slug: "bank-transaction-categorizer",
    category: "finance",
    name: "Bank Transaction Categorizer",
    title: "Categorize Bank Transactions in Excel or CSV",
    short: "Sort income and expenses with editable keyword rules.",
    intro: "Apply your own rules to a bank statement. Review the matching keyword for each transaction and export totals by category and currency to Excel.",
    keywords: "bookkeeping auto expense classification income spending merchant tags cash flow statement transactions",
    questions: [
      ["How do I categorize bank transactions automatically?","Choose the description column and either a signed amount or separate debit and credit columns. Debits are expenses and credits are income. Map currency for mixed statements. No bank connection is needed."],
      ["Which rule wins?","Each line contains a category, an equals sign and comma-separated phrases. The first phrase found in the description wins, ignoring case. Put specific rules first. Unmatched rows remain uncategorized. Review the results before accounting or tax use."],
      ["What can I export?","Up to 10,000 rows from one CSV or XLSX sheet. Use up to 100 phrases. The Excel workbook contains category totals and the transaction list, including unmatched entries and the rule that matched."],
    ],
  },
  {
    slug: "duplicate-payment-finder",
    category: "finance",
    name: "Duplicate Payment Finder",
    title: "Find Duplicate Payments in Excel or CSV",
    short: "Flag repeated payment IDs, invoices and similar payments for review.",
    intro: "Check a payment register for duplicate charges. See the reason for each flag, compare related records and download the review list alongside the full register.",
    keywords: "duplicate payments bills accounts payable double paid supplier audit vendor AP repeated transactions",
    questions: [
      ["What counts as a possible duplicate?","Within one currency the tool flags repeated payment IDs, repeated payee and invoice combinations with the same signed amount, and equal payments to the same payee within the chosen number of days. Set zero for same-day comparisons."],
      ["Does it delete transactions?","No. Recurring payments can look alike. Review the reason and a related record number per rule against your payment records. Export includes both the flagged rows and all checked payments."],
      ["How should I prepare my file?","Use one payment per row with payee, date and nonzero signed amount. Map currency for mixed files. Optional invoice and payment IDs are case-sensitive. Use YYYY-MM-DD or the selected date order. Up to 10,000 data rows per sheet."],
    ],
  },
  {
    slug: 'invoice-reconciliation',
    category: 'finance',
    name: 'Invoice & Payment Reconciliation',
    title: 'Match Payments to Invoices in Excel or CSV',
    short: 'Match payments to invoices and find missing, partial or excess payments.',
    intro: 'Match invoices and payments by invoice number in two Excel or CSV files. Review unpaid balances, refunds and unmatched payments in your browser.',
    keywords: 'accounts receivable reconciliation cash application remittance reconcile bank statement payments invoice matching outstanding balances settlement bookkeeping partial refunds',
    questions: [
      ['How do I reconcile invoices with payments in Excel?', 'Use one row per invoice in the first sheet and one row per payment or refund in the second. Select the invoice number and amount columns on both sides. Match payments and download the Excel report with all balances, exceptions and payment details.'],
      ['How are partial payments and refunds calculated?', 'The balance is the invoice total minus net payments. For a 300.00 invoice, a 250.00 payment and a −10.00 refund leave 60.00 due. A negative balance means an overpayment.'],
      ['What happens to duplicate or missing references?', 'Invoice numbers match exactly after trimming outer spaces. Case and leading zeros matter. Duplicate invoice numbers within one currency stop the comparison. Assign a payment ID column to check for duplicate transactions. Payments without a matching invoice appear separately. Split a single transfer covering multiple invoices into separate allocations first.'],
      ['Can I reconcile different currencies?', 'Map a three-letter currency code in both files to keep currencies separate. Otherwise use one currency for the whole batch. YepMix does not convert currencies or infer matches from amounts or descriptions.'],
      ['What are the file limits?', 'Choose two UTF-8 CSV or XLSX files up to 10 MB each and 10,000 data rows per selected sheet. Use positive invoice totals and nonzero signed payments with up to eight integer digits and two decimal places. Remove currency symbols and thousands separators. Excel uses displayed values. Files stay in this browser.'],
    ],
  },
  {
    slug: 'currency-converter',
    category: 'finance',
    name: 'Currency Converter',
    title: 'Currency Converter with a Custom Exchange Rate',
    short: 'Convert amounts using your bank or supplier’s quoted rate.',
    intro:
      'Enter a quoted exchange rate and a percentage fee to estimate the amount received. Rates are entered manually.',
    keywords: 'exchange forex fx rate dollars euros usd gbp aud cad money conversion overseas',
    questions: [
      [
        'What exchange rate should I use?',
        'Use a current quote from your bank or supplier. Enter how much of the destination currency one source unit buys. A quote of 0.80 GBP for one USD means you enter 0.80 for USD to GBP.',
      ],
      [
        'How is the fee applied?',
        'The tool multiplies the source amount by the exchange rate, then deducts the percentage fee. For 100 USD at 0.80 GBP per USD with a 1% fee, the estimated receipt is 79.20 GBP.',
      ],
      [
        'Does this show live exchange rates?',
        'No. The initial quote is an example. This tool works with negotiated, historic or bank rates. Do not add a spread again if it is already included in the quote.',
      ],
    ],
  },
  {
    slug: 'sales-tax-calculator',
    category: 'finance',
    name: 'Sales Tax Calculator',
    title: 'Sales Tax Calculator for Tax-Inclusive and Pre-Tax Prices',
    short: 'Add sales tax to a price or extract it from a total.',
    intro:
      'Enter a tax rate to calculate the pre-tax price, tax amount and final total in either direction.',
    keywords: 'vat gst reverse tax included exclusive inclusive sales invoice receipt',
    questions: [
      [
        'How do I add sales tax?',
        'Multiply the pre-tax price by the tax rate divided by 100. For a $100 sale at 8.25%, tax is $8.25 and the total is $108.25.',
      ],
      [
        'How do I remove tax from an inclusive price?',
        'Choose Tax included. The calculator divides the total by one plus the rate as a decimal. At 20%, a tax-inclusive price of $120 contains $20 in tax.',
      ],
      [
        'Which tax rate applies?',
        'Enter the rate applicable to the product and destination. This is a single-rate estimate for one amount. It does not check exemptions, compound taxes or local filing rules.',
      ],
    ],
  },
  {
    slug: 'break-even-calculator',
    category: 'finance',
    name: 'Break-Even Calculator',
    title: 'Break-Even Point Calculator in Units and Revenue',
    short: 'Find how many units you need to sell to cover costs.',
    intro:
      'Use fixed costs, selling price and variable cost per unit to find the minimum whole units needed to break even.',
    keywords: 'breakeven profit cost volume accounting planning business target revenue fixed',
    questions: [
      [
        'How do I calculate break-even units?',
        'Divide fixed costs by the selling price minus variable cost per unit. With $1,000 in fixed costs, a $25 price and $10 variable cost, you need 67 sales. The answer rounds up to a whole unit.',
      ],
      [
        'How is revenue at break-even calculated?',
        'Multiply the rounded unit target by the selling price. Selling 67 units at $25 yields $1,675. The extra contribution from rounding can put you slightly above break-even.',
      ],
      [
        'Which costs should I enter?',
        'Use a consistent time period. Rent and subscriptions are typical fixed costs. Product, packaging and per-sale fees are variable costs. The price must exceed variable cost for each sale to help cover fixed costs.',
      ],
    ],
  },
  {
    slug: 'face-redactor',
    category: 'images',
    name: 'Face Redactor',
    title: 'Blur or Cover Faces in Photos Locally',
    short: 'Find faces in photos and cover selected faces or all of them.',
    intro:
      'Detect faces on your device. Tap a face to cover it, or cover all matches across your photos.',
    keywords: 'blur faces photo people privacy pixelate anonymize hide portraits group photos',
    questions: [
      [
        'Can I hide just one person?',
        'Choose Find faces, tap the highlighted faces you want to hide and dismiss the other suggestions. You can also draw rectangles by hand.',
      ],
      [
        'What should I check before sharing?',
        'Review every face, especially profiles and small faces. Blur may leave people recognizable. Use an opaque mask for stronger protection.',
      ],
      [
        'Where does detection run?',
        'Your browser downloads the detector only when needed. Up to ten images are processed locally. No images or face data are sent for analysis.',
      ],
    ],
  },
  {
    slug: 'image-redactor',
    category: 'images',
    name: 'Image Redactor',
    title: 'Image Redactor – Hide Text in Screenshots and Photos',
    short: 'Hide private details in screenshots and photos with opaque masks.',
    intro:
      'Cover sensitive text with a random mosaic, solid black or stripes. Check the result and save a clean PNG without uploading your image.',
    keywords:
      'redact image photo screenshot privacy mosaic pixelate mask censor hide sensitive information text email number AI OCR EXIF GPS metadata IP address API keys 打码 马赛克 图片脱敏',
    questions: [
      [
        'Can AI read the covered text?',
        'Opaque masks replace selected pixels. Soft blur does not provide the same protection. The mosaic is generated independently of your image. Visible clues may still reveal what was hidden. Cover the full text with a margin and review each exported image.',
      ],
      [
        'How do I find sensitive information?',
        'Select a text language and scan for email addresses, phone numbers, long card numbers, IP addresses, API keys and IDs. Choose All text to find other labels. Tap individual highlighted lines or cover them all. Scan again to check the edited pixels. OCR can miss small, rotated or low-contrast text.',
      ],
      [
        'What gets saved?',
        'Each download is a flattened PNG with a neutral file name and no original metadata, including EXIF and GPS. Transparency becomes white. Animated files produce a single still image. Multiple PNGs download together in a ZIP.',
      ],
      [
        'Do my images leave my device?',
        'No. Images and detected text stay in this browser. The first scan downloads OCR software and language data from YepMix. You can redact manually without loading OCR.',
      ],
    ],
  },
  {
    slug: 'csv-editor',
    name: 'CSV Editor',
    title: 'CSV Editor Online',
    short: 'Edit cells, filter rows and clean or combine multiple tables.',
    intro: 'Edit cells, filter rows and clean or combine multiple tables.',
    category: 'data',
    keywords:
      'csv editor search replace sort text split validate duplicates fuzzy aggregate clean data tsv vcard vcf contacts javascript script statistics collections column mapping json parquet kontakten contactos 連絡先',
    questions: [
      [
        'How do I start?',
        'Import files or paste a table. Choose a column, apply an action and check the table. You can undo changes and save reusable steps as a JSON file.',
      ],
      [
        'What are the limits?',
        'Use up to 20 MiB total, 100,000 rows, 100 columns and 2 million cells. Excel sheets support 50,000 rows and 500,000 cells.',
      ],
      [
        'Where is my data processed?',
        'Files and values are processed in this browser. You do not need an account.',
      ],
    ],
  },
  {
    slug: 'csv-diff',
    name: 'Compare CSV Files',
    title: 'Compare CSV Files Online',
    short: 'Match two files by ID and export added, removed and changed values.',
    intro: 'Match two files by ID and export added, removed and changed values.',
    category: 'data',
    keywords: 'diff change report compare csv',
    questions: [
      [
        'How do I start?',
        'Choose the original file first, then the updated file. Map renamed columns and select one or more fields that identify each row. You can also compare entire rows. Filter the results, then copy or download a summary, cell changes or a side-by-side report.',
      ],
      [
        'What are the limits?',
        'Use up to 20 MiB total, 100,000 rows, 100 columns and 2 million cells. Excel sheets support 50,000 rows and 500,000 cells.',
      ],
      [
        'Where is my data processed?',
        'Files and values are processed in this browser. You do not need an account.',
      ],
    ],
  },
  {
    slug: 'json-to-csv',
    name: 'JSON to CSV',
    title: 'JSON to CSV Online',
    short: 'Turn nested JSON or line-delimited records into a spreadsheet.',
    intro: 'Turn nested JSON or line-delimited records into a spreadsheet.',
    category: 'data',
    keywords: 'ndjson jsonl flatten nested converter',
    questions: [
      [
        'How do I start?',
        'Use an array of objects or one object per line. For a nested array, enter its path such as data.items. Dots separate object keys. Arrays inside records remain JSON text.',
      ],
      [
        'What are the limits?',
        'Use up to 20 MiB total, 100,000 rows, 100 columns and 2 million cells. Excel sheets support 50,000 rows and 500,000 cells.',
      ],
      [
        'Where is my data processed?',
        'Files and values are processed in this browser. You do not need an account.',
      ],
    ],
  },
  {
    slug: 'csv-to-sqlite',
    name: 'CSV to SQLite',
    title: 'CSV to SQLite Online',
    short: 'Convert a table into a SQLite database with text columns.',
    intro: 'Convert a table into a SQLite database with text columns.',
    category: 'data',
    keywords: 'db database convert sqlite sql',
    questions: [
      [
        'How do I start?',
        'Choose a file or paste a table and download SQLite. Open the data table in a SQLite reader. Text columns preserve leading zeros.',
      ],
      [
        'What are the limits?',
        'Use up to 20 MiB total, 100,000 rows, 100 columns and 2 million cells. Excel sheets support 50,000 rows and 500,000 cells.',
      ],
      [
        'Where is my data processed?',
        'Files and values are processed in this browser. You do not need an account.',
      ],
    ],
  },
  {
    slug: 'company-name-cleaner',
    name: 'Company Name Cleaner',
    title: 'Company Name Cleaner Online',
    short: 'Remove common legal suffixes and extra spaces from company names.',
    intro: 'Remove common legal suffixes and extra spaces from company names.',
    category: 'data',
    keywords: 'leads company name normalization business contacts inc ltd',
    questions: [
      [
        'How do I start?',
        'Choose the company column, review the new column after applying the action and check names before exporting. Suffix removal is a heuristic.',
      ],
      [
        'What are the limits?',
        'Use up to 20 MiB total, 100,000 rows, 100 columns and 2 million cells. Excel sheets support 50,000 rows and 500,000 cells.',
      ],
      [
        'Where is my data processed?',
        'Files and values are processed in this browser. You do not need an account.',
      ],
    ],
  },
  {
    slug: 'phone-number-extractor',
    name: 'Phone Number Extractor',
    title: 'Phone Number Extractor Online',
    short: 'Find phone numbers in text and format them as international numbers.',
    intro: 'Find phone numbers in text and format them as international numbers.',
    category: 'data',
    keywords: 'phone number contacts extract normalize e164',
    questions: [
      [
        'How do I start?',
        'Choose the text column. For national numbers, enter a two-letter country code such as US. Apply the action to add a column. Formatting does not verify that a line is active.',
      ],
      [
        'What are the limits?',
        'Use up to 20 MiB total, 100,000 rows, 100 columns and 2 million cells. Excel sheets support 50,000 rows and 500,000 cells.',
      ],
      [
        'Where is my data processed?',
        'Files and values are processed in this browser. You do not need an account.',
      ],
    ],
  },
  batchTool("order-profit-report", "commerce", "Order Profit Report", "Deduct refunds, product costs, shipping and fees per order. Compare profit by channel.", "Order|Channel|Sales|Refunds|Product cost|Shipping cost|Fees"),
  batchTool("product-return-rates", "commerce", "Product Return Rates", "Rank SKUs by units returned per unit sold and compute the average refund.", "SKU|Units sold|Returned|Refunds"),
  batchTool("market-basket-analysis", "commerce", "Market Basket Analysis", "Find SKU pairs bought together. Count each pair once per order and compare lift.", "Order|SKU"),
  batchTool("customer-retention-cohorts", "commerce", "Customer Retention Cohorts", "Group by first order month and track monthly buyers through month 24 or the last order.", "Customer|Date"),
  batchTool("rfm-customer-segmentation", "commerce", "RFM Customer Segmentation", "Score recency, order count and spend from 1 to 5 by distinct rank. Use one row per order.", "Customer|Order|Date|Sales"),
  batchTool("coupon-performance", "commerce", "Coupon Performance", "Compare net order value and profit by code using sales before discounts, one row per order.", "Coupon|Order|Sales|Discount|Cost"),
  batchTool("shipping-delay-report", "commerce", "Carrier Delivery Audit", "Compare promised and actual dates, list late orders and rank on-time rates by carrier.", "Order|Carrier|Promised|Delivered"),
  batchTool("campaign-contribution", "commerce", "Campaign Contribution Report", "Group rows by campaign. Compare profit after ad spend, CPA, ROAS and break-even ROAS. Costs exclude ads.", "Campaign|Sales|Cost|Ad spend|Orders"),
  batchTool("marketplace-payout-audit", "finance", "Marketplace Payout Audit", "Repeat the payout total on each settlement line. Compare it once with sales less refunds and fees.", "Settlement|Order|Sales|Refunds|Fees|Payout"),
  batchTool("shipping-cost-recovery", "commerce", "Shipping Cost Recovery", "Compare shipping paid by buyers with carrier costs by zone and measure the subsidy per order.", "Order|Zone|Shipping paid|Shipping cost"),
  batchTool("warehouse-pick-list", "commerce", "Warehouse Pick List", "Combine order lines by bin and SKU, then sort the picking route by bin code. Keep order references.", "Order|Bin|SKU|Quantity"),
  batchTool("bundle-component-demand", "commerce", "Bundle Component Demand", "Repeat the bundle order count per component. Multiply by units per kit and consolidate shared parts.", "Bundle|Component|Orders|Per bundle"),
  batchTool("stock-count-variance", "commerce", "Stock Count Variance", "Value stock count discrepancies per SKU. Separate shortages from surpluses by warehouse.", "Warehouse|SKU|Book stock|Counted|Unit cost"),
  batchTool("stock-transfer-planner", "commerce", "Stock Transfer Planner", "Move surplus stock to the largest SKU deficits first. Show gaps left against targets. Ignores distance.", "SKU|Warehouse|On hand|Target stock"),
  batchTool("weighted-stock-valuation", "finance", "Weighted Stock Valuation", "Include opening stock as a receipt. Repeat closing units on every SKU line. Weight costs by units received.", "SKU|Quantity|Unit cost|On hand"),
  batchTool("slow-moving-stock", "commerce", "Slow-Moving Stock", "Flag stock at or beyond each SKU’s no-sale day limit and total the cost tied up.", "SKU|On hand|Unit cost|Last sale|As of|Days"),
  batchTool("fefo-batch-allocation", "commerce", "FEFO Lot Allocation", "Repeat demand per SKU. Allocate the earliest expiry first, excluding lots expiring on or before the report date.", "SKU|Lot|Expiry|On hand|Demand|As of"),
  batchTool("inventory-roi-report", "finance", "Inventory ROI & Turnover", "Divide gross profit and cost of goods sold by mean opening and closing inventory at cost, per category.", "Category|Sales|Cost|Opening stock|Closing stock"),
  batchTool("supplier-otif-report", "pricing", "Supplier OTIF Scorecard", "One row per delivered order. Count complete orders received by the promised date and cap excess units.", "Supplier|Order|Ordered|Received|Promised|Delivered"),
  batchTool("open-purchase-orders", "pricing", "Open Purchase Orders", "Deduct cumulative receipts on each PO line. Total outstanding units and committed spend by supplier.", "Order|Supplier|SKU|Ordered|Received|Unit cost"),
  batchTool("three-way-invoice-match", "finance", "Three-Way Invoice Match", "One PO and SKU per row. Compare billed cost with the smaller of ordered and received units at PO price.", "Order|SKU|Ordered|Received|Billed|Unit price|Billed price"),
  batchTool("supplier-quote-comparison", "pricing", "Supplier Quote Comparison", "Use equal demand per SKU. Rank bids by total cost including minimums, full cases and freight.", "SKU|Supplier|Demand|Unit price|Minimum order|Case size|Shipping cost"),
  batchTool("landed-cost-allocation", "pricing", "Landed Cost Allocation", "Repeat shipment freight and duty totals on each line. Allocate by goods value and calculate unit costs.", "Shipment|SKU|Quantity|Goods|Freight|Duty"),
  batchTool("purchase-price-variance", "pricing", "Purchase Price Variance", "Multiply actual minus standard unit price by quantity. Total overspend or savings by supplier.", "Supplier|SKU|Quantity|Standard|Actual"),
  batchTool("volume-price-breaks", "pricing", "Volume Price Breaks", "Use one row per all-unit price tier. Check whether ordering extra to reach a tier lowers total spend.", "SKU|Demand|Threshold|Unit price"),
  batchTool("catalog-price-update", "pricing", "Catalog Price Update", "Apply the increase, then discount, then a floor per SKU. Export a two-column price list and audit trail.", "SKU|Category|Price|Increase|Discount rate|Floor"),
  batchTool("price-waterfall", "pricing", "Price Waterfall", "From list price per unit deduct line totals for discounts, rebates and freight. Compare realized prices by customer.", "Customer|SKU|Quantity|List price|Discount|Rebate|Freight"),
  batchTool("minimum-selling-prices", "pricing", "Minimum Selling Prices", "Find prices below target margin after fixed and percentage fees. Round required prices up to the cent.", "SKU|Unit cost|Fixed fee|Rate %|Target margin|Price"),
  batchTool("supplier-spend-concentration", "pricing", "Supplier Spend Concentration", "Rank suppliers by spend within each category and calculate concentration as the sum of squared percentage shares (HHI).", "Category|Supplier|Amount"),
  batchTool("price-benchmark", "pricing", "Competitor Price Index", "Import one offer per seller and SKU. Compare your price with the median offer indexed to 100.", "SKU|Price|Seller|Offer price"),
  batchTool("budget-vs-actual", "finance", "Budget vs Actual", "Use one row per department and category. Check utilization and list overruns first.", "Department|Category|Budget|Spent"),
  batchTool("monthly-profit-loss", "finance", "Monthly Profit and Loss", "Group dated net sales, cost of goods and operating expenses by month. Enter costs as positive amounts.", "Date|Net sales|Product cost|Expenses"),
  batchTool("cash-flow-forecast", "finance", "Cash Flow Forecast", "Repeat one starting balance throughout. Sort planned cash flows by date and flag negative closing balances.", "Date|Inflow|Outflow|Opening balance"),
  batchTool("vendor-payment-calendar", "finance", "Supplier Payment Calendar", "Use one report date. Group unpaid bills by supplier into overdue, due in 0–7 days, 8–30 days and later.", "Supplier|Invoice|Due date|Balance due|As of"),
  batchTool("early-payment-discounts", "finance", "Early Payment Discounts", "Compare available savings and simple annualized returns (365 days) from paying on the discount date.", "Invoice|Amount|Discount rate|Discount date|Due date|As of"),
  batchTool("sales-tax-audit", "finance", "Sales Tax Audit", "Apply your supplied rate to each tax-exclusive amount, round per line and compare with collected tax by zone.", "Reference|Zone|Taxable|Tax rate|Collected"),
  batchTool("journal-balance-check", "finance", "Journal Balance Check", "Find unbalanced entries by reference and total debits and credits by account. Enter zero on the unused side.", "Reference|Account|Debit|Credit"),
  batchTool("depreciation-schedule", "finance", "Straight-Line Depreciation", "Use useful life and elapsed whole months to calculate carrying value and next month’s expense above residual value.", "Asset|Cost|Residual|Months|Elapsed"),
  batchTool("revenue-recognition-schedule", "finance", "Contract Revenue Schedule", "Spread each contract across months by calendar days including both endpoints. Up to 3,661 days per contract.", "Contract|Start date|End date|Amount"),
  batchTool("loan-amortization-schedule", "finance", "Loan Amortization Schedules", "Fixed monthly payments at annual rate divided by 12. Adjust the last payment. Up to 600 months each and 50,000 total.", "Reference|Principal|Annual rate|Term"),
  batchTool("shared-expense-allocation", "finance", "Shared Expense Allocation", "Repeat the total per reference. Split costs by whole weights and distribute spare cents to the largest remainders.", "Reference|Department|Amount|Weight"),
  batchTool("timesheet-cost-report", "finance", "Timesheet Cost Report", "Subtract break minutes per shift and apply the hourly rate. Summarize by employee and project without overtime premiums.", "Employee|Project|Date|Minutes|Break minutes|Hourly rate"),
  batchTool("pivot-table-builder", "data", "Pivot Table Builder", "Sum amounts by group and category. Turn up to 98 categories into columns with totals.", "Group|Category|Amount"),
  batchTool("unpivot-spreadsheet", "data", "Unpivot a Spreadsheet", "Select an ID column. Turn all other columns into field and value rows, retaining blanks. Up to 50,000 output rows.", "ID|…"),
  batchTool("missing-invoice-numbers", "data", "Missing Invoice Numbers", "Find internal gaps and duplicate numbers per series. Enter numeric suffixes separately from prefixes.", "Series|Sequence"),
  batchTool("conflicting-records", "data", "Conflicting Records Finder", "Find conflicting values per ID and field with counts and first record numbers. Separate clean entries.", "ID|Field|Value"),
  batchTool("email-list-audit", "data", "Email List Audit", "Check common ASCII addresses and separate case-insensitive duplicates. No mailbox or delivery check.", "Email"),
  batchTool("gtin-check-digit-audit", "data", "GTIN Check Digit Audit", "Check 8, 12, 13 and 14 digit GTINs. Show candidate check digits without verifying registration. Keep leading zeros.", "SKU|GTIN"),
  batchTool("flatten-category-hierarchy", "data", "Flatten Category Trees", "Leave root parents blank. Build paths from IDs and flag cycles, missing parents and paths over 100 levels.", "ID|Parent|Name"),
  batchTool("spreadsheet-completeness", "data", "Spreadsheet Completeness Audit", "Select an ID and profile every other column for blanks and distinct values. Locate up to 50,000 gaps by record.", "ID|…"),
  batchTool("pseudonymize-spreadsheet", "data", "Replace IDs with Pseudonyms", "Replace one ID column with sequential codes within this file. Other columns stay readable. Review them before sharing.", "ID|…"),
] as const satisfies readonly Definition[]
export type Slug = (typeof english)[number]['slug']
export type Tool = Definition & PickCategory<(typeof english)[number]>
type PickCategory<T extends Definition> = T extends Definition
  ? Pick<T, 'slug' | 'category'> & (T extends {batch:boolean} ? {batch:true} : {batch?:never})
  : never
export const tools: Tool[] = english.map((item) => {
  if ('batch' in item) return item
  const local = translated(item.slug)
  if (!local) return item
  const limited =
    ['inventory-reorder-calculator','abc-inventory-analysis','accounts-receivable-aging','bank-transaction-categorizer','duplicate-payment-finder','invoice-reconciliation'].includes(item.slug) || item.category === 'pdf' || item.category === 'images' || item.category === 'data' || item.slug === 'sku-generator' || item.slug === 'bulk-product-photo-editor' || item.slug === 'address-label-maker' || item.slug === 'packing-slip-generator'
  return {
    ...item,
    name: local.name,
    short: local.short,
    title: local.name,
    keywords: item.keywords + ' ' + item.name,
    intro: local.short + ' ' + local.how,
    questions: [
      [tr(limited ? 'What are the limits?' : 'Can I try an example?'), local.example],
      [
        tr('Where is my data processed?'),
        tr('Files and values are processed in this browser. You do not need an account.'),
      ],
      [
        tr('Pricing'),
        batchPricing(item.slug) || tr('Free to use.') + ' ' + tr('No sign-up or subscription.'),
      ],
    ],
  }
})
export const domain = 'https://yepmix.com'
export const tagline = tr('Work with PDF, Excel and CSV files, edit images and calculate selling costs in your browser.')
export function toolAt(path: string) {
  return tools.find((t) => path === '/' + t.slug)
}
