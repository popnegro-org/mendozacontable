import * as XLSX from 'xlsx'

export interface NormalizedInvoice {
  rowNumber: number
  cuit: string
  type: string
  date: string
  pointOfSale: string
  number: string
  netAmount: number
  vatAmount: number
  totalAmount: number
}

export interface ImportIssue {
  rowNumber: number
  message: string
}

export interface InvoiceImportResult {
  valid: NormalizedInvoice[]
  issues: ImportIssue[]
  duplicates: number
}

const MAX_IMPORT_ROWS = 50_000
const MAX_IMPORT_COLUMNS = 100

const aliases: Record<keyof Omit<NormalizedInvoice, 'rowNumber'>, string[]> = {
  cuit: ['cuit', 'cuit emisor', 'cuit receptor'],
  type: ['tipo', 'tipo comprobante', 'tipo de comprobante', 'comprobante'],
  date: ['fecha', 'fecha emision', 'fecha de emision'],
  pointOfSale: ['punto de venta', 'pto vta', 'punto venta', 'pv'],
  number: ['numero', 'numero comprobante', 'nro comprobante', 'comprobante numero'],
  netAmount: ['neto', 'neto gravado', 'importe neto', 'imp neto gravado'],
  vatAmount: ['iva', 'iva total', 'importe iva', 'imp total iva'],
  totalAmount: ['total', 'importe total', 'imp total'],
}

function normalizeHeader(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ')
}

function parseAmount(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value !== 'string' || !value.trim()) return null
  let normalized = value.replace(/[$\s]/g, '')
  if (normalized.includes(',') && normalized.includes('.')) {
    if (normalized.lastIndexOf(',') > normalized.lastIndexOf('.')) normalized = normalized.replace(/\./g, '').replace(',', '.')
    else normalized = normalized.replace(/,/g, '')
  } else if (normalized.includes(',')) normalized = normalized.replace(',', '.')
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function isValidCuit(value: string): boolean {
  if (!/^\d{11}$/.test(value)) return false
  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]
  const sum = weights.reduce((total, weight, index) => total + Number(value[index]) * weight, 0)
  const remainder = sum % 11
  const checkDigit = remainder === 0 ? 0 : remainder === 1 ? 9 : 11 - remainder
  return checkDigit === Number(value[10])
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function parseDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10)
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const text = String(value).trim()
  const local = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (local) {
    const day = Number(local[1])
    const month = Number(local[2])
    const year = Number(local[3])
    if (!isValidCalendarDate(year, month, day)) return null
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const [year, month, day] = text.split('-').map(Number)
    return isValidCalendarDate(year, month, day) ? text : null
  }
  return null
}

export function parseInvoiceWorkbook(buffer: ArrayBuffer): InvoiceImportResult {
  // The official SheetJS build includes security fixes absent from the stale npm registry package.
  // This importer only needs cell values; formulas, HTML and style metadata are deliberately disabled.
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: true,
    cellFormula: false,
    cellHTML: false,
    cellStyles: false,
    bookVBA: false,
    bookFiles: false,
  })
  const sheet = workbook.Sheets[workbook.SheetNames[0]]
  if (!sheet) return { valid: [], issues: [{ rowNumber: 0, message: 'El archivo no contiene hojas con datos.' }], duplicates: 0 }

  const range = sheet['!ref'] ? XLSX.utils.decode_range(sheet['!ref']) : null
  if (!range) return { valid: [], issues: [{ rowNumber: 1, message: 'La primera hoja no contiene celdas.' }], duplicates: 0 }
  if (range.e.r - range.s.r + 1 > MAX_IMPORT_ROWS + 1) {
    return { valid: [], issues: [{ rowNumber: 1, message: `El archivo supera el límite de ${MAX_IMPORT_ROWS.toLocaleString('es-AR')} comprobantes por importación.` }], duplicates: 0 }
  }
  if (range.e.c - range.s.c + 1 > MAX_IMPORT_COLUMNS) {
    return { valid: [], issues: [{ rowNumber: 1, message: `El archivo supera el límite de ${MAX_IMPORT_COLUMNS} columnas.` }], duplicates: 0 }
  }

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '', raw: false })
  if (rows.length === 0) return { valid: [], issues: [{ rowNumber: 1, message: 'No se encontraron filas de comprobantes.' }], duplicates: 0 }

  const headers = new Map<string, string>()
  for (const header of Object.keys(rows[0])) headers.set(normalizeHeader(header), header)
  const columns = {} as Record<keyof Omit<NormalizedInvoice, 'rowNumber'>, string | undefined>
  for (const [field, candidates] of Object.entries(aliases)) {
    columns[field as keyof typeof columns] = candidates.map((candidate) => headers.get(candidate)).find(Boolean)
  }
  const missing = Object.entries(columns).filter(([, column]) => !column).map(([field]) => field)
  if (missing.length) return { valid: [], issues: [{ rowNumber: 1, message: `Faltan columnas obligatorias: ${missing.join(', ')}.` }], duplicates: 0 }

  const valid: NormalizedInvoice[] = []
  const issues: ImportIssue[] = []
  const seen = new Set<string>()
  let duplicates = 0

  rows.forEach((row, index) => {
    const rowNumber = index + 2
    const get = (field: keyof typeof columns) => row[columns[field] as string]
    const cuit = String(get('cuit')).replace(/\D/g, '')
    const type = String(get('type')).trim()
    const date = parseDate(get('date'))
    const pointOfSale = String(get('pointOfSale')).replace(/\.0$/, '').trim()
    const number = String(get('number')).replace(/\.0$/, '').trim()
    const netAmount = parseAmount(get('netAmount'))
    const vatAmount = parseAmount(get('vatAmount'))
    const totalAmount = parseAmount(get('totalAmount'))
    const errors: string[] = []
    if (!isValidCuit(cuit)) errors.push('CUIT inválido o dígito verificador incorrecto')
    if (!type) errors.push('tipo de comprobante faltante')
    if (!date) errors.push('fecha inválida')
    if (!pointOfSale) errors.push('punto de venta faltante')
    if (!number) errors.push('número de comprobante faltante')
    if (netAmount === null || vatAmount === null || totalAmount === null) errors.push('importe neto, IVA o total inválido')
    if (errors.length) {
      issues.push({ rowNumber, message: errors.join('; ') })
      return
    }
    const key = [cuit, type, date, pointOfSale, number].join('|')
    if (seen.has(key)) {
      duplicates += 1
      issues.push({ rowNumber, message: 'Comprobante duplicado dentro del archivo' })
      return
    }
    seen.add(key)
    valid.push({ rowNumber, cuit, type, date: date as string, pointOfSale, number, netAmount: netAmount as number, vatAmount: vatAmount as number, totalAmount: totalAmount as number })
  })

  return { valid, issues, duplicates }
}
