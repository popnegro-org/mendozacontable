import { describe, expect, it } from 'vitest'
import { calculateIvaPeriod } from './fiscalEngine'

describe('calculateIvaPeriod', () => {
  it('calculates a preliminary technical balance with previous technical balance', () => {
    const result = calculateIvaPeriod({
      entries: [
        { id: 'sale-1', component: 'debit', amount: 1785000, computable: true },
        { id: 'purchase-1', component: 'credit', amount: 672000, computable: true },
      ],
      previousTechnicalBalance: 150000,
      previousFreeAvailabilityBalance: 25000,
    })

    expect(result).toMatchObject({
      debitFiscal: 1785000,
      creditFiscal: 672000,
      previousTechnicalBalance: 150000,
      previousFreeAvailabilityBalance: 25000,
      technicalBalance: 963000,
      requiresReview: false,
      entryCount: 2,
    })
  })

  it('excludes non-computable entries and flags professional review', () => {
    const result = calculateIvaPeriod({
      entries: [{ id: 'purchase-1', component: 'credit', amount: 100, computable: false }],
      previousTechnicalBalance: 0,
      previousFreeAvailabilityBalance: 0,
    })
    expect(result.creditFiscal).toBe(0)
    expect(result.requiresReview).toBe(true)
  })

  it('rounds currency to cents', () => {
    const result = calculateIvaPeriod({
      entries: [{ id: 'sale-1', component: 'debit', amount: 10.105, computable: true }],
      previousTechnicalBalance: 0,
      previousFreeAvailabilityBalance: 0,
    })
    expect(result.debitFiscal).toBe(10.11)
  })

  it('rejects duplicate identifiers', () => {
    expect(() => calculateIvaPeriod({
      entries: [
        { id: 'same', component: 'debit', amount: 10, computable: true },
        { id: 'same', component: 'credit', amount: 5, computable: true },
      ],
      previousTechnicalBalance: 0,
      previousFreeAvailabilityBalance: 0,
    })).toThrow('Concepto duplicado')
  })

  it('rejects negative or non-finite amounts', () => {
    expect(() => calculateIvaPeriod({
      entries: [{ id: 'sale-1', component: 'debit', amount: -1, computable: true }],
      previousTechnicalBalance: 0,
      previousFreeAvailabilityBalance: 0,
    })).toThrow('no negativo')
  })

  it('rejects amounts whose cent precision cannot be represented safely', () => {
    expect(() => calculateIvaPeriod({
      entries: [{ id: 'sale-1', component: 'debit', amount: 100_000_000_000_000, computable: true }],
      previousTechnicalBalance: 0,
      previousFreeAvailabilityBalance: 0,
    })).toThrow('rango seguro de centavos')
  })

  it('rejects accumulated debit totals that exceed the safe currency range', () => {
    expect(() => calculateIvaPeriod({
      entries: [
        { id: 'sale-1', component: 'debit', amount: 50_000_000_000_000, computable: true },
        { id: 'sale-2', component: 'debit', amount: 50_000_000_000_000, computable: true },
      ],
      previousTechnicalBalance: 0,
      previousFreeAvailabilityBalance: 0,
    })).toThrow('rango seguro de centavos')
  })

  it('rejects a missing entries collection without throwing a runtime TypeError', () => {
    expect(() => calculateIvaPeriod({
      entries: undefined,
      previousTechnicalBalance: 0,
      previousFreeAvailabilityBalance: 0,
    } as never)).toThrow('deben ser una lista')
  })

  it('rejects null entries before accessing their fields', () => {
    expect(() => calculateIvaPeriod({
      entries: [null],
      previousTechnicalBalance: 0,
      previousFreeAvailabilityBalance: 0,
    } as never)).toThrow('objeto válido')
  })

  it('validates the component even when an entry is not computable', () => {
    expect(() => calculateIvaPeriod({
      entries: [{ id: 'bad-component', component: 'other', amount: 10, computable: false }],
      previousTechnicalBalance: 0,
      previousFreeAvailabilityBalance: 0,
    } as never)).toThrow('Componente fiscal no reconocido')
  })

  it('rejects a non-boolean computable flag', () => {
    expect(() => calculateIvaPeriod({
      entries: [{ id: 'bad-flag', component: 'credit', amount: 10, computable: 'false' }],
      previousTechnicalBalance: 0,
      previousFreeAvailabilityBalance: 0,
    } as never)).toThrow('debe ser booleano')
  })
})
