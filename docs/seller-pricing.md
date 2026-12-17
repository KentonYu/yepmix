# Marketplace estimates

Both calculators run in the browser. Each row represents one order with identical items. Price and Cost are per item. Shipping charged to the customer, Postage paid by the seller and Extra are order totals. All amounts use the displayed settlement currency, except for Price when using an explicit conversion rate. Percentages use percentage points. The CSV template accepts up to 1,000 orders under one set of settings.

Revenue excludes marketplace-collected sales tax. Payout subtracts the modeled fees and advertising from revenue. Profit also subtracts product costs, postage and extra expenses. Margin uses revenue as the denominator and return on cost uses product costs, postage and extras. The target calculation searches prices in increments of 0.01 and rechecks rounded fee lines. A blank target can mean the requested return is unattainable.

## Etsy

- [Fee policy](https://www.etsy.com/legal/fees/) for listing fees, the 6.5% transaction fee, currency conversion and Offsite Ads.
- [Payment processing](https://help.etsy.com/hc/en-us/articles/115015628847-What-are-Payment-Processing-Fees-for-Selling-on-Etsy) for bank country, rate and fixed fee.
- [Regulatory fees](https://help.etsy.com/hc/en-us/articles/1500011073202-What-is-a-Regulatory-Operating-Fee) for local additional rates.

The 64 rows in [the Etsy fixture](../tests/etsy-rates.csv) cover all 61 bank countries plus the three international variants. Check the [Etsy Payments policy](https://www.etsy.com/legal/etsy-payments/) alongside the Help table. Australia and New Zealand charge 3% domestically and 4% internationally. Canada charges 3% on Canadian and US orders and 4% otherwise. Switching the bank country restores the domestic preset. Regulatory rates default to the bank country. Override the rate for a different seller location.

Include personalization in the item price. Gift wrap and shipping are per order and count toward transaction, processing, regulatory and Offsite Ads charges. Include tax already embedded in prices only once. Separately collected marketplace tax enters payment processing. Enter local equivalents of USD listing fees and the Offsite Ads cap where applicable. Processing includes sales tax. The listing fee is per item and fixed processing is per order. Offsite Ads and a ROAS-based Etsy Ads estimate are alternative scenarios. Apply Offsite Ads to attributed orders only, normally 15%, or 12% once qualified at USD 10,000 in 365 days. The 12% rate persists. The USD 100 cap applies once per attributed order. Seller-specific tax status, setup fees, unsold renewals and deposit thresholds cannot be inferred from a sale. The VAT field approximates tax on fee lines excluding currency conversion.

## eBay US

- [No store and Starter Store](https://www.ebay.com/help/selling/fees-credits-invoices/selling-fees?id=4822)
- [Basic Store and above](https://www.ebay.com/help/selling/fees-credits-invoices/store-selling-fees?id=4809)

For US sellers, the first rate below applies through the per-item limit. The excess is charged at 2.35% unless otherwise indicated. Shipping and marketplace tax are apportioned across identical items. The order fee is $0.30 through $10 including tax and $0.40 above, once per checkout. The target search uses the same rounded total.

| Category | No store or Starter | Basic or above |
| --- | --- | --- |
| Standard | 13.6% to $7,500 | 12.7% to $2,500 |
| Books, movies and music excluding vinyl and NFTs | 15.3% to $7,500 | 15.3% to $2,500 |
| Comics, trading cards, collectible card games | 13.25% to $7,500 | 12.35% to $2,500 |
| Coins except bullion | 13.25% to $7,500 | 9% to $4,000 |
| Stamps | Standard | 9.7% to $2,500 |
| Musical instruments | Standard | 10.35% to $2,500 |
| Guitars and basses | 6.7% to $7,500 | 6.7% to $2,500 |
| Eligible electronics, DJ and pro audio | Standard | 9.35% to $2,500 |
| Selected computers, components, monitors, printers and game consoles | Standard | 7.35% to $2,500 |
| Motors parts, tools and safety | Standard | 11.5% to $1,000 |
| Eligible Motors tires | Standard | 9.5% to $1,000 |
| Motors apparel, protection and merchandise | Standard | 12.7% to $1,000 |
| In-car technology, GPS and security | Standard | 9.35% to $1,000 |
| Heavy equipment, commercial presses and food trucks, trailers and carts | 3% to $15,000 then 0.5% | 2.5% to $15,000 then 0.5% |
| Watches, watch parts and accessories | 15% to $1,000, 6.5% to $7,500, then 3% | 12.5% to $1,000, 4% to $5,000, then 3% |
| Eligible NFTs | 5% flat | 5% flat |

Whole-item exceptions use one rate across the item total.

- Women's handbags and jewelry change above $2,000 and $5,000 respectively. The rates drop from 15% to 9% or, for Basic and above, from 13% to 7%.
- Bullion drops from 13.6% to 7% above $7,500. Basic and above charge 7.5% through $1,500, 5% through $10,000 and 4.5% above.
- Men's and women's athletic shoes use standard percentages below $150 per pair and 8% or 7% at $150 and above, with no order fee at that threshold. The insertion waiver depends separately on the starting price.

Use standard rates for tripods, camera replacement parts, camera and phone accessories except memory cards, vinyl, batteries, games and game accessories. Select 7.35% hardware for eligible CPUs, RAM, motherboards, HDDs, SSDs and NAS in Basic or higher stores. Computer cables, keyboards, mice, laptop accessories, tablet accessories except memory-card and USB adapters, 3D printer consumables and parts, and power protection use standard rates. Check the official subcategory for audio, TV, GPS and VR accessories. Retailer labels alone do not identify the eBay subcategory.

Enter the actual insertion charge after free listings. Guitars and basses have free insertion. Selected industrial listings incur $20 once for every plan. The optional $5 reserve fee is separate. Enter optional listing upgrades under other costs. A shipping override can represent the cheapest domestic option, US shipping hub cost or zero for eligible free shipping labels. It affects the percentage fee base without changing revenue. US international fees of 1.65% apply when the buyer or delivery address is foreign unless covered by eBay International Shipping. Seller performance surcharges are mutually exclusive. Below Standard (6%, rising to 7% after four consecutive months) takes priority over Very High item-not-as-described returns (5%, rising to 6%). Choose the applicable status for the billing month.

Vehicle sales, real estate, classified ads, refunds, disputes, subscription costs and account-specific discounts are outside the order calculator. All optional adjustments apply to each CSV row. Separate orders by settings before import.

These estimates use static tables in `src/seller.ts`. Review the linked schedules and update `tests/marketplace-fees.test.mjs` and `tests/commerce.test.mjs` before changing defaults. No live fees, exchange rates or marketplace account data are fetched. Check final charges against the marketplace statement.
