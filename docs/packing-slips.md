# Packing slips and pick lists

[The generator](https://yepmix.com/packing-slip-generator) serves a seller who already has an order spreadsheet. They can collect all the products in one warehouse pass, then check the contents of each package against its own packing slip.

## Evidence for choosing this workflow

At the time of review, [Order Printer Pro](https://apps.shopify.com/order-printer-pro) had 3,144 reviews and a $10/month tier for 51–500 monthly orders. [OrderlyPrint](https://apps.shopify.com/orderlyprint) had 105 reviews and a $29/month standard plan with batch printing and picking lists. These products include integrations. Their reviews and pricing support testing demand but cannot predict sales of a standalone export.

[Shopify's order export guide](https://help.shopify.com/en/manual/fulfillment/managing-orders/exporting-orders) describes additional item rows with sparse order fields. The tool can use those rows without a shop connection. [Sufio](https://apps.shopify.com/sufio) also offers e-invoicing and tax compliance. The current tool produces packing documents only. It makes no tax calculations and does not issue invoices.

## Operational boundaries

- Use a CSV or XLSX up to 10 MB. A worksheet may contain up to 5,000 lines and 500 orders. Select one worksheet and verify the column suggestions. Each line needs a repeated order number, a positive whole quantity and an item or SKU. The order number must uniquely identify a shipment within the file.
- Rows with the same order number are grouped even when nonadjacent. Blank shipping fields can be filled by another row in the same group. Conflicting nonempty values stop the export. Repeated product lines count separately. The warehouse list sums rows with matching SKU, item and variant.
- The default filter checks recognized English order and line statuses. It excludes cancellations, refunds, shipped orders and partially processed orders. It also skips lines marked as not requiring shipping by Shopify. It cannot infer remaining quantities from a partial refund. Review the original file for payment status, custom statuses and any changes since export. Turning the filter off includes all rows.
- Choose a pick list, packing slips or both in one PDF on Letter, A4 or 4 × 6 inch paper. Each order starts on its own page. Continuation pages repeat the order number. The maximum is 1,200 pages. Verify local fonts and printer scaling before a long run.
- Customer details are optional on packing slips. The pick list uses only product fields, quantities and an optional shop name. Order rows stay in the browser. The free sample and template bypass billing. PDF and pick list CSV share one batch for an unchanged file and settings within 24 hours.

Run `node --test tests/packing.test.mjs` for grouping, filtering, output safety and pagination. With the test Worker running, `node tests/packing-browser.mjs` verifies downloads with Chromium and Poppler. All test orders are synthetic.
