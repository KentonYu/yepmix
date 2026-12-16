# Proposed shared free allowance

Decision for evaluation only. Production at f7b95b5 still meters the four tools in src/offers.ts by batch size. No change to current orders, prices or Creem products is implied by this document.

## Offer

Give one browser **three successful new export batches per calendar month** across all 23 tools, resetting at 00:00 on the first day of the month in the browser's local time. Show remaining uses and the reset date before export. No account required. Browser storage cannot enforce a per-person limit across devices or after clearing site data.

Use the existing USD prices after the third batch. One batch costs $1.00 with 24 hours of repeat downloads. A $2.99 pass covers all tools for 24 hours from confirmation with no renewal. Pro costs $5.99 per month and renews until canceled. No automatic purchase on the fourth export. Let the user return to their unchanged preview. Preserve existing paid access and never spend free allowance for an already entitled export.

## Why three

- [Split CSV](https://www.splitcsv.com/pricing.html) includes basic splits for free and lists $3.99 per premium file and $5.99 for a day. This supports keeping basic trial use frictionless.
- [Datablist](https://www.datablist.com/pricing) includes local cleaning and up to two million records per table on the free tier. Its enrichment credits are not a quota of downloadable files.
- [Adobe Acrobat online](https://helpx.adobe.com/document-cloud/faq/try-acrobat-online-services.html) describes one premium transaction per rolling 30 days for signed-in free users. [CloudConvert](https://cloudconvert.com/pricing) offers 10 free conversion credits per day. A credit does not always cover one file.

Three is a hypothesis for YepMix. It allows a split, cleanup and merge in one visit. A daily refill would let a repeat user export three batches every working day without buying a pass. A shared pool keeps the rule independent of tool count. Users doing a single large job now get the first export free, which may reduce one-off sales.

## What counts

- Count a batch when a valid result is handed off for download or a file write completes. Typical browser downloads cannot confirm that the user kept the file. A single ZIP counts once, regardless of file count. Do not count previews, typing, inline calculations, built-in examples, templates, failed processing or canceled file writes. A calculator's batch result is an export.
- One tool, same inputs and same processing settings within 24 hours reuse the batch, including alternate output formats. Changes that affect the processed data create a new batch. Always show the batch status before the user commits.
- Never submit source data, names, contents or input fingerprints for metering. Use private browser-local batch identities. Reserve quota atomically across tabs, settle on success, release on failure and prevent double clicks from consuming two uses. Avoid loading a large input into memory to assign an identity.
- On exhaustion, show the next reset and offer the current export directly. Do not ask the user to choose a tool again. A day pass or Pro starts from the pricing page or current export. Never discard the in-progress result on return.

## Release checks

Verify all 23 tool routes, including quick and advanced modes, image export, batch calculators and alternative downloads. Update pricing, privacy, FAQ, policy and checkout text in every locale before launch. Image Redactor is currently advertised as free. Confirm the expanded scope is reflected in the checkout product descriptions and old receipts still restore access. Test retries, concurrent tabs, month change, active access, expired access, refund and payment recovery without a real purchase. A pricing experiment should compare revenue per exporting browser, repeat use and checkout completion with the previous policy using only permitted aggregate data.
