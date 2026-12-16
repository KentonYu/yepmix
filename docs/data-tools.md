# Spreadsheet feature coverage

This is a working inventory of publicly documented functions. Status refers to the source tree. A local implementation does not imply production deployment. Paid or private dashboards have not been audited. The current scope covers workflows that can run locally in a browser. Cloud destinations, hosted jobs, webhooks, account sync, external research and provider APIs are deferred. They are retained below for reference and do not count toward local acceptance. YepMix pricing and free allowances apply throughout.

See the [browser workflows and acceptance checks](local-parity.md) for the current release.

## Split CSV

Compared with [split settings](https://www.splitcsv.com/options.html), [transforms](https://www.splitcsv.com/enhance.html), [delivery](https://www.splitcsv.com/output.html), [pricing](https://www.splitcsv.com/pricing.html) and [integrations](https://www.splitcsv.com/developers/).

| Workflow | YepMix entry point and check | Remaining differences |
| --- | --- | --- |
| Read a local file or paste a table | Open Advanced in /split-csv-by-column or /split-excel-by-column. Select a delimiter, encoding and worksheet. | Google Drive and Sheets import, cloud file pickers |
| Header handling | For delimited text and spreadsheets, skip records, then use 0 for generated names, 1 for a header, or more for a prefix and a final unique header row. CSV and Excel exports repeat these when enabled. | Multiple prefix records are not retained through a multi-file union |
| Split by count, size or field | Preview files and verify the counts. Row mode counts records. Line mode counts physical data lines and keeps each quoted record intact. Byte mode includes UTF-8 BOM, headers, quoting, formula protection and CRLF. Count mode distributes remainders across the first files. | Quick splits and binary exports have a 200-file limit. Advanced text outputs (CSV, JSON, JSONL and SQL) support 25,000 files. A record larger than the byte limit is rejected. A multiline record may exceed a line target. |
| Convert without splitting | No split produces a direct download. Split results download as a ZIP with a configurable prefix. | Cloud destinations, per-file callbacks, resumable jobs and notifications |
| Convert to table formats | CSV or common delimiters, XLSX, JSON array, JSONL, flat Parquet, SQLite database and SQL INSERT for a pre-existing table named data. Text output keeps identifiers. | The SQLite path has round-trip tests. MySQL, PostgreSQL and SQL Server scripts still need live database testing. No preservation of original workbook formatting. |
| Text to columns | In /csv-editor or Advanced select Split into columns. Combine tabs, commas, semicolons, spaces and a custom literal. Merge adjacent delimiters, set a fixed width to keep excess text in the last part, and select which parts to append. Split into rows supports the same separators. | The 100-column table limit includes source columns. For fixed widths, missing parts are empty. The inline example shows up to eight outputs for a source cell up to 4,096 UTF-16 code units. |
| Text expressions | Choose Extract text. Use LEFT(value, 3), RIGHT(value, 3) or MID(value, 2, 3). Each adds a new column. The browser test exercises previews, undo, recipe replay and CSV export. | MID uses a 1-based start. All three count Unicode code points. The parser accepts these three forms only. |
| Column cleanup | Use editor actions for removal, movement, renaming, joining and literal replacement. Transform can flag email syntax, required fields, numbers and ISO dates. | Validation actions are separate from the Transform flags. |
| Data validation | In /csv-editor or Advanced, choose Data validation. Check integers, decimal numbers, dates, times, local date-times, allowed lists and text lengths. Compare one value or a range, optionally skipping blanks. | One column per rule. Date and time inputs use ISO date order and a 24-hour clock. Text length counts Unicode code points. |
| Handling failures | Choose Report only, Clear value, Replace value or Remove row. Preview changes shows counts and up to five affected values before applying. Each rule contributes to validationfailures.csv and has a separate download when multiple rules exist. | Reports are separate from the file export and stay local. The combined report limit is 100 MiB. Reports are lost on reset, tab closure or undo of their rule. |
| Scale | Import up to 20 files and 20 MiB total. Tables support 100 columns, 100,000 rows and 2 million cells. Excel has separate sheet limits. | Editing and format conversion have smaller limits than splitting. Resuming an interrupted local job after closing the tab remains open. |
| Large CSV | In /split-csv-by-column choose Large CSV. Quick redirects files over 10 MiB here. A local worker reads 4 MiB at a time. Split by records, physical lines, bytes or balanced file count into up to 10,000 parts. Check the byte limit including repeated headers and line endings. | One UTF-8 source, 16 GiB each for the input and the combined file contents. Available browser storage, memory and ZIP64 support may limit downloads sooner. Output is an uncompressed ZIP preserving source bytes, with no delimiter conversion. |
| Large CSV by column | Select Split by column and a named column or a 1-based index. Preview counts and sizes, page through names, search and download. The ZIP contains all groups regardless of search. | 25,000 distinct values, 4 KiB per grouping value and 12 million consecutive runs. Rows must contain the selected column. Exact matching includes empty values, whitespace and case. Multiple values can sanitize to the same name, so a distinct numeric prefix is always used. |
| Integration and retention | Computation runs on the device. Downloads stay on the device. Saving in CSV Editor is optional. | Public job API, configurable retention for hosted jobs, webhooks, Zapier and cloud storage. Existing Creem callbacks are only for billing. |

## Datablist

Compared with [CSV editor](https://www.datablist.com/csv-editor), [data editor](https://www.datablist.com/data-editor), [duplicate resolution](https://www.datablist.com/features/duplicates-remover), [tools](https://www.datablist.com/tools), [automation](https://www.datablist.com/features/workflow-automation) and [AI editing](https://www.datablist.com/features/ai-editing).

| Workflow | YepMix entry point and check | Remaining differences |
| --- | --- | --- |
| File editing and cleanup | /csv-editor accepts multiple files, aligns columns and optionally records the source file. Search, edit a cell, add or delete rows, sort or filter, undo and redo. View column statistics or group counts. | Save collection stores an explicit local snapshot. Multiple saved views, team sharing and cloud sync are separate. |
| Data types and constraints | Manage columns suggests types from 100 rows and checks all rows on request. Save type enforcement and one unique column. Convert values handles numbers, dates, timestamps, checkboxes and text formatting. | Review columns before import is opt-in. Quick import keeps original text. Existing duplicates must be resolved before enabling uniqueness. Record dates can use a mapped creation date. |
| Column settings | Manage columns adds, removes, renames, reorders, hides, resizes and describes fields. The grid supports link shortcuts, multiline text, calendar inputs and checkboxes. Export visible columns only omits hidden fields. | Save steps to reuse a schema. Clone a saved collection without rows to reuse its schema. API keys and remote property settings are deferred. |
| Records and checked selections | Open a record from the row number or create one with New record. Check rows by dragging, Shift-clicking or selecting all matches. Copy visible cells, edit, export CSV or Excel, merge or delete checked rows. | The editor also supports vCard. Copy or move checked rows to a saved table. Moving requires a saved source. |
| Merge selected records | Choose a primary record, review conflicting cells, override individual fields and choose whether to retain secondary rows. | One primary row per operation. For aggregation use Duplicate review. |
| Paste rows and keyboard | Paste tab-separated cells with optional headers into existing or new columns. Expand Keyboard shortcuts below the table to see navigation and editing keys. | Rectangular selection and cell replacement work within one visible page. Use Commands or Ctrl/Cmd + K to search actions. N creates an empty collection. |
| Bulk editing | In /csv-editor or Advanced choose Bulk edit. Target selected, filtered, searched or all rows. Change text or case, use a column template, perform arithmetic, truncate, add prefixes and suffixes, strip symbols, normalize whitespace, convert HTML to text or clear a column. | Templates use double braces. Bulk actions use row selection. Paste cells operates on a rectangle. |
| [Local JavaScript](https://www.datablist.com/docs/run-javascript) | CSV Editor → Run JavaScript. Preview up to five rows, run on the selection or view, inspect logs, undo or save a tested script in this browser. | No remote calls, cloud library or browser APIs. |
| Find and replace | Select one, several or all columns, set case sensitivity, whole words, accent handling or a JavaScript regular expression. Preview counts and sample changes before replacing. | The replacement template supports numbered and named captures, the complete match and escaped dollars. Literal mode leaves dollar signs untouched. |
| Filters and ordering | Filter supports AND/OR groups, text and list tests, regular expressions, decimals, ISO dates and relative cutoffs. Show matches is a view. Header sort cycles through ascending, descending and original order. /csv-editor exports all matches separately. | One level of groups and a single view sort. Advanced splitters use Filter → Apply before regular output. Record dates are read-only and do not change with view order. |
| Named filters | Save, rename, update or delete conditions. Download and load local filter JSON. Full-text search and row selection stay separate. | Named filters can be saved with the collection or exported to JSON. Sharing and sync are deferred. |
| Update from another file | /csv-editor → choose two files → Update from file. Map unique keys and fields, fill blanks, overwrite with nonblank values, skip existing records and optionally append new ones. Download issues or before/after changes and replay steps. | Two local files, one worksheet per file. Duplicate or empty keys must be resolved first. No automatic first-match decision. Save the output explicitly to keep it. |
| Diff and merge | /csv-diff maps renamed columns and compares composite keys or whole rows. Review side-by-side values and export filtered reports. See /merge-csv-files, /excel-lookup-merge and /compare-excel-files for related flows. | Read-only comparison. Edit the report separately or use Match across files for manual merges and change logs. |
| Duplicate detection | In /csv-editor select Duplicates → Review and merge. Choose one or several fields, or All columns. Exact, Levenshtein and Jaro-Winkler support optional case and whitespace normalization, blank skipping and transitive groups. Simple label, filter and keep actions remain available. | The simple ±1 and ±2 shortcuts still compare with first representatives. |
| Per-column duplicate matching | Choose Matching → Per column. Mix exact text, smart text, company, phone, email, website, decimal, date-time, checkbox, Double Metaphone and edit-distance methods. Inspect the method and enabled settings in Why matched. | Levenshtein and Jaro-Winkler support a separate minimum on each key before the shared inclusion and automatic processing thresholds. Phonetic results and company suffix lists can differ from Datablist. |
| Multiple values | Turn on Multiple values for a supported column. Each semicolon-separated token is processed independently. One shared token matches that field. A shared token in just one of several columns does not satisfy a strict compound match. | Commas and line breaks are not separators. Limits are 128 tokens per cell, 500,000 key combinations and a 50 million UTF-16 unit estimate for the index. |
| Duplicate review | Preview groups without changing rows. View confidence and links, separate review from automatic processing, search, sort by risk, size or row order, confirm matches, skip groups and exclude members. Export groups before applying changes. | Search covers every member value. Excluding a member recomputes the group and resets that group's manual choices. |
| Match across files | Select 2–20 files together in /csv-editor → Match across files. Map one or more keys across schemas, select per-column rules, and inspect only groups that span files. Review, confirm, skip or exclude records. | File and row IDs are local to this import. One sheet per workbook. Changing the selected sheet or switching modes clears the comparison. |
| Match results | Choose a source to download matched, review, unmatched and pair CSVs. Detailed groups includes every source. Direct candidate scores are distinct from group confidence. | CSV only. Large many-to-many downloads have output and comparison limits. Search limits the preview only. |
| Overlap removal and manual merges | Clean copies can remove matches from one file or keep matches only in that file. Merge here lets you select and edit a destination record in any member file. Prepare copies exposes each file and change log. | Only mapped keys participate in matching. Manual edits use columns already present in the destination. No persistent collection IDs, stored cross-file recipes or automatic schema changes. |
| Conflict resolution | Select the destination automatically or manually. Merge complementary fields and choose per-field or per-group values. Apply only ready groups and export the latest change log. Undo and redo restore prior states. | Chronological rules use a user-supplied date column. No file creation or update times are inferred. Direct row editing takes place in the main editor. |
| Data workflows | Save and replay up to 100 steps locally against matching headers. Open Changes to undo or redo independent edits within the current session. | Triggers, scheduling, background execution, retries, branching, persistent history and external destinations |
| Conversion | /json-to-csv handles a nested object array, JSONL and dotted paths. /csv-to-sqlite builds a local database. | Nested Parquet and custom schema mapping |
| Local enrichment | /company-name-cleaner removes common suffixes. /phone-number-extractor parses numbers from user-provided text with optional country codes. Other transforms extract links, emails, email names and domains from known values. | Heuristic parsing cannot verify deliverability, find unseen contact information or research companies. |
| AI and data providers | No network calls for file processing. | Provider-backed research, extraction, classification, personalization, translation, job and lead discovery, CRM and enrichment APIs need independent integrations and verification. |

## Merge, split and extract text

Compare [Merge Properties](https://www.datablist.com/docs/merge-text-properties), [Split Property](https://www.datablist.com/docs/split-text-properties) and [Extract](https://www.datablist.com/docs/extract-data). Open /csv-editor or Advanced in either splitter. These actions first use checked rows, then the current search or filter, then all rows. Preview shows up to five rows and the first 256 code units per cell. Applying the change includes all rows in scope. Other rows keep existing values and get blanks for newly created columns.

- **Join columns** starts with the selected column. Add, reorder or remove additional sources. Missing and whitespace-only values are skipped. Repeated nonempty strings can be deduplicated. Choose a built-in or custom delimiter. Preview, name the new column and apply. Earlier two-column recipes keep their original behavior.
- **Split into columns → Map split columns** accepts up to 12 literal delimiters of up to 64 characters each. Longer matches take precedence. Inspect the part counts and map each position to a new or existing column, or skip it. One column per distinct term aligns each trimmed, case-sensitive term across rows. Repeated terms in one cell fill that column once. The entire scope is scanned. Limits are 10,000 parts per cell, 100 output keys, 4,096 UTF-16 units per key and two million parts overall. The resulting table must fit normal editor bounds. Recipes remember term names and reject a different set of terms.
- **Extract data** handles comma-joined email addresses, web and FTP links, mentions and hashtags. For a single email, Email domain preserves subdomains. For a single URL, Website domain uses the registrable domain. These are local pattern matches without verification. Review punctuation in URLs and note that mentions use letters, digits and underscores. Spreadsheet-safe CSV downloads prefix leading @ with an apostrophe.
- Writing to an existing column requires an explicit destination. Source columns are preserved. Empty results do not replace prior values. Existing constraints still apply. Run node --test tests/text-columns.test.mjs and node tests/text-columns-browser.mjs with the built app on port 4173 for scope, mapping, downloads, undo, replay, localization and narrow-screen checks.

## Creation and modification dates

Reference [Datablist built-in properties](https://www.datablist.com/docs/properties). In /csv-editor select Review columns before import. Under Created at choose an ISO date or date-time field. Check the import issues before continuing. Blank or invalid dates use the import time and invalid values can be excluded with Skip rows with invalid values. Without an explicit mapping both dates start at import. The dates come from the device clock or the selected field, never from the file system.

Choose Record dates to show the two read-only UTC columns or open a row by number. The original date column is still editable. Changing it after import does not overwrite the built-in date. In Export choose Include record dates (UTC) to append Created At and Updated At with unique headers. Existing downloads omit these fields by default. vCard has separate field mapping.

Edit a cell or apply a bulk change. The last modification date changes only for affected records. Undo and redo replay the original times. Column organization, filters and sorts retain the timestamps. A split inherits the parent creation date, aggregate rows are new, and merges retain the primary record's creation date. Saved collections and moves retain both dates. Copies to another table are new records. The local clock and imported values are user-controlled.

Run `node --test tests/dates.test.mjs` and `node tests/dates-browser.mjs` with the built site on port 4173. Inspect timezone offsets, invalid dates, no-op bulk changes, sorting, record details, undo, redo, reload, transfers and downloaded CSV values in all five languages.

## Copy and move records

Reference [Datablist move items](https://www.datablist.com/docs/move-items). In /csv-editor save a destination with a unique ID and a Full column. Import another table with ID and Person, then save it as a separate collection. Check rows, open Copy or move, choose the destination, map Person to Full and preview. Copies can skip fields. Moves require a saved, unchanged source and one distinct destination for each column, including hidden columns. The preview lists up to six conflicts and the first three transferable rows. Download issues for every conflicting record.

Try an ID that is already in the destination, a repeated ID in the selection and an invalid value in a type-enforced column. Conflicting records stay in the source. Either adjust the selection or explicitly skip conflicts to proceed. Empty unique fields follow the editor's existing uniqueness checks. No values are merged automatically. Transfers use one IndexedDB transaction with version checks. A move saves both collections and starts a new edit history. Use Open destination and verify the CSV, then reopen the source after refreshing. Large transfers are subject to table size, report size and browser storage limits.

Run `node --test tests/transfer.test.mjs` and `node tests/transfer-browser.mjs` with the built site on port 4173. Verify mapped values, missing mappings, hidden fields, numeric equivalents, issue downloads, both collections after reload, and partial copies in five languages.

## Editor commands

Reference [Datablist keyboard shortcuts](https://www.datablist.com/docs/keyboard-shortcuts). In /csv-editor choose Commands or press Ctrl/Cmd + K. Type a translated command name. Exact and prefix matches appear first. Use arrows and Enter to run the command, or Escape to close. N opens New collection. Shortcuts ignore text entry, active dropdowns and dialogs. Commands are available at the start and in an open table. The list reflects available undo and redo actions. Operations that need settings such as Filter open their controls for review. No remote enrichment is included.

With the built site on port 4173 run `node tests/commands-browser.mjs`. Create an empty table, add rows via Commands, undo, redo, save, and run Filter in all five languages. Verify the downloaded matches and that typing N in text and search fields leaves the table in place.

## Local collections

Reference [Datablist collections](https://www.datablist.com/docs/collections). In /csv-editor click New collection, name the table and its first field, then create records or paste rows. Use Manage columns to change the schema. New and imported tables stay in memory until Save collection. This stores a snapshot in IndexedDB with every row and field, including filtered-out rows and hidden columns, field settings and named filters. Active view state, file prefixes, validation reports, change logs and undo history are excluded. Edit and update again to save newer changes. No cloud sync or background writes.

Refresh, open Saved collections, search by name or folder and choose a table. Clone it with or without rows and saved filters. Type a slash-separated path in Rename or move to organize by folder. Folders are derived from paths and disappear when empty. Select individual collections or a folder with descendants for bulk deletion. Review the listed names, acknowledge the warning and confirm permanent deletion. A stale update, rename, clone or deletion fails if another tab changed the saved version. Save a copy to preserve unsaved work. Browser storage limits, clearing site data and profile access apply. Download a backup for long-term use.

Run `node --test tests/local.test.mjs` and `node tests/local-browser.mjs` with the build on port 4173. The browser suite checks opt-in behavior, refresh, two-tab conflicts, cloning, saved filters, folder deletion, cancellation and real CSV downloads in all five languages.

## Undo an independent change

Reference [Datablist undo and redo](https://www.datablist.com/docs/undo-redo). In /csv-editor edit the contact in row 1, then the city in that row. Open Changes. Undo the contact edit, download and check that the saved file retains the new city. Redo the contact edit, then change it again. The earlier contact edit is now locked until you undo the overlapping change. Changes lists the latest ten actions by local time, with the option to show all steps in this session. Selecting an action more than five minutes old asks for confirmation. Standard undo and redo use the current action stack. A new edit clears the redo list.

Edits to different cells, nonoverlapping pasted ranges, separate record edits and independent column widths can be reversed individually. Editing a record covers every field in its row. Schema changes, row additions and removals, bulk operations and merges are kept in order. A replay that breaks a unique key or type rule fails before replacing the table. Times are assigned locally when a step is applied or a recipe is loaded. They are excluded from downloaded steps. Reimporting or closing the tab clears the session history.

Run `node --test tests/history.test.mjs` and `node tests/history-browser.mjs` with the built site on port 4173. Verify dates, locked changes, replay, keyboard shortcuts, branching after undo, the ten-action cutoff and downloaded CSV contents in five locales.

## Select and replace cells

Reference [Datablist keyboard shortcuts](https://www.datablist.com/docs/keyboard-shortcuts). In /csv-editor drag from one cell to another or choose Select cells and tap two opposite corners. With a focused cell use Shift + Left or Right to start a rectangle, then Shift + arrows to extend it. Without a cell range, Shift + Up or Down still selects whole records. Escape clears a rectangle. The range toolbar shows height × width.

With focus inside the grid, Ctrl/Cmd + C copies the rectangle as quoted tab-separated text in view order. Hidden fields and columns outside the rectangle are excluded. The range takes priority over checked rows. The separate Copy visible cells button still uses checked rows. Paste a single value to fill the rectangle or a matching matrix to replace it. A single starting cell accepts a larger rectangle within the same page. The Paste cells button also accepts text directly. Outside a range, multi-cell paste still opens the append form. The visible page has at most 25 rows. Oversized or malformed input and violations of enforced types or uniqueness leave the table unchanged. Undo reverses a paste as one action. Manual cell edits stay out of saved recipes.

Run `node --test tests/cells.test.mjs` and `node tests/cells-browser.mjs` against the built site on port 4173. The tests cover quoted tabs and newlines, empty cells, reverse selection, sorted rows, hidden columns, conflict handling, direct clipboard use, checked rows, narrow screens and file downloads.

## Map columns before importing

Reference [Datablist import](https://www.datablist.com/docs/import-data). In /csv-editor enable Review columns before import or select Map columns after opening multiple files. Import settings also returns to the originals after quick import. It asks before discarding edits. CSV, TSV, pasted data and other supported formats use the same mapper. XLSX, XLS, XLSB, XLSM and ODS use stored cell values and one selected worksheet per file. A sheet change resets mappings. No macros or formulas run.

Try a file with Order ID, Price and Active and another with order_id, Cost and active. Choose the second file and map Cost to Price. Exact names match first. Only unambiguous matches ignore punctuation, spaces and case. Names and types apply to all sources sharing that column. Choose New column to separate them or Skip column to omit a source field. Keep at least one field per file. The first source for each destination suggests a type from its first 100 rows. Check numeric IDs before conversion. Text preserves leading zeros.

Preview import checks all records. Review up to five issues and five accepted rows, or download every issue in a CSV with source, sheet and one-based data row. Report downloads have a 100 MiB limit. A row with two invalid values counts once in the affected total. Keep those values as text or enable Skip rows with invalid values and preview again. Import is available only when at least one record remains. Checkboxes become TRUE or FALSE, dates with times use UTC, and numbers use decimal notation. The mapped table uses the selected destination headers without source prefixes. Saved steps require the same input headers and mapping. For keyed updates use Update from file. To add to a saved collection, select the imported rows and use Copy or move.

Run `node --test tests/import.test.mjs` and `node tests/import-browser.mjs` with the built site on port 4173. Check the issue CSV, typed JSON, a bad value after the first 100 rows, rejected rows, sheet changes, undo and five languages at 320px.

## Comparing CSV files

Use [CSV Diff](https://www.datablist.com/tools/csv-diff) as the reference. In /csv-diff open two files with Order, SKU and Price. Rename Price to Cost in the second file and change one price. Choose Cost next to Price. Check both Order and SKU and compare. Empty or duplicate keys show the source and record number. Whole-row comparison pairs repeated rows in order using only mapped columns. A changed row then appears as a removal and an addition.

Full outer join includes both unmatched sides. Left join omits additions and inner join keeps only matches. Swap sources to reverse the direction. Inspect changed fields or expand all columns. The report covers every page of the current status filter. Cell changes lists one line per changed field and a status line for other records. Row summary includes source row numbers. Side by side includes unmapped fields too. Preview cells over 512 characters are shortened. The complete CSV has a 100 MiB cap and clipboard copies have a 5 MiB cap. Edit report opens a separate result subject to the editor's size limits.

Run `node --test tests/diff.test.mjs` and, with the built site on port 4173, `node tests/diff-browser.mjs`. These check joins, repeated rows, renamed fields, key errors, null handling, clipboard and file contents, paging, editable reports and all five languages.

## Column statistics

See the public [calculation examples](https://www.datablist.com/docs/calculations). In /csv-editor or an advanced table, open Column statistics above the grid. Choose a visible column and select Calculate. Checked rows take precedence over the filtered or searched results. With neither, the calculation spans all pages. Changes to the scope or options clear the detailed result.

- Counts include empty and filled cells. Character totals use UTF-16 length after trimming and removing line breaks. The word counter uses whitespace-separated segments containing letters or digits and counts a punctuation-only cell once. Language-specific tokenization can vary.
- Decimal values contribute to numeric totals, including zero. Untyped ID and code columns or values with leading zeros are treated as text. Explicit Number columns override this inference.
- Split values by a literal separator to count repeated occurrences within a cell. Empty terms go into the empty bucket. The distinct count is complete. As in the reference, display and clipboard output are limited to the 10,000 most frequent values. Tab-separated output includes counts. The comma-separated list omits blank values. Clipboard output escapes formula-like values. If clipboard access is denied, select and copy the fallback text manually. Calculations stop above one million terms.
- Run node --test tests/stats.test.mjs and node tests/export-browser.mjs with the built site on port 4173. Check the contents of both clipboard formats, selection priority, changing filters, mobile layouts and five languages.

## Editor exports

See the public [export guide](https://www.datablist.com/docs/export-data) and [CSV to vCard mapping](https://www.datablist.com/learn/csv/convert-csv-vcard-vcf).

In /csv-editor, open Export below the table. Filter, sort or check rows to reveal extra options. The main download defaults to all rows. Choose Matching rows or Selected rows to narrow it. Clearing that scope disables the export until a valid range is chosen. CSV ranges skip data rows after sorting, excluding headers. Use zero to start and leave Maximum rows blank for the remainder. Standardizing typed checkboxes and timestamps is optional to preserve raw text. Valid times with no zone are interpreted as UTC. Invalid cells stay unchanged.

Choose vCard (.vcf) and review the suggested columns. Unmapped fields are omitted. Full name takes precedence, then first and last name. Missing names stop the entire download and report the position in export order. Each field takes one source column. Custom names use X- and up to 48 ASCII letters, digits or hyphens. Support varies by address book. Files use UTF-8, CRLF and vCard 4.0 with a 100 MiB output limit. No contact data goes to a server.

Run node --test tests/export.test.mjs and, with the built site on port 4173, node tests/export-browser.mjs. These check field escaping, folding, sheet contents, selection, sort order, hidden columns, error recovery, bounds and all five languages.

## Release checks

Run the commands in README.md. The tests in tests/studio.test.mjs exercise record boundaries, round trips, matching, validation and SQL quoting. tests/studio-browser.mjs exercises client workflows and mocks payment status. tests/pricing-browser.mjs intercepts checkout and payment requests. tests/payments.test.mjs runs Worker authorization and signed fixture checks. No production purchase is needed for these tests.

### Records, selections and clipboard

Compared with [Add and manage items](https://www.datablist.com/docs/items), [Keyboard shortcuts](https://www.datablist.com/docs/keyboard-shortcuts), [Merge several items](https://www.datablist.com/docs/merge-items) and the [spreadsheet paste workflow](https://www.datablist.com/docs/import-data).

- In /csv-editor choose New record, or use the icon next to a row number. The drawer shows every column in table order, with hidden fields labeled. A single-line Enter submits. Long text accepts line breaks. Escape offers to discard changes. New or edited rows pass the same column checks as other mutations. Errors leave the draft open. Ordinary Add row in the Action menu still inserts an empty row.
- Table shortcuts apply while a cell or toolbar control has focus. Escape cancels cell editing and returns focus to the cell. Enter starts or saves a single-line edit. Ctrl/Cmd+Enter saves a long-text cell. Tab and Shift+Tab commit the edit and move within the loaded page. Arrow keys move between cells. Ctrl/Cmd+arrows jump to the edge of the loaded page. Shift+Up/Down extends the checked rows. Space opens the record, C creates a record and P creates a column draft. Ctrl/Cmd+F focuses table search. Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo and redo.
- Drag over the row checkboxes on the current page or Shift-click to span pages. Ctrl/Cmd+A first selects all matching rows and then clears the selection. Export selected uses the checked IDs in view order, including other pages. The CSV and Excel exports include column headers. The visible-only setting also applies to checked exports. Copy visible cells copies data without headers as tab-separated text. If the browser blocks clipboard writing, select the fallback text and copy it manually.
- With a cell focused, Ctrl/Cmd+C copies it or the checked rows. Ctrl/Cmd+V writes a single value to that cell, or opens Paste rows for a table. Paste rows accepts tabs, quoted cells and embedded newlines. It previews four rows. With headers, normalized names and unambiguous aliases suggest destinations. Without headers, positions follow visible columns. Existing hidden columns are excluded. Blank and repeated headers get distinct suggestions. Choose a new name, existing destination or Skip column. The entire append is rejected on malformed rows, constraint conflicts or limits. Undo removes all appended rows and columns in one step.
- Merge selected requires at least two checked rows. The initial primary has the most populated fields, with ties broken in selection order. Other records supply the first available values for empty fields. Inspect sources five at a time. Click an alternate source or edit the result. Reset choices before switching the primary. The default removes the secondary rows. Clear Delete secondary rows to keep them. The primary keeps its original table position. Constraints also apply when retaining secondaries.
- Row-specific edits, manual merges and pasted data disable Save steps while they remain in the active history. Downloads, clipboard operations and reports stay on the device. After a data mutation the view resets as with other edits.
- Run `node tests/rows.test.mjs` for manual changes, typed and unique columns, merge selection, TSV parsing, hidden fields, stale IDs and a 100,000-row selection. Run `node tests/rows-browser.mjs` for actual local clipboard transfer, keyboard editing, selection, CSV and Excel exports, conflict handling, drag selection, undo/redo and mobile layouts in five languages. The browser test allows only same-origin GET requests.


### Column settings and integrity checks

Compared with [Configure Properties](https://www.datablist.com/docs/properties) and [Import data](https://www.datablist.com/docs/import-data). The editor offers type suggestions after loading the local table and before applying schema changes.

- In /csv-editor or an Advanced splitter, open Manage columns. Pick a column or add a new blank one. Edit its name, type, width or description. The description accepts up to 1,000 UTF-16 units, line breaks and simple `[label](https://example.org)` links. Hover or focus the information icon in the header to read it. Text is escaped and web links require HTTP or HTTPS. The email, phone and URL types show a separate link control. Only explicit activation opens a browser or system handler.
- Drag the grip or use the arrows to move a column. Use the eye to hide or show a column, keeping at least one visible. Enter a width of 130–720 px or drag a header border. Check all rows, then save. Removing an existing column from this panel lists the names affected and requires confirming deletion on save. Undo and Redo include schema and width changes. Save steps stores descriptions and other settings locally. Review any sensitive notes before sharing a recipe.
- Text preserves codes. Long text supports multiple lines. Ctrl+Enter or Cmd+Enter saves an edited cell and Escape cancels. Dates use ISO values and a calendar input. Times are edited in UTC. Checkbox aliases are Yes/No, True/False, Checked/Unchecked and 1/0. Assigning a type keeps the original strings. Use Convert values first for nonstandard formats or custom checkbox lists.
- Suggestions inspect at most 100 rows. Numbers with leading zeroes and common identifier headers default to Text. Long or multiline values suggest Long text. Email, URL, date, datetime, checkbox and number candidates require every nonblank sample to match. Phone is assigned manually. Suggestions do not change the data. Enable Enforce data type to reject incompatible nonblank cells, including values beyond the sample. Email and phone checks cover syntax only.
- One column can require unique values. Multiple blank cells are allowed. Text comparisons preserve case, accents and spaces. Numeric equivalents, equivalent timestamps and checkbox aliases compare by value. Existing conflicts must be resolved before saving. Download issues gives every affected data row with a 1-based row number and formula protection. Future mutations and recipe replay recheck the table before replacing the prior state.
- Hidden columns remain available to searches, filters and transformations. The default download includes them. Export visible columns only projects the headers, prefix rows, cells and types before size checks, grouping or file generation. It also applies to Export matches. Diagnostic reports and saved steps are separate files and can still include hidden values or names.
- Run `node tests/columns.test.mjs` to check suggestions, secondary mutations, 100,000-row uniqueness checks, links, malformed schemas, mixed checkboxes and ZIP contents. Run `node tests/columns-browser.mjs` for five languages at 320 px, drag reorder, resizing, rejected edits, description links, hidden fields, CSV/Excel downloads, undo and recipe replay. The test permits only same-origin GET requests.

### File updates and type conversion

Compared with Datablist’s [bulk update guide](https://www.datablist.com/docs/bulk-update-data), [properties](https://www.datablist.com/docs/properties) and [text, date, number and checkbox conversions](https://www.datablist.com/docs/convert-text-datetime-number-boolean).

- Open /csv-editor and choose exactly two files together. Under Update from file, pick the base file and map key columns. Match by exact strings, optionally trimming or ignoring case. Leading zeros remain significant. Repeated or incomplete keys on either side block the update. Download key issues includes all affected rows, with data rows numbered from 1 in each file. Resolve conflicts before trying again. This avoids choosing one of several conflicting updates.
- Map incoming values to existing non-key columns, new columns or Skip column. Use each destination once. Fill empty fields treats whitespace as empty and preserves zero. Replace with non-empty values overwrites only with nonblank input. Skip existing records can be combined with Add unmatched rows to append new IDs only. Preview shows up to ten cell changes. Download changes includes the original and resulting rows for each changed or added record. The report belongs to that update step and does not reflect later edits.
- Convert values uses selected rows first, then the filtered or searched view, then all rows. A partial conversion requires a new column. Whole-table conversion also allows a chosen existing column. Blank inputs leave existing cells untouched. Invalid nonblank values are reported and preserved unless Clear unmatched values is selected. Download unmatched values includes all failures. CSV reports use the existing formula protection and 100 MiB limit.
- Check `1,234` under each decimal setting. Dot reads 1234 and Comma reads 1.234. The converter reads the first signed numeric run, with a 512-character limit. Grouping spaces are opt-in. Number to text accepts plain decimal input and supports grouping. Checkbox compares trimmed, case-insensitive lists. Explicit matches are TRUE or FALSE. An unrecognized input in a new column stays empty and appears as an indeterminate checkbox.
- Date formats accepts up to ten lines in priority order. Use ISO or patterns such as `dd/MM/yyyy`, `M/d/yyyy HH:mm:ss`, `MMMM d, yyyy`, `EEEE, MMMM d, yyyy` or `yyyy-MM-dd hh:mm a`. Month and weekday names are English. Two-digit years map to 2000–2099. Dates and times use UTC. Date to text supports quoted literals. Unix Auto treats absolute values at or above 100,000,000,000 as milliseconds. For small values select a unit explicitly. In milliseconds 1000 is one second after the epoch.
- The editor keeps original strings and attaches a type to explicitly converted columns. JSON and JSONL export booleans, numbers, null for typed blanks and ISO strings for dates. Excel writes numeric dates from March 1900 onward. Unsafe integers, non-round-tripping decimals and Excel numbers over 15 significant digits are kept as text. CSV, SQL, SQLite and Parquet retain text representations. Later edits may introduce mixed values. For ongoing validation, use Manage columns and enable Enforce data type.
- Run `node tests/update.test.mjs` for update and conversion edge cases including 100,000 records. Run `node tests/update-browser.mjs` against the local build for two-file preview, key issues, change reports, mapping, undo, redo, recipe replay, date and checkbox editing, JSON and Excel downloads and 320 px layouts in five languages. The browser test blocks all requests except same-origin GETs.

### Filters and bulk edit verification

Compared with [Search and Filter items](https://www.datablist.com/docs/search-filter-items), [Bulk Edit](https://www.datablist.com/docs/bulk-edit) and [Find and Replace](https://www.datablist.com/docs/find-and-replace).

- The documented four-lead example selects L1 and L2 by requiring both the country group (France or Germany) and role group (Founder or CEO). Show matches intersects groups with full-text search. Conditions support 50 groups, up to 50 rules per group and 100 overall. List comparisons support up to 1,000 comma-separated values. Text comparison preserves surrounding spaces. Numeric comparisons use exact decimals.
- Relative cutoffs use UTC hours, days, months and years. Calendar arithmetic clips the day to the end of the target month. Relative rules resolve at view refresh and the preview and edit use that timestamp. Exporting a recipe removes the stored timestamp so replay can resolve the cutoff again.
- Bulk actions preview affected rows before application. Find and replace reports occurrences, hits per column, distinct matching rows and the matching cells of up to ten rows. Examples show the first 1,000 UTF-16 units of each value. An explicit selection overrides view criteria and prevents recipe reuse. HTML parsing uses a local tokenizer and never loads referenced resources. It keeps block breaks and list bullets and skips scripts and styles.
- Arithmetic accepts plain decimals up to 60 characters. Invalid cells and reverse divisions by zero are skipped. Division rounds half up to 0–30 decimal places. The truncation limit counts Unicode code points before an optional three-dot suffix. Text templates use exact headers in double braces. Whole-word boundaries include Unicode letters, numbers, marks and underscores. Regex mode accepts JavaScript Unicode patterns without slash delimiters, up to 1,024 units. A nested worker isolates expensive patterns and stops after eight seconds without replacing the current table.
- Run `node tests/edit.test.mjs` for filtering, date and number boundaries, stable sorting, editing, literal and regex replacements, HTML conversion, overflow guards and 100,000 rows. Run `node tests/edit-browser.mjs` for read-only previews, filtered exports, editing across pages, JSON filter round trips, invalid and timed-out patterns, undo and replay, five locales and same-origin GET requests only.

### Duplicate review verification

Compared with the public [Datablist Duplicate Finder guide](https://www.datablist.com/docs/find-duplicates). Browser-local behavior is implemented independently.

- Exact matching accepts the editor table limit. With Trim and ignore case, values use Unicode NFKC, trimmed and collapsed whitespace and lower case. Skip blanks excludes rows with any empty or whitespace-only key.
- Fuzzy analysis accepts up to 1,500 rows, 128 UTF-16 code units per key and a comparison budget of 250 million estimated character operations. Over-limit checks fail without changing the table. Levenshtein similarity is one minus edit distance divided by mean length, floored at zero. Jaro-Winkler adds a shared prefix bonus. Both use Unicode code points. Multi-key scores are the arithmetic mean.
- Candidate and automatic thresholds start at 80% and 95%. A maximum spanning tree retains the strongest connecting links. Cutting below the candidate threshold yields transitive components. The weakest remaining link sets group confidence. A manual confirmation lifts only the confidence hold. It does not resolve field conflicts.
- Destinations include first, last, most complete, matching value, numeric extremes, newest and oldest. Fields can combine distinct values, keep the selected value, or choose by length, frequency, numeric rank or date. Ties use input order. Invalid dates or numbers leave the decision pending. An ISO date or date-time without an offset is interpreted as UTC. Destination rows keep their relative source position.
- Group and change CSVs each have a 100 MiB limit and formula protection. Row numbers are 1-based at the time of review. Change logs include removed and updated rows with previous and destination values. Reports stay in the current tab.
- Run `node tests/duplicates.test.mjs` for 100,000 rows, transitive chains, threshold gates, multi-field scores, ties, conflicts, row preservation and safe CSV logs. Run `node tests/duplicates-browser.mjs` against the Worker for read-only preview, decisions, search, exclusion, change downloads, replay, undo and five languages at 320 pixels. The test blocks non-GET traffic.

### Verification of per-column matching

Checked against the [processor, algorithm and empty-value examples](https://www.datablist.com/docs/find-duplicates) in the same public guide. These are local comparison keys only. The original values are shown for conflict resolution and exports.

- Select Per column and set one key to Levenshtein or Jaro-Winkler. New rules start at 90%. Enter a whole percentage from 50 through 100. A direct link must meet every configured minimum before comparing the mean against Include from. Changing a minimum resets review decisions. The separate Automatic from threshold still controls processing. Older recipes without a per-field minimum retain the original mean-only behavior.
- For an exact ID shared by Alpha and Alphi, a Levenshtein minimum of 80% on the names admits the pair at the default combined threshold. Raise it to 81% to exclude the pair. This gate applies to direct links. Two indirect members of the same group may score below it. Cross-file CSVs show the measured pair scores and include each minimum in the match reason. Run node tests/duplicates-browser.mjs and node tests/cross-browser.mjs to verify the controls and exports.
- Exact trims the ends, preserves internal whitespace and supports case sensitivity. Smart text normalizes accents, punctuation and word order. Company names additionally drop common legal suffixes and selected trailing business and region words. Numbers use exact decimals. Timestamps use the same ISO parser as chronological merge rules. Empty checkboxes compare as unchecked.
- Email accepts display names and mailto links, removes plus aliases and equates Gmail and Googlemail. Dots are ignored only for those two domains. Phone compares digits without inferring a country. URL normalizes HTTP(S) and the trailing slash. Subdomains, paths and query strings have separate controls. Non-default ports and fragments remain significant. Registrable domains use a bundled suffix list including private domains. No lookups leave the browser.
- Empty or invalid keys normally exclude the row. Allow missing values scores two blanks at 100% and one at 75%. All-blank keys are excluded. Use a combined score allows partial matches between columns. Scoring also activates for missing-value rules, distance and phonetic methods, with the same size limits as fuzzy matching. Double Metaphone compares primary and alternative codes for Latin words. Equal normalized text scores 100%, a shared code scores 80%. This is a heuristic, not proof of identity.
- Run `node tests/matchValues.test.mjs` for normalization, invalid inputs, list overlap, scores, limits and negative controls. Run `node tests/duplicates-browser.mjs` for list and URL comparisons, changing a setting after preview, manual phonetic confirmation, downloads, recipe replay and narrow layouts in all five languages.

### Cross-file verification

Compared with the [Datablist workflow for multiple collections and result files](https://www.datablist.com/docs/find-duplicates). Importing files into the local editor replaces the collection selection step.

- Select a key in the first table. Headers with a unique normalized match or a known unambiguous email, website, phone or company alias are suggested. Missing and repeated mappings block analysis. Select the matching method for each key. The usual import, per-column and fuzzy limits apply across the selected tables.
- Source and data row IDs start at 1. A group ID is the first member's index in the concatenated rows, also starting at 1. Two files with the same filename have distinct IDs. Only groups with at least two file IDs are retained. Rows excluded from matching, rows with skipped keys and internal-only duplicates appear in the unmatched file unless they are part of a cross-file group.
- Matched and review CSVs include the strongest candidate from another file, direct score, group score, mapped rules and number of candidates. Ties prefer the earliest imported record. Unmatched exports keep the source headers only. A crosswalk includes every source-to-other-file pair in each group, even indirect matches. Detailed groups contain separate columns per file. Exclusion recomputes group membership. Confirmation, skipping and manual decisions change review status. Search and review filters affect only the visible group list.
- Removal never affects a group lacking the chosen file. In keep mode all matching rows from that file stay intact. Skipped and unconfirmed low-scoring groups stay untouched. Explicit manual merges override batch removal and remove all other group members from output copies. Change logs preserve the original schema with before and after values. Clearing a decision reverts it. The local CSV exporter applies formula protection.
- The crosswalk is limited to 500,000 pairs. The strongest-candidate export can bypass pair iteration for strict single-value comparisons. Otherwise it also limits candidate comparisons to 500,000, with a separate 250 million work budget. Detailed reports allow up to ten million data cells. Each output is limited to 100 MiB. Limits fail the download rather than silently truncating it.
- Run `node tests/crossMatch.test.mjs` for ambiguity, same-name files, multi-key matching, internal duplicates, transitive links, conflicting cleanup decisions, per-source history and a 100,000-row case with 2.5 billion potential pairs. `node tests/cross-browser.mjs` covers imports, mapping, group decisions, all five report types, manual editing, suppression, downloads and five locales at 320 px. The browser test rejects cross-origin requests and all non-GET requests.

### Data validation verification

The [Split CSV enhancement page](https://www.splitcsv.com/enhance.html) lists numeric, time, date, date-time, list and text rules with four failure actions. The local editor uses the following conventions.

- Between includes both endpoints. Not between accepts values strictly outside the interval. Malformed inputs fail even negative comparisons. Numeric bounds use exact decimal comparison. Decimals use a period with no thousands separator or exponent. Dates use YYYY-MM-DD. Times accept HH:mm or HH:mm:ss. Combine both with a space or T for a local date-time without time zone conversion.
- Paste allowed values one per line. Matching preserves case and whitespace. Empty or whitespace-only list lines are ignored. Skip blanks excludes empty and whitespace-only cells from the checked count.
- Each report row records the rule number, 1-based row number when the rule ran, column, original value, type, condition, bounds, failure action and replacement, where applicable. Lists are stored once in the saved rule. CSV output applies formula protection. The report count measures failures across rules and can exceed the number of distinct source rows.
- Run `node tests/validation.test.mjs` for exact comparisons, malformed rules, date boundaries, Unicode, all failure actions, replay, CSV quoting, atomic size checks and a 100,000-failure report. Against the Worker, run `node tests/validation-browser.mjs` for preflight invalidation, undo and redo, aggregate and per-rule downloads, recipe replay, the Advanced splitter and five narrow-screen languages. Non-GET requests fail this browser test.

### Large CSV verification

- [Split CSV settings](https://www.splitcsv.com/options.html) describe the distinction between records and lines and a 25,000-value threshold. Its [pricing page](https://www.splitcsv.com/pricing.html) lists 4 GB and 10 million lines. The two browser tests below measure scale and partition count separately.
- Run `node tests/large-csv.test.mjs` for record boundaries, BOM, CRC, exact bytes, invalid input, grouped output and 75,000 interleaved rows. `node tests/studio.test.mjs` includes a separate 25,000-output archive from Advanced.
- Against the local Worker, run `node tests/large-csv-browser.mjs` to generate and verify every file in a 25,000-group ZIP. It checks group search and paging, header detection, cancellation, mobile layout in five languages, three free files, the paywall for four, and batch recovery using intercepted payment status. This test creates no real order.
- Run `python3 tests/large-volume.py` on a machine with about 9 GB free disk. It generates a 4,301,220,009-byte file with 10,241,000 records and requests 10,240,000 records per part. The first part and the offset of the second part exceed 32 bits. Python verifies both ZIP CRCs, headers, file lengths and every source byte after a Chromium download. The test fails on any non-GET request.

## Provider inventory

Each unchecked item is a distinct public product page listed in the Datablist sitemap. These links describe the remaining integration surface, including overlaps with local transformations. For each provider, verify access, supported data, cost, consent, cancellation, errors and successful results before exposing a connected action. Never forward a file through the existing local-only workflow.

### Tools

- Local counterpart at /company-name-cleaner — [company name cleaner](https://www.datablist.com/tools/company-name-cleaner)
- Local counterpart at /csv-diff — [csv diff](https://www.datablist.com/tools/csv-diff)
- Local counterpart at /split-csv-by-column (Advanced) — [csv rows splitter](https://www.datablist.com/tools/csv-rows-splitter)
- Local counterpart at /split-csv-by-column — [csv splitter](https://www.datablist.com/tools/csv-splitter)
- [ ] [domain finder](https://www.datablist.com/tools/domain-finder)
- [ ] [email finder](https://www.datablist.com/tools/email-finder)
- [ ] [impressum scraper](https://www.datablist.com/tools/impressum-scraper)
- [ ] [instagram follower scraper](https://www.datablist.com/tools/instagram-follower-scraper)
- [ ] [instagram profile scraper](https://www.datablist.com/tools/instagram-profile-scraper)
- Local counterpart at /json-to-csv — [json to csv](https://www.datablist.com/tools/json-to-csv)
- [ ] [linkedin company scraper](https://www.datablist.com/tools/linkedin-company-scraper)
- [ ] [linkedin profile finder](https://www.datablist.com/tools/linkedin-profile-finder)
- [ ] [linkedin profile scraper](https://www.datablist.com/tools/linkedin-profile-scraper)
- Local counterpart at /phone-number-extractor — [phone number extractor](https://www.datablist.com/tools/phone-number-extractor)
- [ ] [phone number finder](https://www.datablist.com/tools/phone-number-finder)

### Enrichments

- [ ] [ai agent](https://www.datablist.com/enrichments/ai-agent)
- [ ] [apollo people search csv bulk](https://www.datablist.com/enrichments/apollo-people-search-csv-bulk)
- [ ] [classification with chatgpt bulk](https://www.datablist.com/enrichments/classification-with-chatgpt-bulk)
- [ ] [company enrichment bulk](https://www.datablist.com/enrichments/company-enrichment-bulk)
- [ ] [company name cleaner](https://www.datablist.com/enrichments/company-name-cleaner)
- [ ] [deepl translator bulk](https://www.datablist.com/enrichments/deepl-translator-bulk)
- [ ] [detect language text bulk](https://www.datablist.com/enrichments/detect-language-text-bulk)
- [ ] [email finder](https://www.datablist.com/enrichments/email-finder)
- [ ] [entity name extractor](https://www.datablist.com/enrichments/entity-name-extractor)
- [ ] [extract name from email bulk](https://www.datablist.com/enrichments/extract-name-from-email-bulk)
- [ ] [find domain for company name bulk](https://www.datablist.com/enrichments/find-domain-for-company-name-bulk)
- [ ] [free email validator bulk](https://www.datablist.com/enrichments/free-email-validator-bulk)
- [ ] [generate pdfs from list urls](https://www.datablist.com/enrichments/generate-pdfs-from-list-urls)
- [ ] [google places csv bulk](https://www.datablist.com/enrichments/google-places-csv-bulk)
- [ ] [google search bulk](https://www.datablist.com/enrichments/google-search-bulk)
- [ ] [google translate bulk](https://www.datablist.com/enrichments/google-translate-bulk)
- [ ] [impressum scraper](https://www.datablist.com/enrichments/impressum-scraper)
- [ ] [instagram profile scraper bulk](https://www.datablist.com/enrichments/instagram-profile-scraper-bulk)
- [ ] [linkedin company page scraper bulk](https://www.datablist.com/enrichments/linkedin-company-page-scraper-bulk)
- [ ] [linkedin company pages domain lookup bulk](https://www.datablist.com/enrichments/linkedin-company-pages-domain-lookup-bulk)
- [ ] [linkedin finder from name](https://www.datablist.com/enrichments/linkedin-finder-from-name)
- [ ] [linkedin profile scraper bulk](https://www.datablist.com/enrichments/linkedin-profile-scraper-bulk)
- [ ] [links email scraper webpage bulk](https://www.datablist.com/enrichments/links-email-scraper-webpage-bulk)
- [ ] [location lookup bulk](https://www.datablist.com/enrichments/location-lookup-bulk)
- [ ] [meta data urls](https://www.datablist.com/enrichments/meta-data-urls)
- [ ] [name parser bulk](https://www.datablist.com/enrichments/name-parser-bulk)
- [ ] [personal email finder bulk](https://www.datablist.com/enrichments/personal-email-finder-bulk)
- [ ] [phone number extractor bulk](https://www.datablist.com/enrichments/phone-number-extractor-bulk)
- [ ] [phone numbers cleaner bulk](https://www.datablist.com/enrichments/phone-numbers-cleaner-bulk)
- [ ] [run anthropic claudeai bulk](https://www.datablist.com/enrichments/run-anthropic-claudeai-bulk)
- [ ] [run chatgpt bulk](https://www.datablist.com/enrichments/run-chatgpt-bulk)
- [ ] [run deepseek bulk](https://www.datablist.com/enrichments/run-deepseek-bulk)
- [ ] [run gemini bulk](https://www.datablist.com/enrichments/run-gemini-bulk)
- [ ] [run mistral ai bulk](https://www.datablist.com/enrichments/run-mistral-ai-bulk)
- [ ] [run perplexity ai bulk](https://www.datablist.com/enrichments/run-perplexity-ai-bulk)
- [ ] [scrape texts linkedin email instagram links webpage bulk](https://www.datablist.com/enrichments/scrape-texts-linkedin-email-instagram-links-webpage-bulk)
- [ ] [scrape urls css selectors regex bulk](https://www.datablist.com/enrichments/scrape-urls-css-selectors-regex-bulk)
- [ ] [technologies enrichment bulk](https://www.datablist.com/enrichments/technologies-enrichment-bulk)
- [ ] [translate with chatgpt bulk](https://www.datablist.com/enrichments/translate-with-chatgpt-bulk)
- [ ] [waterfall email verifier bulk](https://www.datablist.com/enrichments/waterfall-email-verifier-bulk)
- [ ] [waterfall people enrichment bulk](https://www.datablist.com/enrichments/waterfall-people-enrichment-bulk)
- [ ] [waterfall people search bulk](https://www.datablist.com/enrichments/waterfall-people-search-bulk)
- [ ] [waterfall phone finder](https://www.datablist.com/enrichments/waterfall-phone-finder)
- [ ] [website alive redirect dead checker](https://www.datablist.com/enrichments/website-alive-redirect-dead-checker)

### Sources

- [ ] [google maps scraper](https://www.datablist.com/sources/google-maps-scraper)
- [ ] [indeed jobs scraper](https://www.datablist.com/sources/indeed-jobs-scraper)
- [ ] [instagram followers](https://www.datablist.com/sources/instagram-followers)
- [ ] [job boards scraper](https://www.datablist.com/sources/job-boards-scraper)
- [ ] [linkedin search scraper](https://www.datablist.com/sources/linkedin-search-scraper)
- [ ] [multi google queries scraper](https://www.datablist.com/sources/multi-google-queries-scraper)
- [ ] [pipedrive crm import](https://www.datablist.com/sources/pipedrive-crm-import)
- [ ] [sitemap scraper](https://www.datablist.com/sources/sitemap-scraper)
- [ ] [website ai scraper](https://www.datablist.com/sources/website-ai-scraper)
- [ ] [welcome to the jungle jobs scraper](https://www.datablist.com/sources/welcome-to-the-jungle-jobs-scraper)

### APIs

- [ ] [ai research agent](https://www.datablist.com/apis/ai-research-agent)
- [ ] [bulk google search](https://www.datablist.com/apis/bulk-google-search)
- [ ] [company name cleaner](https://www.datablist.com/apis/company-name-cleaner)
- [ ] [company name to domain](https://www.datablist.com/apis/company-name-to-domain)
- [ ] [company to linkedin](https://www.datablist.com/apis/company-to-linkedin)
- [ ] [impressum scraper](https://www.datablist.com/apis/impressum-scraper)
- [ ] [instagram followers scraper](https://www.datablist.com/apis/instagram-followers-scraper)
- [ ] [linkedin company enrichment](https://www.datablist.com/apis/linkedin-company-enrichment)
- [ ] [linkedin profile finder](https://www.datablist.com/apis/linkedin-profile-finder)
- [ ] [linkedin profile scraper](https://www.datablist.com/apis/linkedin-profile-scraper)
- [ ] [sitemap scraper](https://www.datablist.com/apis/sitemap-scraper)
- [ ] [waterfall email finder](https://www.datablist.com/apis/waterfall-email-finder)
- [ ] [waterfall personal email finder](https://www.datablist.com/apis/waterfall-personal-email-finder)
- [ ] [waterfall phone finder](https://www.datablist.com/apis/waterfall-phone-finder)

## Local script actions

- In /csv-editor, choose Run JavaScript in Action or Ctrl/Cmd+K. Use a table with a Name column and try `function runOnItem(item) { console.log(item.Name); return item.Name ? { Name: item.Name.trim().toUpperCase() } : null }`. Use Insert field for exact header spelling. Each call gets one row including hidden columns. Return existing keys only. A missing return or null skips that row. A field set to null clears that cell. Declared numbers and checkboxes use JavaScript numbers and booleans. Use text for long identifiers and exact decimals. Date-only columns expect YYYY-MM-DD. A Date object produces an ISO timestamp. Other fields use strings.
- Check the scope count. Checked rows in current view order take precedence, then searched or filtered rows, then the full view. Preview shows up to five rows and the first 500 characters per changed value. Changing the scope or code requires preview again. The full run starts with an empty scriptCache. Local async results are supported. Unresolved promises fail. Time and randomness can produce different values on a new run.
- Each invocation starts a separate QuickJS runtime inside a disposable worker with a 32 MiB guest heap, no host bindings and a 5 or 20 second execution budget for preview or apply. The parent worker enforces an 8 or 25 second wall limit. The nested worker asset alone gets permission to compile the embedded WebAssembly. The page policy is unchanged. Console output is capped at 50 messages of 500 characters. Only validated changes enter undo history. Cancel, runtime failures and column constraint errors leave the original table intact. Script edits cannot go into downloaded recipes. Saving source in the local library is explicit. Anyone with the same browser profile can see saved source. Avoid embedding personal data.
- Run `node --test tests/script.test.mjs` for actual VM bindings, types, skipped rows, log and execution limits and cache lifetime. Against the built preview, `node tests/script-browser.mjs` serves the relevant CSP headers on loopback and checks delayed runtime loading, preview, selection order, failures after row five, cancellation, downloads, history, library reuse and deletion, search and mobile languages.
