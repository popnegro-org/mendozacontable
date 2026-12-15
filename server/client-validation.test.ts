import { describe, expect, it } from 'vitest'
import { validateClientInput } from './client-validation'

describe('validateClientInput', () => {
  it('normalizes a valid client record and optional email', () => {
    expect(validateClientInput({
      legalName: '  Cliente de prueba S.A.  ',
      taxId: '30-12345678-1',
      email: 'contabilidad@example.com',
    })).toEqual({
      valid: true,
      value: {
        legalName: 'Cliente de prueba S.A.',
        taxId: '30123456781',
        email: 'contabilidad@example.com',
      },
    })
  })

  it('allows an omitted email', () => {
    expect(validateClientInput({ legalName: 'Cliente', taxId: '30-12345678-1' })).toEqual({
      valid: true,
      value: { legalName: 'Cliente', taxId: '30123456781', email: null },
    })
  })

  it('rejects invalid CUIT check digits', () => {
    expect(validateClientInput({ legalName: 'Cliente', taxId: '30-12345678-9' })).toEqual({
      valid: false,
      error: 'invalid_tax_id',
    })
  })

  it('rejects empty or oversized legal names', () => {
    expect(validateClientInput({ legalName: ' ', taxId: '30-12345678-1' })).toEqual({
      valid: false,
      error: 'invalid_legal_name',
    })
    expect(validateClientInput({ legalName: 'x'.repeat(201), taxId: '30-12345678-1' })).toEqual({
      valid: false,
      error: 'invalid_legal_name',
    })
  })

  it('rejects malformed email addresses', () => {
    expect(validateClientInput({ legalName: 'Cliente', taxId: '30-12345678-1', email: 'not-an-email' })).toEqual({
      valid: false,
      error: 'invalid_email',
    })
  })
})
