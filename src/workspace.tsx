import type { ComponentType } from 'react'
import type { Tool } from './catalog'

type Props = { onActive: (active: boolean) => void; onLarge: (file?: File) => void }
export type Workspace = ComponentType<Props>

// Both renderers resolve the same initial component before rendering. The entry
// identifies the client chunk to preload while the browser parses the HTML.
export function workspace(tool: Tool): { entry: string; load: () => Promise<Workspace> } {
  const { slug } = tool
  switch (slug) {
    case 'accounts-receivable-aging':
      return {
        entry: 'src/FinanceReports.tsx',
        async load() {
          const { FinanceReports } = await import('./FinanceReports')
          return ({ onActive }) => <FinanceReports mode="aging" onActive={onActive} />
        },
      }
    case 'bank-transaction-categorizer':
      return {
        entry: 'src/FinanceReports.tsx',
        async load() {
          const { FinanceReports } = await import('./FinanceReports')
          return ({ onActive }) => <FinanceReports mode="categories" onActive={onActive} />
        },
      }
    case 'duplicate-payment-finder':
      return {
        entry: 'src/FinanceReports.tsx',
        async load() {
          const { FinanceReports } = await import('./FinanceReports')
          return ({ onActive }) => <FinanceReports mode="duplicates" onActive={onActive} />
        },
      }
    case 'merge-organize-pdf':
      return {
        entry: 'src/PdfBatch.tsx',
        async load() {
          const { PdfBatch } = await import('./PdfBatch')
          return ({ onActive }) => <PdfBatch mode="mergepdf" onActive={onActive} />
        },
      }
    case 'compress-scanned-pdf':
      return {
        entry: 'src/PdfBatch.tsx',
        async load() {
          const { PdfBatch } = await import('./PdfBatch')
          return ({ onActive }) => <PdfBatch mode="compresspdf" onActive={onActive} />
        },
      }
    case 'images-to-pdf':
      return {
        entry: 'src/PdfBatch.tsx',
        async load() {
          const { PdfBatch } = await import('./PdfBatch')
          return ({ onActive }) => <PdfBatch mode="imagepdf" onActive={onActive} />
        },
      }
    case 'pdf-to-images':
      return {
        entry: 'src/PdfBatch.tsx',
        async load() {
          const { PdfBatch } = await import('./PdfBatch')
          return ({ onActive }) => <PdfBatch mode="pdfimages" onActive={onActive} />
        },
      }
    case 'compare-pdf-files':
      return {
        entry: 'src/PdfBatch.tsx',
        async load() {
          const { PdfBatch } = await import('./PdfBatch')
          return ({ onActive }) => <PdfBatch mode="pdfcompare" onActive={onActive} />
        },
      }
    case 'pdf-to-text-ocr':
      return {
        entry: 'src/PdfBatch.tsx',
        async load() {
          const { PdfBatch } = await import('./PdfBatch')
          return ({ onActive }) => <PdfBatch mode="pdftext" onActive={onActive} />
        },
      }
    case 'invoice-reconciliation':
      return {
        entry: 'src/Reconcile.tsx',
        load: async () => (await import('./Reconcile')).Reconcile,
      }
    case 'csv-editor':
    case 'csv-diff':
    case 'json-to-csv':
    case 'csv-to-sqlite':
    case 'company-name-cleaner':
    case 'phone-number-extractor':
      return {
        entry: 'src/Studio.jsx',
        async load() {
          const { default: Studio } = await import('./Studio.jsx')
          return ({ onActive }) => <Studio slug={slug} onActive={onActive} />
        },
      }
    case 'etsy-fee-calculator':
    case 'ebay-fee-calculator':
      return {
        entry: 'src/SellerCalculator.tsx',
        async load() {
          const { SellerCalculator } = await import('./SellerCalculator')
          return () => <SellerCalculator etsy={slug === 'etsy-fee-calculator'} />
        },
      }
    case 'batch-pdf-redactor':
      return {
        entry: 'src/RedactPdfs.tsx',
        load: async () => (await import('./RedactPdfs')).RedactPdfs,
      }
    case 'bulk-fill-pdf-forms':
    case 'invoice-quote-generator':
      return {
        entry: 'src/BatchDocs.tsx',
        async load() {
          const { BatchDocs } = await import('./BatchDocs')
          return ({ onActive }) => (
            <BatchDocs forms={slug === 'bulk-fill-pdf-forms'} onActive={onActive} />
          )
        },
      }
    case 'pdf-to-excel':
    case 'invoice-to-excel':
    case 'bank-statement-to-excel':
      return {
        entry: 'src/PdfTables.tsx',
        async load() {
          const { PdfTables } = await import('./PdfTables')
          const mode =
            slug === 'pdf-to-excel' ? 'tables' : slug === 'invoice-to-excel' ? 'invoice' : 'bank'
          return ({ onActive }) => <PdfTables mode={mode} onActive={onActive} />
        },
      }
    case 'split-rename-pdf':
      return { entry: 'src/PdfSplit.tsx', load: async () => (await import('./PdfSplit')).PdfSplit }
    case 'batch-pdf-watermark':
      return { entry: 'src/PdfStamp.tsx', load: async () => (await import('./PdfStamp')).PdfStamp }
    case 'packing-slip-generator':
      return { entry: 'src/Packing.tsx', load: async () => (await import('./Packing')).Packing }
    case 'address-label-maker':
      return {
        entry: 'src/AddressLabels.tsx',
        load: async () => (await import('./AddressLabels')).AddressLabels,
      }
    case 'bulk-product-photo-editor':
      return {
        entry: 'src/ProductPhotos.tsx',
        load: async () => (await import('./ProductPhotos')).ProductPhotos,
      }
    case 'image-redactor':
    case 'face-redactor':
      return {
        entry: 'src/ImageRedactor.tsx',
        async load() {
          const { ImageRedactor } = await import('./ImageRedactor')
          return () => <ImageRedactor faces={slug === 'face-redactor'} />
        },
      }
    case 'split-excel-by-column':
    case 'remove-duplicates-csv':
    case 'excel-lookup-merge':
    case 'bulk-barcode-generator':
      return {
        entry: 'src/Files.jsx',
        async load() {
          const { default: Files } = await import('./Files.jsx')
          return ({ onActive }) => (
            <div className="batchTools">
              <Files slug={slug} onActive={onActive} />
            </div>
          )
        },
      }
    case 'split-csv-by-column':
      return { entry: 'src/Splitter.tsx', load: async () => (await import('./Splitter')).default }
    case 'compare-excel-files':
    case 'merge-csv-files':
      return {
        entry: 'src/FileTools.tsx',
        async load() {
          const { FileTools } = await import('./FileTools')
          return ({ onActive }) => (
            <FileTools excel={slug === 'compare-excel-files'} onActive={onActive} />
          )
        },
      }
    case 'inventory-reorder-calculator':
    case 'abc-inventory-analysis':
      return {
        entry: 'src/InventoryReports.tsx',
        async load() {
          const { InventoryReports } = await import('./InventoryReports')
          const mode = slug === 'abc-inventory-analysis' ? 'abc' : 'reorder'
          return ({ onActive }) => <InventoryReports mode={mode} onActive={onActive} />
        },
      }
    case 'sku-generator':
      return {
        entry: 'src/SkuGenerator.tsx',
        load: async () => (await import('./SkuGenerator')).SkuGenerator,
      }
    default:
      if (tool.batch) {
        const name = tool.slug
        return {
          entry: 'src/BatchReport.tsx',
          async load() {
            const [{BatchReport},{default:job}] = await Promise.all([
              import('./BatchReport'), import(`./jobs/${name}.ts`)
            ])
            return ({onActive})=><BatchReport slug={name} job={job} onActive={onActive}/>
          }
        }
      }
      return {
        entry: 'src/Calculator.tsx',
        async load() {
          const { Calculator } = await import('./Calculator')
          return () => <Calculator id={tool.slug} />
        },
      }
  }
}
