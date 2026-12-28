import { describe, expect, it } from 'vitest'
import {
  calculateDocumentProgress,
  snapshotDocumentRequirements,
  validateDocumentItemUpdate,
} from './document-control'

describe('validateDocumentItemUpdate', () => {
  it('accepts a received item without a note', () => {
    expect(validateDocumentItemUpdate({ status: 'received' })).toEqual({
      valid: true,
      value: { status: 'received', note: null },
    })
  })

  it('normalizes optional null notes and trims valid notes', () => {
    expect(validateDocumentItemUpdate({ status: 'received', note: null })).toEqual({
      valid: true,
      value: { status: 'received', note: null },
    })
    expect(validateDocumentItemUpdate({ status: 'received', note: '  recibido  ' })).toEqual({
      valid: true,
      value: { status: 'received', note: 'recibido' },
    })
  })

  it('requires a note for observed items', () => {
    expect(validateDocumentItemUpdate({ status: 'observed' })).toEqual({
      valid: false,
      error: 'observation_note_required',
    })
  })

  it('requires a reason for not applicable items', () => {
    expect(validateDocumentItemUpdate({ status: 'not_applicable', note: 'No corresponde' }).valid).toBe(true)
    expect(validateDocumentItemUpdate({ status: 'not_applicable', note: '  ' })).toEqual({
      valid: false,
      error: 'not_applicable_reason_required',
    })
  })

  it('rejects malformed notes, unknown states and oversized notes', () => {
    expect(validateDocumentItemUpdate({ status: 'received', note: { text: 'x' } })).toEqual({
      valid: false,
      error: 'invalid_document_item_note',
    })
    expect(validateDocumentItemUpdate({ status: 'approved' })).toEqual({
      valid: false,
      error: 'invalid_document_item_status',
    })
    expect(validateDocumentItemUpdate({ status: 'received', note: 'x'.repeat(501) })).toEqual({
      valid: false,
      error: 'document_note_too_long',
    })
  })
})

describe('snapshotDocumentRequirements', () => {
  it('creates immutable-ready labels and defaults required to true', () => {
    expect(snapshotDocumentRequirements([
      { label: ' Libro IVA ventas ', category: 'Ventas' },
      { label: 'Extractos bancarios', required: false },
    ])).toEqual({
      valid: true,
      items: [
        { label: 'Libro IVA ventas', category: 'Ventas', required: true },
        { label: 'Extractos bancarios', category: null, required: false },
      ],
    })
  })

  it('rejects empty, duplicate and invalid requirements', () => {
    expect(snapshotDocumentRequirements([])).toEqual({ valid: false, error: 'invalid_document_requirements_count' })
    expect(snapshotDocumentRequirements([{ label: 'IVA' }, { label: ' iva ' }])).toEqual({
      valid: false,
      error: 'duplicate_document_requirement',
    })
    expect(snapshotDocumentRequirements([{ label: '' }])).toEqual({
      valid: false,
      error: 'invalid_document_requirement_label',
    })
  })
})

describe('calculateDocumentProgress', () => {
  it('counts observed items as pending and excludes not applicable items', () => {
    expect(calculateDocumentProgress(['received', 'pending', 'observed', 'not_applicable'])).toEqual({
      total: 4,
      received: 1,
      pending: 2,
      observed: 1,
      notApplicable: 1,
      applicable: 3,
      percentage: 33,
    })
  })

  it('returns no percentage when there are no applicable requirements', () => {
    expect(calculateDocumentProgress(['not_applicable'])).toMatchObject({
      applicable: 0,
      percentage: null,
    })
    expect(calculateDocumentProgress([])).toMatchObject({ total: 0, percentage: null })
  })
})
