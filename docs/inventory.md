# Inventory reports for sellers

These two browser tools work from one CSV or XLSX file, up to 10 MB and 10,000 rows on the selected sheet. Use one currency per sheet, plain money amounts with up to two decimals, and a consistent reporting period. Selecting a currency column enables a mixed-currency check. A blank currency selection means the seller has already checked the currency.

Preview, the sample, and the CSV template are free. Each full workbook uses the existing shared download allowance and repeat-download rules. No store credentials, remote forecasts or purchase orders are sent.

## Reorder calculation

Use [Inventory Reorder Calculator](https://yepmix.com/inventory-reorder-calculator) with a single row per SKU. Supply on-hand units and units sold during the selected period. Keep quantity columns as whole numbers. Negative on-hand stock represents backorders. Supply the cost per unit to include the purchasing budget.

1. Divide units sold by days in the period. Use the item's lead time if supplied, otherwise use the default.
2. Multiply daily sales by lead time plus safety days and round up for the reorder point. Add the review interval before rounding for the target stock level.
3. Add only confirmed deliveries due within lead time to on-hand units. When this position is at or below the reorder point, subtract it from the target. For a positive shortfall, apply the minimum order and round up to the next full case.
4. Review the purchase list, totals by supplier and all SKUs before placing an order. Cover shows full days left based on positive on-hand units alone. A blank cover means there were no sales.

For example, 60 units sold in 30 days, 7 days of lead time, 3 safety days and a 14-day review interval give a reorder point of 20 and a target of 48. With 8 units on hand and 4 due, order 36. A minimum of 40 and cases of 6 change that to 42.

This is a steady-demand estimate. It cannot predict seasonality, delays, lost sales or a stockout before an inbound delivery arrives. Check actual delivery dates separately.

## ABC inventory analysis

Use [ABC Inventory Analysis](https://yepmix.com/abc-inventory-analysis) with SKU and non-negative revenue. Combine refunds with sales upstream to get non-negative net totals per SKU. Include zero-sales products explicitly. Rows with the same trimmed, case-sensitive SKU are summed in cents.

Sort by descending revenue. Use the cumulative share **before** each tied group to assign A below 80%, B from 80% to below 95%, otherwise C. Both boundaries are adjustable. Equal revenue stays in one class even when that skips a grade. Class shares can differ from the thresholds. Use a consistent revenue definition across all rows.

## Product references

- [Inventory Planner by Sage on Shopify](https://apps.shopify.com/inventory-planner) lists demand planning, replenishment and SKU reporting. Its merchant reviews show demand for this workflow.
- [StockTrim pricing](https://www.stocktrim.com/pricing) includes order planning, variable lead times and product ranking in a paid inventory suite. [inFlow](https://www.inflowinventory.com/software-pricing-inflow) also offers reorder points and purchasing workflows.
- [Shopify's ABC guide](https://help.shopify.com/en/manual/inventory-and-locations/fundamentals/abc-analysis) describes approximate revenue shares of 80%, 15% and 5%. YepMix uses the seller's chosen period, revenue column and explicit tie rule. Rankings can differ from a store platform's report.

The commercial hypothesis is that a seller preparing a recurring supplier order can justify paying for a finished spreadsheet. Purchases of larger inventory suites do not establish demand for a standalone export.
