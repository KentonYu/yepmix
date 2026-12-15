export const categories = {
  data: 'Data & Spreadsheets',
  pricing: 'Purchasing & Pricing',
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
export const tools = [
  {
    slug: 'split-csv-by-column',
    name: 'Split CSV by Column',
    category: 'data',
    short: 'Create a separate CSV for each unique value in a column.',
    title: 'Split CSV by Column Value Online',
    intro:
      'Split orders by store, supplier or customer. Check each group and download one ZIP with a CSV for each unique value.',
    keywords: 'divide export files zip sales reports',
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
        'Use UTF-8 CSV with unique headers and a comma, semicolon or tab delimiter. The limits are 10 MiB, 100,000 rows, 100 columns, 2 million cells and 200 groups. Download up to three groups for free. Larger batches are preview-only.',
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
        'Only the first worksheet is compared. Use a header row and up to 50,000 data rows, 100 columns and 500,000 cells per sheet. The combined file limit is 10 MiB. Formatting is ignored. Formulas are not recalculated. Save copies as values first to avoid stale or empty results. Dates are represented as ISO text.',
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
        'All data rows are retained, including duplicates. Completely empty lines are skipped. Quoted text and leading zeros are preserved. Import identifier columns as Text in Excel.',
      ],
      [
        'What can I merge?',
        'Choose 2–20 UTF-8 files with headers. Comma, tab and semicolon delimiters are detected separately. The combined limits are 10 MiB, 100,000 rows and 2 million data cells, with up to 100 columns.',
      ],
    ],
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
      'Compare two offers by dividing each pack price by its quantity. Use the same unit for both packs.',
    keywords: 'cheaper compare pack bulk supplier per cost',
    questions: [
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
] as const satisfies readonly Definition[]
export type Tool = (typeof tools)[number]
export type Slug = Tool['slug']
export const domain = 'https://yepmix.com'
export const tagline = 'Practical tools for everyday business tasks.'
export function toolAt(path: string) {
  return tools.find((t) => path === '/' + t.slug)
}
