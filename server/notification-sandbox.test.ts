import { describe, expect, it } from 'vitest'
import {
  cancelNotificationSimulation,\n  createNotificationIdempotencyKey,
  renderNotificationTemplate,
  simulateNotification,
  type NotificationTemplate,
} from './notification-sandbox'

const template: NotificationTemplate = {
  key: 'honorarium-reminder',
  version: 2,
  subject: 'Recordatorio {{month}}',
  bodyText: 'Hola {{client}}, saldo {{amount}}',
  bodyHtml: '<p>Hola {{client}}</p>',
  variables: { month: 'string', client: 'string', amount: 'number' },
}

const base = {
  tenantId: 'tenant-demo',
  notificationType: 'honorarium_reminder',
  recipientRef: 'client-demo-01',
  recipientPreview: 'cliente@example.invalid',
  reference: '2026-12',
  template,
  variables: { month: 'diciembre', client: '<script>alert(1)</script>', amount: 12500 },
  scheduledAt: '2026-12-20T12:00:00.000Z',
  simulatedAt: '2026-12-20T12:00:00.000Z',
  timezone: 'America/Argentina/Mendoza',
  scenario: 'success' as const,
}

describe('renderNotificationTemplate', () => {
  it('renders allowlisted variables and escapes HTML contextually', () => {
    expect(renderNotificationTemplate(template, base.variables)).toEqual({
      valid: true,
      value: {
        subject: 'Recordatorio diciembre',
        bodyText: 'Hola <script>alert(1)</script>, saldo 12500',
        bodyHtml: '<p>Hola &lt;script&gt;alert(1)&lt;/script&gt;</p>',
      },
    })
  })

  it('rejects missing, unknown and incorrectly typed variables', () => {
    expect(renderNotificationTemplate(template, { month: 'diciembre', client: 'Ana' })).toEqual({
      valid: false, error: 'notification_variable_missing',
    })
    expect(renderNotificationTemplate(template, { ...base.variables, cuit: '20-123' })).toEqual({
      valid: false, error: 'notification_variable_not_allowed',
    })
    expect(renderNotificationTemplate(template, { ...base.variables, amount: '12500' })).toEqual({
      valid: false, error: 'invalid_notification_variable',
    })
  })

  it('rejects header injection introduced by a variable and timezone-naive timestamps', () => {
    expect(renderNotificationTemplate({ ...template, subject: 'Hola {{client}}' }, {
      ...base.variables, client: 'Ana\\r\\nBcc: victim@example.com',
    })).toEqual({ valid: false, error: 'invalid_notification_subject' })
    expect(simulateNotification({ ...base, scheduledAt: '2026-12-20T12:00:00', simulatedAt: '2026-12-20T12:00:00' })).toEqual({
      valid: false, error: 'invalid_notification_schedule',
    })
  })

  it('rejects header injection and invalid templates', () => {
    expect(renderNotificationTemplate({ ...template, subject: 'Hola\\r\\nBcc: victim@example.com' }, base.variables)).toEqual({
      valid: false, error: 'invalid_notification_subject',
    })
    expect(renderNotificationTemplate({ ...template, bodyText: 'x'.repeat(20_001) }, base.variables)).toEqual({
      valid: false, error: 'invalid_notification_body',
    })
  })
})

describe('simulateNotification', () => {
  it('creates only a synthetic, deterministic simulation', () => {
    const result = simulateNotification(base)
    expect(result).toMatchObject({
      valid: true,
      value: {
        status: 'sent_simulated',
        attempt: 1,
        nextAttemptAt: null,
        events: [{ type: 'attempt_simulated', detailCode: 'simulated_success' }],
      },
    })
  })

  it('rejects real recipient addresses and invalid schedules', () => {
    expect(simulateNotification({ ...base, recipientPreview: 'cliente@gmail.com' })).toEqual({
      valid: false, error: 'notification_recipient_must_be_synthetic',
    })
    expect(simulateNotification({ ...base, timezone: 'Mars/Olympus' })).toEqual({
      valid: false, error: 'invalid_notification_schedule',
    })
  })

  it('queues future schedules without executing an attempt', () => {
    const result = simulateNotification({ ...base, scheduledAt: '2026-12-21T12:00:00Z' })
    expect(result).toMatchObject({
      valid: true,
      value: { status: 'queued', attempt: 0, events: [{ type: 'queued', detailCode: 'scheduled_for_future' }] },
    })
  })

  it('uses bounded deterministic backoff for deferred and failed simulations', () => {
    const deferred = simulateNotification({ ...base, scenario: 'deferred', attempt: 1 })
    expect(deferred).toMatchObject({
      valid: true,
      value: {
        status: 'deferred_simulated',
        nextAttemptAt: '2026-12-20T12:05:00.000Z',
        events: [{ type: 'attempt_simulated' }, { type: 'retry_scheduled' }],
      },
    })
    const finalFailure = simulateNotification({ ...base, scenario: 'failure', attempt: 3 })
    expect(finalFailure).toMatchObject({
      valid: true, value: { status: 'failed_simulated', nextAttemptAt: null, events: [{ type: 'attempt_simulated' }] },
    })
  })

  it('cancels queued retries without deleting the existing simulation history', () => {
    const deferred = simulateNotification({ ...base, scenario: 'deferred' })
    if (!deferred.valid) throw new Error('fixture simulation invalid')
    const cancelled = cancelNotificationSimulation(deferred.value, '2026-12-20T12:01:00.000Z')
    expect(cancelled).toMatchObject({
      valid: true,
      value: {
        status: 'cancelled',
        nextAttemptAt: null,
        events: [
          { type: 'attempt_simulated', status: 'deferred_simulated' },
          { type: 'retry_scheduled', status: 'deferred_simulated' },
          { type: 'cancelled', status: 'cancelled', detailCode: 'simulation_cancelled' },
        ],
      },
    })
  })

  it('never retries a simulated bounce and caps attempts at three', () => {
    expect(simulateNotification({ ...base, scenario: 'bounce' })).toMatchObject({
      valid: true, value: { status: 'bounced_simulated', nextAttemptAt: null },
    })
    expect(simulateNotification({ ...base, scenario: 'failure', attempt: 4 })).toEqual({
      valid: false, error: 'invalid_notification_attempt',
    })
  })

  it('derives idempotency from tenant, type, recipient reference, business reference and template version', () => {
    const identity = { tenantId: base.tenantId, notificationType: base.notificationType, recipientRef: base.recipientRef, reference: base.reference, template }
    const first = createNotificationIdempotencyKey(identity)
    expect(first).toBe(createNotificationIdempotencyKey({ ...identity }))
    expect(first).not.toBe(createNotificationIdempotencyKey({ ...identity, tenantId: 'tenant-other' }))
    expect(first).not.toBe(createNotificationIdempotencyKey({ ...identity, template: { ...template, version: 3 } }))
  })
})
