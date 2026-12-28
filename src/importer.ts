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
const MAX_WORKBOOK_ENTRIES = 256
const MAX_EXPANDED_WORKBOOK_BYTES = 50 * 1024 * 1024
const MAX_WORKBOOK_ENTRY_BYTES = 25 * 1024 * 1024

/**
 * Checks ZIP central-directory sizes before SheetJS expands XLSX entries.
 * CSV input is not a ZIP archive and continues through the normal parser.
 */
export function validateWorkbookArchive(buffer: ArrayBuffer): string | null {
  const view = new DataView(buffer)
  if (view.byteLength < 4 || view.getUint32(0, true) !== 0x04034b50) return null

  // A ZIP end-of-central-directory record is at least 22 bytes long.
  // Guard before scanning so a truncated PK header cannot cause a negative DataView offset.
  if (view.byteLength < 22) return 'El archivo XLSX no contiene un directorio ZIP válido.'

  const minimumEndRecord = Math.max(0, view.byteLength - 22 - 0xffff)
  let endRecord = -1
  for (let offset = view.byteLength - 22; offset >= minimumEndRecord; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      endRecord = offset
      break
    }
  }
  if (endRecord < 0) return 'El archivo XLSX no contiene un directorio ZIP válido.'

  const commentBytes = view.getUint16(endRecord + 20, true)
  const diskNumber = view.getUint16(endRecord + 4, true)
  const directoryDisk = view.getUint16(endRecord + 6, true)
  const entriesOnDisk = view.getUint16(endRecord + 8, true)
  const entryCount = view.getUint16(endRecord + 10, true)
  if (endRecord + 22 + commentBytes !== view.byteLength || diskNumber !== 0 || directoryDisk !== 0 || entriesOnDisk !== entryCount) {
    return 'El archivo XLSX utiliza una estructura ZIP no admitida o incompleta.'
  }

  const directorySize = view.getUint32(endRecord + 12, true)
  const directoryOffset = view.getUint32(endRecord + 16, true)
  if (entryCount === 0xffff || directorySize === 0xffffffff || directoryOffset === 0xffffffff) {
    return 'El archivo XLSX utiliza una estructura ZIP64 no admitida.'
  }
  if (entryCount > MAX_WORKBOOK_ENTRIES || directoryOffset + directorySize > endRecord) {
    return 'El archivo XLSX contiene demasiados elementos o un directorio inválido.'
  }

  let cursor = directoryOffset
  let expandedBytes = 0
  for (let index = 0; index < entryCount; index += 1) {
    if (cursor + 46 > directoryOffset + directorySize || view.getUint32(cursor, true) !== 0x02014b50) {
      return 'El directorio interno del archivo XLSX está dañado.'
    }

    const flags = view.getUint16(cursor + 8, true)
    const compressedBytes = view.getUint32(cursor + 20, true)
    const uncompressedBytes = view.getUint32(cursor + 24, true)
    const nameBytes = view.getUint16(cursor + 28, true)
    const extraBytes = view.getUint16(cursor + 30, true)
    const commentBytes = view.getUint16(cursor + 32, true)
    const nextEntry = cursor + 46 + nameBytes + extraBytes + commentBytes

    if (nextEntry > directoryOffset + directorySize || (flags & 0x1) !== 0) {
      return 'El archivo XLSX está dañado o contiene entradas cifradas.'
    }
    if (uncompressedBytes === 0xffffffff || compressedBytes === 0xffffffff) {
      return 'El archivo XLSX utiliza tamaños ZIP64 no admitidos.'
    }
    if (uncompressedBytes > MAX_WORKBOOK_ENTRY_BYTES) {
      return 'Una sección del XLSX supera el límite de tamaño expandido permitido.'
    }
    if (uncompressedBytes > 0 && compressedBytes === 0) {
      return 'El archivo XLSX contiene una entrada comprimida inválida.'
    }

    expandedBytes += uncompressedBytes
    if (expandedBytes > MAX_EXPANDED_WORKBOOK_BYTES) {
      return 'El contenido expandido del XLSX supera el límite de 50 MB.'
    }
    cursor = nextEntry
  }

  if (cursor !== directoryOffset + directorySize) return 'El directorio interno del archivo XLSX está incompleto.'
  return null
}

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
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null
  if (typeof value !== 'string' || !value.trim()) return null
  let normalized = value.replace(/[$\s]/g, '')
  if (!normalized) return null

  if (normalized.includes(',') && normalized.includes('.')) {
    if (normalized.lastIndexOf(',') > normalized.lastIndexOf('.')) normalized = normalized.replace(/\./g, '').replace(',', '.')
    else normalized = normalized.replace(/,/g, '')
  } else if (normalized.includes(',')) {
    normalized = /^[1-9]\d{0,2}(,\d{3})+$/.test(normalized) ? normalized.replace(/,/g, '') : normalized.replace(',', '.')
  } else if (normalized.includes('.')) {
    if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(normalized)) normalized = normalized.replace(/\./g, '')
  }

  // Reject malformed values instead of coercing empty markers or invalid text to zero.
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null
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
  const archiveIssue = validateWorkbookArchive(buffer)
  if (archiveIssue) return { valid: [], issues: [{ rowNumber: 1, message: archiveIssue }], duplicates: 0 }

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
