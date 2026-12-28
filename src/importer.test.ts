import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { parseInvoiceWorkbook, validateWorkbookArchive } from './importer'

function makeWorkbook(rows: Record<string, unknown>[], range?: string): ArrayBuffer {
  const workbook = XLSX.utils.book_new()
  const sheet = XLSX.utils.json_to_sheet(rows)
  if (range) sheet['!ref'] = range
  XLSX.utils.book_append_sheet(workbook, sheet, 'Comprobantes')
  return XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}

const validRow = {
  CUIT: '30-12345678-1',
  'Tipo de comprobante': 'Factura A',
  Fecha: '10/11/2026',
  'Punto de venta': '00003',
  Número: '00001234',
  'Neto gravado': '1.234,50',
  IVA: '259,25',
  Total: '1.493,75',
}

describe('validateWorkbookArchive', () => {
  it('rejects XLSX archives whose declared expanded entry exceeds the cap before parsing', () => {
    const fileName = new TextEncoder().encode('a.xml')
    const localHeaderSize = 30
    const centralHeaderSize = 46
    const centralSize = centralHeaderSize + fileName.length
    const endRecordOffset = localHeaderSize + centralSize
    const buffer = new ArrayBuffer(endRecordOffset + 22)
    const view = new DataView(buffer)

    view.setUint32(0, 0x04034b50, true)
    view.setUint32(localHeaderSize, 0x02014b50, true)
    view.setUint32(localHeaderSize + 20, 1, true)
    view.setUint32(localHeaderSize + 24, 25 * 1024 * 1024 + 1, true)
    view.setUint16(localHeaderSize + 28, fileName.length, true)
    new Uint8Array(buffer, localHeaderSize + centralHeaderSize, fileName.length).set(fileName)

    view.setUint32(endRecordOffset, 0x06054b50, true)
    view.setUint16(endRecordOffset + 8, 1, true)
    view.setUint16(endRecordOffset + 10, 1, true)
    view.setUint32(endRecordOffset + 12, centralSize, true)
    view.setUint32(endRecordOffset + 16, localHeaderSize, true)

    expect(validateWorkbookArchive(buffer)).toContain('tamaño expandido')
  })

  it('allows non-ZIP input to continue through CSV parsing', () => {
    const csv = new TextEncoder().encode('CUIT,Fecha')
    expect(validateWorkbookArchive(csv.buffer)).toBeNull()
  })
})

