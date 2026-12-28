import { describe, expect, it } from 'vitest'
import {
  createObligation,
  isObligationOverdue,
  monthlyOccurrenceDate,
  monthlyOccurrenceKey,
  transitionObligation,
} from './obligations'

const validInput = {
  title: '  Presentar documentación  ',
  dueDate: '2026-12-30',
  timezone: 'America/Argentina/Mendoza',
  referencePeriod: '202611',
  priority: 'high',
} as const

const created = createObligation(validInput, 'member|owner', '2026-12-01T12:00:00.000Z')

describe('createObligation', () => {
  it('rejects malformed actors and non-ISO timestamps at runtime', () => {
    expect(createObligation(validInput, 42 as unknown as string, '2026-12-01T12:00:00Z')).toEqual({
      valid: false, error: 'invalid_obligation_actor_or_timestamp',
    })
    expect(createObligation(validInput, 'member|owner', 'tomorrow')).toEqual({
      valid: false, error: 'invalid_obligation_actor_or_timestamp',
    })
  })

  it('normalizes a manually confirmed due date and defaults to pending', () => {
    expect(created).toMatchObject({
      valid: true,
      value: {
        obligation: {
          title: 'Presentar documentación',
          dueDate: '2026-12-30',
          timezone: 'America/Argentina/Mendoza',
          status: 'pending',
          createdBy: 'member|owner',
          completedAt: null,
        },
        event: { type: 'created', from: null, to: 'pending', actor: 'member|owner' },
      },
    })
  })

  it.each([
    [{ ...validInput, title: '   ' }, 'invalid_obligation_title'],
    [{ ...validInput, dueDate: '2026-02-30' }, 'invalid_obligation_due_date'],
    [{ ...validInput, timezone: 'Mars/Olympus' }, 'invalid_obligation_timezone'],
    [{ ...validInput, referencePeriod: '2026-1' }, 'invalid_obligation_reference_period'],
    [{ ...validInput, referencePeriod: '202613' }, 'invalid_obligation_reference_period'],
    [{ ...validInput, priority: 'urgent' }, 'invalid_obligation_priority'],
    [{ ...validInput, description: 42 }, 'invalid_obligation_description'],
  ])('rejects invalid input', (input, error) => {
    expect(createObligation(input, 'member|owner', '2026-12-01T12:00:00Z')).toEqual({ valid: false, error })
  })
})

describe('transitionObligation', () => {
  it('rejects malformed obligation objects without throwing', () => {
    expect(transitionObligation(
      { status: 'unknown' } as never,
      'pending',
      'member|operator',
      '2026-12-02T10:00:00Z',
    )).toEqual({ valid: false, error: 'invalid_obligation' })
  })

  it('rejects malformed actors and non-ISO timestamps at runtime', () => {
    if (!created.valid) throw new Error('fixture invalid')
    expect(transitionObligation(created.value.obligation, 'completed', 42 as never, '2026-12-02T10:00:00Z')).toEqual({
      valid: false, error: 'invalid_obligation_actor_or_timestamp',
    })
    expect(transitionObligation(created.value.obligation, 'completed', 'member|owner', 'tomorrow')).toEqual({
      valid: false, error: 'invalid_obligation_actor_or_timestamp',
    })
  })

  it('requires a reason to block or cancel', () => {
    if (!created.valid) throw new Error('fixture invalid')
    expect(transitionObligation(created.value.obligation, 'blocked', 'member|operator', '2026-12-02T10:00:00Z')).toEqual({
      valid: false,
      error: 'obligation_block_reason_required',
    })
  })

  it('rejects a non-string transition reason', () => {
    if (!created.valid) throw new Error('fixture invalid')
    expect(transitionObligation(created.value.obligation, 'blocked', 'member|operator', '2026-12-02T10:00:00Z', 42 as unknown as string)).toEqual({
      valid: false,
      error: 'invalid_obligation_reason',
    })
  })

  it('records completion actor and timestamp and preserves a transition event', () => {
    if (!created.valid) throw new Error('fixture invalid')
    const result = transitionObligation(created.value.obligation, 'completed', 'member|accountant', '2026-12-02T10:00:00Z')
    expect(result).toMatchObject({
      valid: true,
      value: {
        obligation: { status: 'completed', completedBy: 'member|accountant', completedAt: '2026-12-02T10:00:00.000Z' },
        event: { from: 'pending', to: 'completed', actor: 'member|accountant' },
      },
    })
  })

  it('allows reopening completed obligations and clears completion metadata', () => {
    if (!created.valid) throw new Error('fixture invalid')
    const completed = transitionObligation(created.value.obligation, 'completed', 'member|owner', '2026-12-02T10:00:00Z')
    if (!completed.valid) throw new Error('transition invalid')
    const reopened = transitionObligation(completed.value.obligation, 'in_progress', 'member|owner', '2026-12-03T10:00:00Z')
    expect(reopened).toMatchObject({
      valid: true,
      value: { obligation: { status: 'in_progress', completedAt: null, completedBy: null } },
    })
  })

  it('rejects transitions from cancelled obligations', () => {
    if (!created.valid) throw new Error('fixture invalid')
    const cancelled = transitionObligation(created.value.obligation, 'cancelled', 'member|owner', '2026-12-02T10:00:00Z', 'Duplicada')
    if (!cancelled.valid) throw new Error('transition invalid')
    expect(transitionObligation(cancelled.value.obligation, 'pending', 'member|owner', '2026-12-03T10:00:00Z')).toEqual({
      valid: false,
      error: 'invalid_obligation_transition',
    })
  })
})

describe('obligation dates and recurrence keys', () => {
  it('marks only non-terminal obligations overdue using the supplied local date', () => {
    expect(isObligationOverdue({ dueDate: '2026-12-01', status: 'pending' }, '2026-12-02')).toBe(true)
    expect(isObligationOverdue({ dueDate: '2026-12-01', status: 'completed' }, '2026-12-02')).toBe(false)
    expect(isObligationOverdue({ dueDate: '2026-12-03', status: 'blocked' }, '2026-12-02')).toBe(false)
  })

  it('limits monthly recurrence to unambiguous days 1 through 28', () => {
    expect(monthlyOccurrenceDate(2027, 2, 28)).toEqual({ valid: true, value: '2027-02-28' })
    expect(monthlyOccurrenceDate(2027, 2, 29)).toEqual({ valid: false, error: 'invalid_monthly_recurrence_date' })
  })

  it('creates a deterministic idempotency key per tenant, rule and occurrence date', () => {
    expect(monthlyOccurrenceKey('tenant-a', 'rule-1', '2027-02-10')).toBe('tenant-a:rule-1:2027-02-10')
  })
})
