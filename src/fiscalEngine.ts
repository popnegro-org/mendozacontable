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
  assertNonNegativeFinite(input.previousTechnicalBalance, 'previousTechnicalBalance')
  assertNonNegativeFinite(input.previousFreeAvailabilityBalance, 'previousFreeAvailabilityBalance')

  const ids = new Set<string>()
  let debitFiscal = 0
  let creditFiscal = 0
  let requiresReview = false

  for (const entry of input.entries) {
    if (!entry.id.trim()) throw new Error('Cada concepto debe tener un identificador.')
    if (ids.has(entry.id)) throw new Error(`Concepto duplicado: ${entry.id}`)
    ids.add(entry.id)
    assertNonNegativeFinite(entry.amount, `amount:${entry.id}`)

    if (!entry.computable) {
      requiresReview = true
      continue
    }

    if (entry.component === 'debit') debitFiscal += entry.amount
    else if (entry.component === 'credit') creditFiscal += entry.amount
    else throw new Error(`Componente fiscal no reconocido: ${String(entry.component)}`)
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

function assertNonNegativeFinite(value: number, field: string): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${field} debe ser un importe numérico finito y no negativo.`)
  }
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}
