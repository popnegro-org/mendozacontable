export interface ClientInput {
  legalName: string
  taxId: string
  email: string | null
}

export type ClientValidationResult =
  | { valid: true; value: ClientInput }
  | { valid: false; error: 'invalid_legal_name' | 'invalid_tax_id' | 'invalid_email' }

function hasValidCuitCheckDigit(value: string): boolean {
  if (!/^\d{11}$/.test(value)) return false
  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]
  const sum = weights.reduce((total, weight, index) => total + Number(value[index]) * weight, 0)
  const remainder = sum % 11
  const checkDigit = remainder === 0 ? 0 : remainder === 1 ? 9 : 11 - remainder
  return checkDigit === Number(value[10])
}

export function validateClientInput(input: unknown): ClientValidationResult {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, error: 'invalid_legal_name' }
  }

  const record = input as Record<string, unknown>
  const legalName = typeof record.legalName === 'string' ? record.legalName.trim() : ''
  if (!legalName || legalName.length > 200) return { valid: false, error: 'invalid_legal_name' }

  const taxId = typeof record.taxId === 'string' ? record.taxId.replace(/\D/g, '') : ''
  if (!hasValidCuitCheckDigit(taxId)) return { valid: false, error: 'invalid_tax_id' }

  const rawEmail = record.email
  const email = rawEmail === undefined || rawEmail === null || rawEmail === '' ? null : typeof rawEmail === 'string' ? rawEmail.trim() : ''
  if (email !== null && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return { valid: false, error: 'invalid_email' }
  }

  return { valid: true, value: { legalName, taxId, email } }
}
