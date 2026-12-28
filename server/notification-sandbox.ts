export const SIMULATED_NOTIFICATION_STATUSES = [
  'queued',
  'sent_simulated',
  'deferred_simulated',
  'bounced_simulated',
  'failed_simulated',
  'cancelled',
] as const

export type SimulatedNotificationStatus = (typeof SIMULATED_NOTIFICATION_STATUSES)[number]
export type NotificationScenario = 'success' | 'deferred' | 'bounce' | 'failure'
export type NotificationVariableType = 'string' | 'number'

export interface NotificationTemplate {
  key: string
  version: number
  subject: string
  bodyText: string
  bodyHtml?: string | null
  variables: Readonly<Record<string, NotificationVariableType>>
}

export interface RenderedNotification {
  subject: string
  bodyText: string
  bodyHtml: string | null
}

export interface SimulationEvent {
  type: 'queued' | 'attempt_simulated' | 'retry_scheduled' | 'cancelled'
  at: string
  attempt: number
  status: SimulatedNotificationStatus
  detailCode: string
  nextAttemptAt: string | null
}

export interface SimulateNotificationInput {
  tenantId: string
  notificationType: string
  recipientRef: string
  recipientPreview: string
  reference: string
  template: NotificationTemplate
  variables: Readonly<Record<string, unknown>>
  scheduledAt: string
  simulatedAt: string
  timezone: string
  scenario: NotificationScenario
  attempt?: number
}

export interface NotificationSimulation {
  status: SimulatedNotificationStatus
  idempotencyKey: string
  rendered: RenderedNotification
  attempt: number
  nextAttemptAt: string | null
  events: SimulationEvent[]
}

export type NotificationResult<T> = { valid: true; value: T } | { valid: false; error: string }

const MAX_SUBJECT_LENGTH = 200
const MAX_BODY_LENGTH = 20_000
const MAX_VARIABLE_LENGTH = 2_000
const MAX_ATTEMPTS = 3
const RETRY_DELAYS_MINUTES = [5, 30] as const
const PLACEHOLDER = /{{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*}}/g

