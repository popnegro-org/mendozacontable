export const OBLIGATION_STATUSES = ['pending', 'in_progress', 'blocked', 'completed', 'cancelled'] as const
export const OBLIGATION_PRIORITIES = ['low', 'normal', 'high'] as const

export type ObligationStatus = (typeof OBLIGATION_STATUSES)[number]
export type ObligationPriority = (typeof OBLIGATION_PRIORITIES)[number]

export interface CreateObligationInput {
  title: string
  description?: string | null
  category?: string | null
  referencePeriod?: string | null
  dueDate: string
  timezone: string
  assigneeSubject?: string | null
  priority?: ObligationPriority
}

export interface Obligation {
  title: string
  description: string | null
  category: string | null
  referencePeriod: string | null
  dueDate: string
  timezone: string
  assigneeSubject: string | null
  priority: ObligationPriority
  status: ObligationStatus
  createdBy: string
  createdAt: string
  completedBy: string | null
  completedAt: string | null
  blockedReason: string | null
  cancelledReason: string | null
}

export interface ObligationEvent {
  type: 'created' | 'status_changed'
  actor: string
  at: string
  from: ObligationStatus | null
  to: ObligationStatus
  reason: string | null
}

export type DomainResult<T> = { valid: true; value: T } | { valid: false; error: string }

const MAX_TITLE_LENGTH = 160
const MAX_DESCRIPTION_LENGTH = 2000
const MAX_REASON_LENGTH = 500

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function isTimestamp(value: string): boolean {
  return typeof value === 'string' && /^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,3})?(?:Z|[+-]\\d{2}:\\d{2})$/.test(value) && Number.isFinite(Date.parse(value))
}

function isTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export function createObligation(input: unknown, actor: string, now: string): DomainResult<{ obligation: Obligation; event: ObligationEvent }> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { valid: false, error: 'invalid_obligation' }
  if (typeof actor !== 'string' || !actor.trim() || !isTimestamp(now)) return { valid: false, error: 'invalid_obligation_actor_or_timestamp' }

  const candidate = input as Record<string, unknown>
  const title = typeof candidate.title === 'string' ? candidate.title.trim() : ''
  if (!title || title.length > MAX_TITLE_LENGTH) return { valid: false, error: 'invalid_obligation_title' }

  const description = candidate.description === undefined || candidate.description === null
    ? null
    : typeof candidate.description === 'string' ? candidate.description.trim() : undefined
  if (description === undefined || (description !== null && description.length > MAX_DESCRIPTION_LENGTH)) {
    return { valid: false, error: 'invalid_obligation_description' }
  }

  const category = candidate.category === undefined || candidate.category === null
    ? null
    : typeof candidate.category === 'string' ? candidate.category.trim() : undefined
  if (category === undefined || (category !== null && category.length > 80)) return { valid: false, error: 'invalid_obligation_category' }

  const referencePeriod = candidate.referencePeriod === undefined || candidate.referencePeriod === null
    ? null
    : typeof candidate.referencePeriod === 'string' ? candidate.referencePeriod : undefined
  if (referencePeriod === undefined || (referencePeriod !== null && !/^(?:\d{4})(?:0[1-9]|1[0-2])$/.test(referencePeriod))) {
    return { valid: false, error: 'invalid_obligation_reference_period' }
  }

  if (typeof candidate.dueDate !== 'string' || !isCalendarDate(candidate.dueDate)) {
    return { valid: false, error: 'invalid_obligation_due_date' }
  }
  if (typeof candidate.timezone !== 'string' || !isTimezone(candidate.timezone)) {
    return { valid: false, error: 'invalid_obligation_timezone' }
  }
  if (candidate.assigneeSubject !== undefined && candidate.assigneeSubject !== null &&
      (typeof candidate.assigneeSubject !== 'string' || !candidate.assigneeSubject.trim())) {
    return { valid: false, error: 'invalid_obligation_assignee' }
  }

  const priority = candidate.priority === undefined ? 'normal' : candidate.priority
  if (!OBLIGATION_PRIORITIES.includes(priority as ObligationPriority)) {
    return { valid: false, error: 'invalid_obligation_priority' }
  }

  const timestamp = new Date(now).toISOString()
  const obligation: Obligation = {
    title, description, category, referencePeriod,
    dueDate: candidate.dueDate, timezone: candidate.timezone,
    assigneeSubject: typeof candidate.assigneeSubject === 'string' ? candidate.assigneeSubject.trim() : null,
    priority: priority as ObligationPriority,
    status: 'pending', createdBy: actor, createdAt: timestamp,
    completedBy: null, completedAt: null, blockedReason: null, cancelledReason: null,
  }
  return {
    valid: true,
    value: {
      obligation,
      event: { type: 'created', actor, at: timestamp, from: null, to: 'pending', reason: null },
    },
  }
}

