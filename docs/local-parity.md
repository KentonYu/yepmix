# Local workflow backlog after f7b95b5

This snapshot groups gaps by user task, once across both products and all languages. It covers public browser workflows checked so far, not unpublished dashboard features. The baseline had six missing workflows and ten partial paths. Checked items have passed locally and may not yet be deployed. Close a row only after testing the actual UI and its result. Keep links to tests in [coverage](data-tools.md). The links in each row describe the reference behavior.

## Originally missing workflows

- [x] 01 [vCard 4.0](https://www.datablist.com/learn/csv/convert-csv-vcard-vcf). Map full or split names, email, phone, organization and custom properties. Check the selected contacts in a downloaded VCF and flag missing names before export.
- [x] 02 [Local collections](https://www.datablist.com/docs/collections). Create an empty table, opt into device storage, reopen after refresh, clone with or without data, organize into folders and delete intentionally. Retain saved filters with the table.
- [x] 03 [Move between collections](https://www.datablist.com/docs/move-items). Map selected rows to another local schema, copy or move them and keep unresolved unique-key conflicts in the source.
- [x] 04 [Record timestamps](https://www.datablist.com/docs/properties). Map an imported creation date and verify creation and last-edit dates after row and bulk edits.
- [x] 05 [Command launcher](https://www.datablist.com/docs/keyboard-shortcuts). Open with Ctrl/Cmd+K, search and run a local action, and create an empty table without intercepting typing.
- [ ] 06 [Local script actions](https://www.datablist.com/docs/run-javascript). Isolate user-authored code from network and app storage. Preview, cancel, inspect logs, apply to a scope and reuse saved code. No external API calls.

## Originally partial workflows

- [x] 07 [Import mapping](https://www.datablist.com/docs/import-data). Go beyond automatic header alignment. Choose destination columns and types, skip columns and check rejected rows before modifying the table.
- [x] 08 [Export scope](https://www.datablist.com/docs/export-data). Unify full, filtered and selected CSV and Excel downloads. Verify sort order, visible columns, typed values and full CSV offset and count against consecutive slices.
- [x] 09 [Column calculations](https://www.datablist.com/docs/calculations). Prefer checked rows, then filtered results, then all rows. Test text counts, numeric aggregates, distinct terms, case handling and copied frequencies.
- [x] 10 [Merge text](https://www.datablist.com/docs/merge-text-properties). Preview three or more ordered sources with blanks, repeated values and a custom separator in the chosen scope.
- [x] 11 [Split text](https://www.datablist.com/docs/split-text-properties). Inspect the distribution of terms, preview destination columns and generate one column per distinct term.
- [x] 12 [Extract data](https://www.datablist.com/docs/extract-data). Add mentions and tags, handle multiple hits and preserve existing destinations when nothing matches.
- [x] 13 [CSV comparison](https://www.datablist.com/tools/csv-diff). Map renamed fields, use composite keys or full rows, test full, left and inner joins, and check status filters and side-by-side values against copied and downloaded differences.
- [x] 14 [Cell ranges](https://www.datablist.com/docs/keyboard-shortcuts). Select and copy a rectangular range, paste into a grid and check navigation, edits and undo independently of whole-row selection.
- [x] 15 [Change history](https://www.datablist.com/docs/undo-redo). Show times and descriptions. Undo and redo an independent edit while keeping later unrelated changes and blocking conflicting reversals.
- [x] 16 [Duplicate matching](https://www.datablist.com/docs/find-duplicates). Configure a separate distance cutoff per field and verify borderline matches independently of overall review and auto-merge thresholds.

## Scope and final review

Track format and scale differences such as nested Parquet, multi-file header retention, local interruption recovery and database compatibility separately in the coverage matrix. They are not extra verified competitor workflows in this count. Hosted jobs, cloud sync, third-party data and remote integrations are deferred.

After the workflows pass, start on the public home page in fresh desktop and mobile sessions. Find tools by task, import synthetic data, recover from an error, preview, change settings, export and open the result. Include the pricing and return paths without making a purchase. Record each issue with route, viewport, steps, expected and actual behavior, evidence, priority and a specific fix. Check visual hierarchy, repeated generic copy, unclear labels, broken continuity and incomplete actions.
