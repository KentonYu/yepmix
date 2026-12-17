# Bulk Product Photo Editor

## Why this workflow

A seller with 40 source photos can prepare square listings, portrait posts and thumbnails together. One export produces 120 consistently named files with a folder per size. A local preview makes a clipped product, a misplaced logo or an oversized file visible before the seller spends a batch. Existing SKU and barcode users already prepare products for sale.

Public evidence at the time of selection follows. Vendor audience claims and app reviews measure different things. Neither establishes paid conversion for YepMix.

| Product | Evidence | Decision |
| --- | --- | --- |
| [Hextom Bulk Image Edit](https://apps.shopify.com/bulk-image-edit) | Shopify listed 652 reviews and a 4.8 rating. Free included 50 monthly edits. Basic at USD 9.99/month included 1,000 edits, renaming, resizing, cropping and watermarking. | Closest seller workflow. Provide one local batch across all these actions. |
| [Tiny SEO](https://apps.shopify.com/smart-image-optimizer) | Shopify listed 2,632 reviews. Beginner at USD 14/month included 1,500 optimizations and compression and resizing alongside SEO features. | Add a size cap sellers can verify. Store publishing and audits require an integration. |
| [Photoroom](https://www.photoroom.com/) | Reports 1M+ businesses. [Pro](https://www.photoroom.com/pricing) showed USD 7.50/month billed annually and 1,000 monthly exports including batch exports. | Preview actual outputs. Keep the YepMix batch unit across sizes. No hosted generation. |
| [iLoveIMG](https://www.iloveimg.com/pricing) | Lists 30 vs 120 images per resize, compression or watermark batch. Premium was USD 9 monthly or USD 5/month billed annually. | Batch throughput has an explicit paid tier. A standalone converter alone has many free substitutes. |
| [Labelmaker](https://labelsmerge.com/pricing) | Reports five million users, with Premium at USD 9.99 monthly or USD 29.99 annually. | Address-label mail merge is a promising follow-up. Accurate print alignment across paper stocks needs separate physical acceptance. |

The working hypothesis is that repeat operators pay to finish a whole catalog in time for a listing deadline. A useful signal is the number of distinct paid batches for the photos tool and subsequent Pro purchases. Compare equally aged cohorts if data becomes available. Do not infer conversion from review counts or treat a successful payment simulation as a sale. No new tracking was added.

## Product and acceptance

- Route `/bulk-product-photo-editor`, billing ID `photos`, existing generic single-export product, shared monthly allowance and passes. Sample files are original vector illustrations rasterized locally.
- Select up to 100 still JPEG, WebP or PNG files, 12 MiB and 16 MP each, maximum edge 8,192 px, 240 MiB input. Animated images produce one frame. Output payload is bounded at 120 MiB before ZIP overhead. Devices may need smaller batches.
- Pick one or more presets or a custom size from 64 to 4,000 pixels per side. Presets are design choices, not a guarantee of acceptance by any marketplace. Crop position is per source. Fit adds padding. Transparency requires PNG or a browser supporting WebP encoding.
- Use the actual browser encoder for preview and export. A JPG or WebP size limit uses decimal KB. Infeasible targets stop before billing. The program does not remove backgrounds, publish to stores or upload media.
- Run `node --test tests/photos.test.mjs` and `node tests/photos-browser.mjs` with the built local Worker. Tests check pixel colors, transparency, crop position, ZIP naming, target sizes, free sample, duplicates, same-batch repeats, the fourth-export paywall and invalid files. The 100 and 101 image boundary tests run locally. Use `tests/locales.py` for translated mobile controls, and the payment suite for simulated product verification.
