export const DOCUMENT_ITEM_STATUSES = ['pending', 'received', 'observed', 'not_applicable'] as const

export type DocumentItemStatus = (typeof DOCUMENT_ITEM_STATUSES)[number]

export interface DocumentRequirement {
  label: string
  category?: string | null
  required?: boolean
}

export interface DocumentItemSnapshot {
  label: string
  category: string | null
  required: boolean
}

export interface DocumentItemUpdate {
  status: DocumentItemStatus
  note?: string | null
}

export interface DocumentProgress {
  total: number
  received: number
  pending: number
  observed: number
  notApplicable: number
  applicable: number
  percentage: number | null
}

const MAX_LABEL_LENGTH = 160
const MAX_NOTE_LENGTH = 500

export function validateDocumentItemUpdate(input: unknown):
  | { valid: true; value: DocumentItemUpdate }
  | { valid: false; error: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, error: 'invalid_document_item' }
  }

  const candidate = input as Record<string, unknown>
  if (!DOCUMENT_ITEM_STATUSES.includes(candidate.status as DocumentItemStatus)) {
    return { valid: false, error: 'invalid_document_item_status' }
  }

  if (candidate.note !== undefined && candidate.note !== null && typeof candidate.note !== 'string') {
    return { valid: false, error: 'invalid_document_item_note' }
  }

  const note = typeof candidate.note === 'string' ? candidate.note.trim() : ''
  if (note.length > MAX_NOTE_LENGTH) {
    return { valid: false, error: 'document_note_too_long' }
  }
  if ((candidate.status === 'observed' || candidate.status === 'not_applicable') && !note) {
    return {
      valid: false,
      error: candidate.status === 'observed' ? 'observation_note_required' : 'not_applicable_reason_required',
    }
  }

  return { valid: true, value: { status: candidate.status as DocumentItemStatus, note: note || null } }
}

export function snapshotDocumentRequirements(input: unknown):
  | { valid: true; items: DocumentItemSnapshot[] }
  | { valid: false; error: string } {
  if (!Array.isArray(input) || input.length === 0 || input.length > 100) {
    return { valid: false, error: 'invalid_document_requirements_count' }
  }

  const labels = new Set<string>()
  const items: DocumentItemSnapshot[] = []

  for (const entry of input) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { valid: false, error: 'invalid_document_requirement' }
    }
    const item = entry as Record<string, unknown>
    const label = typeof item.label === 'string' ? item.label.trim() : ''
    if (!label || label.length > MAX_LABEL_LENGTH) {
      return { valid: false, error: 'invalid_document_requirement_label' }
    }
    const normalized = label.toLocaleLowerCase('es')
    if (labels.has(normalized)) {
      return { valid: false, error: 'duplicate_document_requirement' }
    }
    labels.add(normalized)

    const category = typeof item.category === 'string' ? item.category.trim() : ''
    if (category.length > 80) {
      return { valid: false, error: 'invalid_document_requirement_category' }
    }
    if (item.required !== undefined && typeof item.required !== 'boolean') {
      return { valid: false, error: 'invalid_document_requirement_required' }
    }
    items.push({ label, category: category || null, required: item.required !== false })
  }

  return { valid: true, items }
}

export function calculateDocumentProgress(statuses: readonly DocumentItemStatus[]): DocumentProgress {
  const received = statuses.filter((status) => status === 'received').length
  const observed = statuses.filter((status) => status === 'observed').length
  const notApplicable = statuses.filter((status) => status === 'not_applicable').length
  const applicable = statuses.length - notApplicable
  const pending = statuses.length - received - notApplicable

  return {
    total: statuses.length,
    received,
    pending,
    observed,
    notApplicable,
    applicable,
    percentage: applicable === 0 ? null : Math.round((received / applicable) * 100),
  }
}
