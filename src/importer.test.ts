import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { parseInvoiceWorkbook } from './importer'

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

  it('parses spreadsheet decimal values with US separators as well', () => {
    const result = parseInvoiceWorkbook(makeWorkbook([{ ...validRow, 'Neto gravado': '1,234.50', IVA: '259.25', Total: '1,493.75' }]))
    expect(result.valid[0]?.netAmount).toBe(1234.5)
    expect(result.valid[0]?.vatAmount).toBe(259.25)
    expect(result.valid[0]?.totalAmount).toBe(1493.75)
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