describe('parseInvoiceWorkbook', () => {
  it('normalizes valid spreadsheet rows and Argentine decimal notation', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([validRow]))
    expect(result.valid).toHaveLength(1)
    expect(result.valid[0]).toMatchObject({ cuit: '30123456781', date: '2026-11-10', netAmount: 1234.5, vatAmount: 259.25, totalAmount: 1493.75 })
    expect(result.issues).toHaveLength(0)
  })

  it('rejects invalid CUIT and missing required values', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([{ ...validRow, CUIT: '123', IVA: 'no disponible' }]))
    expect(result.valid).toHaveLength(0)
    expect(result.issues[0].message).toContain('CUIT inválido')
    expect(result.issues[0].message).toContain('importe neto, IVA o total inválido')
  })

  it('detects duplicated invoices within the same file', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([validRow, validRow]))
    expect(result.valid).toHaveLength(1)
    expect(result.duplicates).toBe(1)
    expect(result.issues[0].message).toContain('duplicado')
  })

  it('rejects negative, currency-only and malformed amount values instead of coercing them to zero', () => {
    const currencyOnly = String.fromCharCode(36)
    const rows = [
      { ...validRow, 'Neto gravado': '-1' },
      { ...validRow, 'Neto gravado': currencyOnly },
      { ...validRow, 'Neto gravado': 'sin dato' },
    ]
    const result = parseInvoiceWorkbook(makeWorkbook(rows))
    expect(result.valid).toHaveLength(0)
    expect(result.issues).toHaveLength(3)
    expect(result.issues.every((issue) => issue.message.includes('importe neto'))).toBe(true)
  })

  it('parses spreadsheet decimal values with US separators as well', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([{ ...validRow, 'Neto gravado': '1,234.50', IVA: '259.25', Total: '1,493.75' }]))
    expect(result.valid[0]?.netAmount).toBe(1234.5)
    expect(result.valid[0]?.vatAmount).toBe(259.25)
    expect(result.valid[0]?.totalAmount).toBe(1493.75)
  })

  it('parses grouped integer amounts without treating thousands as decimals', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([{ ...validRow, 'Neto gravado': '1.234', IVA: '1,234', Total: '2.468' }]))
    expect(result.valid[0]).toMatchObject({ netAmount: 1234, vatAmount: 1234, totalAmount: 2468 })
  })

  it('preserves three-decimal fractional amounts below one', () => {
    const dot = parseInvoiceWorkbook(makeWorkbook([{ ...validRow, 'Neto gravado': '0.123', IVA: '0,123', Total: '0.246' }]))
    expect(dot.valid[0]).toMatchObject({ netAmount: 0.123, vatAmount: 0.123, totalAmount: 0.246 })
  })

  it('rejects impossible calendar dates', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([{ ...validRow, Fecha: '31/02/2026' }]))
    expect(result.valid).toHaveLength(0)
    expect(result.issues[0].message).toContain('fecha inválida')
  })

  it('rejects an incorrect CUIT check digit', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([{ ...validRow, CUIT: '30-12345678-9' }]))
    expect(result.valid).toHaveLength(0)
    expect(result.issues[0].message).toContain('dígito verificador')
  })

  it('rejects worksheets that exceed the row limit before materializing rows', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([validRow], 'A1:H50002'))
    expect(result.valid).toHaveLength(0)
    expect(result.issues[0].message).toContain('50.000 comprobantes')
  })

  it('rejects worksheets that exceed the column limit', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([validRow], 'A1:CW2'))
    expect(result.valid).toHaveLength(0)
    expect(result.issues[0].message).toContain('100 columnas')
  })

  it('reports missing required columns', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([{ CUIT: '30-12345678-1', Fecha: '10/11/2026' }]))
    expect(result.valid).toHaveLength(0)
    expect(result.issues[0].message).toContain('Faltan columnas obligatorias')
  })
})
 },
      { ...validRow, 'Neto gravado': 'sin dato' },
    ]
    const result = parseInvoiceWorkbook(makeWorkbook(rows))
    expect(result.valid).toHaveLength(0)
    expect(result.issues).toHaveLength(3)
    expect(result.issues.every((issue) => issue.message.includes('importe neto'))).toBe(true)
  })

  it('parses spreadsheet decimal values with US separators as well', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([{ ...validRow, 'Neto gravado': '1,234.50', IVA: '259.25', Total: '1,493.75' }]))
    expect(result.valid[0]?.netAmount).toBe(1234.5)
    expect(result.valid[0]?.vatAmount).toBe(259.25)
    expect(result.valid[0]?.totalAmount).toBe(1493.75)
  })

  it('parses grouped integer amounts without treating thousands as decimals', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([{ ...validRow, 'Neto gravado': '1.234', IVA: '1,234', Total: '2.468' }]))
    expect(result.valid[0]).toMatchObject({ netAmount: 1234, vatAmount: 1234, totalAmount: 2468 })
  })

  it('preserves three-decimal fractional amounts below one', () => {
    const dot = parseInvoiceWorkbook(makeWorkbook([{ ...validRow, 'Neto gravado': '0.123', IVA: '0,123', Total: '0.246' }]))
    expect(dot.valid[0]).toMatchObject({ netAmount: 0.123, vatAmount: 0.123, totalAmount: 0.246 })
  })

  it('rejects impossible calendar dates', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([{ ...validRow, Fecha: '31/02/2026' }]))
    expect(result.valid).toHaveLength(0)
    expect(result.issues[0].message).toContain('fecha inválida')
  })

  it('rejects an incorrect CUIT check digit', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([{ ...validRow, CUIT: '30-12345678-9' }]))
    expect(result.valid).toHaveLength(0)
    expect(result.issues[0].message).toContain('dígito verificador')
  })

  it('rejects worksheets that exceed the row limit before materializing rows', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([validRow], 'A1:H50002'))
    expect(result.valid).toHaveLength(0)
    expect(result.issues[0].message).toContain('50.000 comprobantes')
  })

  it('rejects worksheets that exceed the column limit', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([validRow], 'A1:CW2'))
    expect(result.valid).toHaveLength(0)
    expect(result.issues[0].message).toContain('100 columnas')
  })

  it('reports missing required columns', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([{ CUIT: '30-12345678-1', Fecha: '10/11/2026' }]))
    expect(result.valid).toHaveLength(0)
    expect(result.issues[0].message).toContain('Faltan columnas obligatorias')
  })
})
