export type FiscalComponent = 'debit' | 'credit'

export interface FiscalEntry {
  id: string
  component: FiscalComponent
  amount: number
  computable: boolean
}

export interface IvaPeriodInput {
  entries: FiscalEntry[]
  previousTechnicalBalance: number
  previousFreeAvailabilityBalance: number
}

export interface IvaPeriodSummary {
  debitFiscal: number
  creditFiscal: number
  previousTechnicalBalance: number
  previousFreeAvailabilityBalance: number
  technicalBalance: number
  requiresReview: boolean
  entryCount: number
}

/**
 * Produces a preliminary technical IVA balance from already classified,
 * validated fiscal entries. It does not determine tax liability or replace
 * the professional review of the taxpayer's return.
 */
export function calculateIvaPeriod(input: IvaPeriodInput): IvaPeriodSummary {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('La entrada del período IVA no es válida.')
  }
  if (!Array.isArray(input.entries)) {
    throw new Error('Los conceptos del período IVA deben ser una lista.')
  }

  assertCurrencyAmount(input.previousTechnicalBalance, 'previousTechnicalBalance')
  assertCurrencyAmount(input.previousFreeAvailabilityBalance, 'previousFreeAvailabilityBalance')

  const ids = new Set<string>()
  let debitFiscal = 0
  let creditFiscal = 0
  let requiresReview = false

  for (const entry of input.entries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error('Cada concepto fiscal debe ser un objeto válido.')
    }
    if (typeof entry.id !== 'string' || !entry.id.trim()) throw new Error('Cada concepto debe tener un identificador.')
    if (ids.has(entry.id)) throw new Error(`Concepto duplicado: ${entry.id}`)
    ids.add(entry.id)
    if (entry.component !== 'debit' && entry.component !== 'credit') {
      throw new Error(`Componente fiscal no reconocido: ${String(entry.component)}`)
    }
    if (typeof entry.computable !== 'boolean') {
      throw new Error(`El indicador computable del concepto ${entry.id} debe ser booleano.`)
    }
    assertCurrencyAmount(entry.amount, `amount:${entry.id}`)

    if (!entry.computable) {
      requiresReview = true
      continue
    }

    if (entry.component === 'debit') {
      debitFiscal += entry.amount
      assertCurrencyAmount(debitFiscal, 'debitFiscal acumulado')
    } else {
      creditFiscal += entry.amount
      assertCurrencyAmount(creditFiscal, 'creditFiscal acumulado')
    }
  }

  debitFiscal = roundCurrency(debitFiscal)
  creditFiscal = roundCurrency(creditFiscal)

  return {
    debitFiscal,
    creditFiscal,
    previousTechnicalBalance: roundCurrency(input.previousTechnicalBalance),
    previousFreeAvailabilityBalance: roundCurrency(input.previousFreeAvailabilityBalance),
    technicalBalance: roundCurrency(debitFiscal - creditFiscal - input.previousTechnicalBalance),
    requiresReview,
    entryCount: input.entries.length,
  }
}

function assertCurrencyAmount(value: number, field: string): void {
  const cents = Math.round(value * 100)
  if (!Number.isFinite(value) || value < 0 || !Number.isSafeInteger(cents)) {
    throw new Error(`${field} debe ser un importe no negativo dentro del rango seguro de centavos.`)
  }
}

function roundCurrency(value: number): number {
  const cents = Math.round((value + Number.EPSILON) * 100)
  if (!Number.isFinite(value) || !Number.isSafeInteger(cents)) {
    throw new Error('El resultado supera el rango seguro de precisión monetaria.')
  }
  return cents / 100
}
