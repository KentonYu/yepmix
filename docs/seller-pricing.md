# Marketplace estimates

Both calculators run in the browser. Each row represents one order with identical items. Price and Cost are per item. Shipping charged to the customer, Postage paid by the seller and Extra are order totals. All amounts use the displayed settlement currency, except for Price when using an explicit conversion rate. Percentages use percentage points. The CSV template accepts up to 1,000 orders under one set of settings.

Revenue excludes marketplace-collected sales tax. Payout subtracts the modeled fees and advertising from revenue. Profit also subtracts product costs, postage and extra expenses. Margin uses revenue as the denominator and return on cost uses product costs, postage and extras. The target calculation searches prices in increments of 0.01 and rechecks rounded fee lines. A blank target can mean the requested return is unattainable.

## Etsy

- [Fee policy](https://www.etsy.com/legal/fees/) for listing fees, the 6.5% transaction fee, currency conversion and Offsite Ads.
- [Payment processing](https://help.etsy.com/hc/en-us/articles/115015628847-What-are-Payment-Processing-Fees-for-Selling-on-Etsy) for bank country, rate and fixed fee.
- [Regulatory fees](https://help.etsy.com/hc/en-us/articles/1500011073202-What-is-a-Regulatory-Operating-Fee) for local additional rates.

The 61 bank-country presets use domestic rates where a choice exists. Check international orders and actual processing terms manually. Enter local equivalents of USD listing fees and the Offsite Ads cap where applicable. Processing includes sales tax. The listing fee is per item and fixed processing is per order. Offsite Ads and a ROAS-based Etsy Ads estimate are alternative scenarios. The VAT field approximates tax on fee lines excluding currency conversion.

## eBay US

- [No store and Starter Store](https://www.ebay.com/help/selling/fees-credits-invoices/selling-fees?id=4822)
- [Basic Store and above](https://www.ebay.com/help/selling/fees-credits-invoices/store-selling-fees?id=4809)

Percentage tiers use each item's share of shipping and marketplace tax. The order fee uses the entire order total. The Tripods & supports preset uses the standard tiers. For Basic Store and above a $1,000 tripod with no shipping, tax, advertising or insertion fee costs $127.40 in fees (12.7% plus $0.40). The Electronics preset covers eligible items at 9.35% on the first $2,500. Choose Most categories for camera replacement parts and camera accessories other than memory cards. Presets simplify category exceptions. Use a custom percentage and actual insertion charge for other listings. Account discounts, refunds, special seller penalties, cross-border fees and store subscriptions are outside the presets.

These estimates use static tables in `src/seller.ts`. Review the linked schedules and update `tests/commerce.test.mjs` before changing defaults. No live fees, exchange rates or marketplace account data are fetched. Check final charges against the marketplace statement.