function isValidTimestamp(value: string): boolean {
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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function renderPart(
  source: string,
  variables: Readonly<Record<string, unknown>>,
  schema: Readonly<Record<string, NotificationVariableType>>,
  html: boolean,
): NotificationResult<string> {
  let error: string | null = null
  const rendered = source.replace(PLACEHOLDER, (_match, key: string) => {
    if (!(key in schema)) {
      error = 'notification_variable_not_allowed'
      return ''
    }
    const value = variables[key]
    const type = schema[key]
    if (type === 'string' && (typeof value !== 'string' || value.length > MAX_VARIABLE_LENGTH)) {
      error = 'invalid_notification_variable'
      return ''
    }
    if (type === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) {
      error = 'invalid_notification_variable'
      return ''
    }
    return html ? escapeHtml(String(value)) : String(value)
  })
  if (error) return { valid: false, error }
  return { valid: true, value: rendered }
}

export function renderNotificationTemplate(
  template: NotificationTemplate,
  variables: Readonly<Record<string, unknown>>,
): NotificationResult<RenderedNotification> {
  if (!template || typeof template !== 'object' || !Number.isInteger(template.version) || template.version < 1 ||
      typeof template.key !== 'string' || !template.key.trim()) {
    return { valid: false, error: 'invalid_notification_template' }
  }
  if (typeof template.subject !== 'string' || !template.subject.trim() || template.subject.length > MAX_SUBJECT_LENGTH ||
      /[\r\n]/.test(template.subject)) {
    return { valid: false, error: 'invalid_notification_subject' }
  }
  if (typeof template.bodyText !== 'string' || !template.bodyText.trim() || template.bodyText.length > MAX_BODY_LENGTH ||
      (template.bodyHtml !== undefined && template.bodyHtml !== null &&
       (typeof template.bodyHtml !== 'string' || template.bodyHtml.length > MAX_BODY_LENGTH))) {
    return { valid: false, error: 'invalid_notification_body' }
  }
  if (!variables || typeof variables !== 'object' || Array.isArray(variables) ||
      !template.variables || typeof template.variables !== 'object' || Array.isArray(template.variables)) {
    return { valid: false, error: 'invalid_notification_variables' }
  }

  const declared = Object.keys(template.variables)
  if (Object.keys(variables).some((key) => !declared.includes(key))) {
    return { valid: false, error: 'notification_variable_not_allowed' }
  }
  for (const key of declared) {
    if (!(key in variables)) return { valid: false, error: 'notification_variable_missing' }
    if (!['string', 'number'].includes(template.variables[key])) {
      return { valid: false, error: 'invalid_notification_variable_schema' }
    }
  }

  const subject = renderPart(template.subject, variables, template.variables, false)
  if (!subject.valid) return subject
  const bodyText = renderPart(template.bodyText, variables, template.variables, false)
  if (!bodyText.valid) return bodyText
  if (/[\\r\\n]/.test(subject.value)) return { valid: false, error: 'invalid_notification_subject' }
  const bodyHtml = template.bodyHtml == null
    ? { valid: true as const, value: null }
    : renderPart(template.bodyHtml, variables, template.variables, true)
  if (!bodyHtml.valid) return bodyHtml

  return { valid: true, value: { subject: subject.value, bodyText: bodyText.value, bodyHtml: bodyHtml.value } }
}

export function createNotificationIdempotencyKey(input: Pick<
  SimulateNotificationInput,
  'tenantId' | 'notificationType' | 'recipientRef' | 'reference' | 'template'
>): string {
  const parts = [input.tenantId, input.notificationType, input.recipientRef, input.reference, input.template.key, String(input.template.version)]
  if (parts.some((part) => typeof part !== 'string' || !part.trim())) throw new Error('invalid_notification_idempotency_input')
  return parts.map((part) => encodeURIComponent(part)).join(':')
}

export function simulateNotification(input: SimulateNotificationInput): NotificationResult<NotificationSimulation> {
  if (!input || typeof input !== 'object') return { valid: false, error: 'invalid_notification_simulation' }
  if (!/^[a-zA-Z0-9._:-]{1,120}$/.test(input.tenantId) ||
      !/^[a-zA-Z0-9._:-]{1,80}$/.test(input.notificationType) ||
      !/^[a-zA-Z0-9._:-]{1,160}$/.test(input.recipientRef) ||
      !/^[a-zA-Z0-9._:-]{1,160}$/.test(input.reference)) {
    return { valid: false, error: 'invalid_notification_identity' }
  }
  if (typeof input.recipientPreview !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.invalid$/i.test(input.recipientPreview) ||
      input.recipientPreview.length > 254) {
    return { valid: false, error: 'notification_recipient_must_be_synthetic' }
  }
  if (!isValidTimestamp(input.scheduledAt) || !isValidTimestamp(input.simulatedAt) || !isTimezone(input.timezone)) {
    return { valid: false, error: 'invalid_notification_schedule' }
  }
  if (!['success', 'deferred', 'bounce', 'failure'].includes(input.scenario)) {
    return { valid: false, error: 'invalid_notification_scenario' }
  }
  const attempt = input.attempt ?? 1
  if (!Number.isInteger(attempt) || attempt < 1 || attempt > MAX_ATTEMPTS) {
    return { valid: false, error: 'invalid_notification_attempt' }
  }

  const rendered = renderNotificationTemplate(input.template, input.variables)
  if (!rendered.valid) return rendered
  const idempotencyKey = createNotificationIdempotencyKey(input)
  const simulatedAt = new Date(input.simulatedAt).toISOString()
  if (Date.parse(input.scheduledAt) > Date.parse(input.simulatedAt)) {
    return {
      valid: true,
      value: {
        status: 'queued', idempotencyKey, rendered: rendered.value, attempt: 0, nextAttemptAt: input.scheduledAt,
        events: [{
          type: 'queued', at: simulatedAt, attempt: 0, status: 'queued',
          detailCode: 'scheduled_for_future', nextAttemptAt: input.scheduledAt,
        }],
      },
    }
  }

  const statusByScenario: Record<NotificationScenario, SimulatedNotificationStatus> = {
    success: 'sent_simulated',
    deferred: 'deferred_simulated',
    bounce: 'bounced_simulated',
    failure: 'failed_simulated',
  }
  const status = statusByScenario[input.scenario]
  const retryAllowed = status === 'deferred_simulated' || status === 'failed_simulated'
  const delay = RETRY_DELAYS_MINUTES[attempt - 1]
  const nextAttemptAt = retryAllowed && attempt < MAX_ATTEMPTS
    ? new Date(Date.parse(simulatedAt) + delay * 60_000).toISOString()
    : null
  const events: SimulationEvent[] = [{
    type: 'attempt_simulated', at: simulatedAt, attempt, status,
    detailCode: input.scenario === 'success' ? 'simulated_success' : `simulated_${input.scenario}`,
    nextAttemptAt,
  }]
  if (nextAttemptAt) {
    events.push({
      type: 'retry_scheduled', at: simulatedAt, attempt, status,
      detailCode: 'deterministic_backoff', nextAttemptAt,
    })
  }

  return {
    valid: true,
    value: { status, idempotencyKey, rendered: rendered.value, attempt, nextAttemptAt, events },
  }
}


export function cancelNotificationSimulation(
  simulation: NotificationSimulation,
  cancelledAt: string,
): NotificationResult<NotificationSimulation> {
  if (!simulation || !Array.isArray(simulation.events) || !isValidTimestamp(cancelledAt)) {
    return { valid: false, error: 'invalid_notification_cancellation' }
  }
  if (!['queued', 'deferred_simulated', 'failed_simulated'].includes(simulation.status) || !simulation.nextAttemptAt) {
    return { valid: false, error: 'notification_not_cancellable' }
  }
  const timestamp = new Date(cancelledAt).toISOString()
  const event: SimulationEvent = {
    type: 'cancelled',
    at: timestamp,
    attempt: simulation.attempt,
    status: 'cancelled',
    detailCode: 'simulation_cancelled',
    nextAttemptAt: null,
  }
  return {
    valid: true,
    value: { ...simulation, status: 'cancelled', nextAttemptAt: null, events: [...simulation.events, event] },
  }
}