const TRANSITIONS: Record<ObligationStatus, readonly ObligationStatus[]> = {
  pending: ['in_progress', 'blocked', 'completed', 'cancelled'],
  in_progress: ['pending', 'blocked', 'completed', 'cancelled'],
  blocked: ['pending', 'in_progress', 'completed', 'cancelled'],
  completed: ['pending', 'in_progress'],
  cancelled: [],
}

export function transitionObligation(
  obligation: Obligation,
  nextStatus: ObligationStatus,
  actor: string,
  now: string,
  reason?: string | null,
): DomainResult<{ obligation: Obligation; event: ObligationEvent }> {
  if (typeof actor !== 'string' || !actor.trim() || !isTimestamp(now)) return { valid: false, error: 'invalid_obligation_actor_or_timestamp' }
  if (!obligation || typeof obligation !== 'object' || !OBLIGATION_STATUSES.includes(obligation.status)) {
    return { valid: false, error: 'invalid_obligation' }
  }
  if (!OBLIGATION_STATUSES.includes(nextStatus) || !TRANSITIONS[obligation.status].includes(nextStatus)) {
    return { valid: false, error: 'invalid_obligation_transition' }
  }
  if (reason !== undefined && reason !== null && typeof reason !== 'string') {
    return { valid: false, error: 'invalid_obligation_reason' }
  }
  const normalizedReason = typeof reason === 'string' ? reason.trim() : ''
  if ((nextStatus === 'blocked' || nextStatus === 'cancelled') &&
      (!normalizedReason || normalizedReason.length > MAX_REASON_LENGTH)) {
    return { valid: false, error: nextStatus === 'blocked' ? 'obligation_block_reason_required' : 'obligation_cancel_reason_required' }
  }

  const timestamp = new Date(now).toISOString()
  const updated: Obligation = {
    ...obligation,
    status: nextStatus,
    blockedReason: nextStatus === 'blocked' ? normalizedReason : null,
    cancelledReason: nextStatus === 'cancelled' ? normalizedReason : null,
    completedBy: nextStatus === 'completed' ? actor : null,
    completedAt: nextStatus === 'completed' ? timestamp : null,
  }
  return {
    valid: true,
    value: {
      obligation: updated,
      event: {
        type: 'status_changed', actor, at: timestamp,
        from: obligation.status, to: nextStatus,
        reason: normalizedReason || null,
      },
    },
  }
}

/** The caller supplies today's date in the obligation's timezone; no server-local timezone is inferred. */
export function isObligationOverdue(obligation: Pick<Obligation, 'dueDate' | 'status'>, localToday: string): boolean {
  if (!isCalendarDate(localToday)) throw new Error('invalid_local_today')
  return !['completed', 'cancelled'].includes(obligation.status) && obligation.dueDate < localToday
}

export function monthlyOccurrenceDate(year: number, month: number, day: number): DomainResult<string> {
  if (!Number.isInteger(year) || year < 1 || year > 9999 ||
      !Number.isInteger(month) || month < 1 || month > 12 ||
      !Number.isInteger(day) || day < 1 || day > 28) {
    return { valid: false, error: 'invalid_monthly_recurrence_date' }
  }
  return { valid: true, value: `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` }
}

export function monthlyOccurrenceKey(tenantId: string, recurrenceId: string, dueDate: string): string {
  if (!tenantId.trim() || !recurrenceId.trim() || !isCalendarDate(dueDate)) throw new Error('invalid_monthly_occurrence_key')
  return `${tenantId}:${recurrenceId}:${dueDate}`
}
