import { useState, type FormEvent } from 'react'
import { ArrowLeft, BellRing, CalendarClock, CheckCircle2, Clock3, Mail, RotateCcw, ShieldCheck, XCircle } from 'lucide-react'
import {
  cancelNotificationSimulation,
  simulateNotification,
  type NotificationScenario,
  type NotificationSimulation,
  type NotificationTemplate,
} from '../server/notification-sandbox'

const template: NotificationTemplate = {
  key: 'honorarium-reminder',
  version: 1,
  subject: 'Recordatorio de honorarios · {{period}}',
  bodyText: 'Hola {{client}}, te recordamos que se encuentra pendiente el pago de honorarios por ${{amount}} correspondiente a {{period}}.',
  bodyHtml: '<p>Hola {{client}},</p><p>Te recordamos que se encuentra pendiente el pago de honorarios por <strong>$ {{amount}}</strong> correspondiente a {{period}}.</p>',
  variables: { client: 'string', amount: 'number', period: 'string' },
}

const scenarioLabels: Record<NotificationScenario, string> = {
  success: 'Entrega simulada',
  deferred: 'Demora simulada',
  bounce: 'Rebote simulado',
  failure: 'Falla simulada',
}

type NotificationFormValues = { client: string; recipient: string; period: string; amount: string; scheduledAt: string; scenario: NotificationScenario }

const statusLabels: Record<NotificationSimulation['status'], string> = {
  queued: 'Programada',
  sent_simulated: 'Entregada (simulada)',
  deferred_simulated: 'Diferida (simulada)',
  bounced_simulated: 'Rebotada (simulada)',
  failed_simulated: 'Fallida (simulada)',
  cancelled: 'Cancelada',
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export default function NotificationSandbox() {
  const [client, setClient] = useState('Cliente de demostración')
  const [recipient, setRecipient] = useState('cliente@example.invalid')
  const [period, setPeriod] = useState('Diciembre 2026')
  const [amount, setAmount] = useState('12500')
  const [scenario, setScenario] = useState<NotificationScenario>('success')
  const [scheduledAt, setScheduledAt] = useState('')
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  const [retryValues, setRetryValues] = useState<NotificationFormValues | null>(null)
  const [history, setHistory] = useState<NotificationSimulation[]>([])
  const [error, setError] = useState('')

  const latest = history[history.length - 1] ?? null

  function runSimulation(
    attempt = 1,
    scenarioToRun: NotificationScenario = scenario,
    values: NotificationFormValues = { client, recipient, period, amount, scheduledAt, scenario: scenarioToRun },
  ) {
    setRetryValues(values)
    setError('')
    const now = new Date().toISOString()
    const schedule = values.scheduledAt ? new Date(values.scheduledAt).toISOString() : now
    const result = simulateNotification({
      tenantId: 'tenant-demo-mendoza',
      notificationType: 'honorarium_reminder',
      recipientRef: 'client-demo-001',
      recipientPreview: values.recipient.trim(),
      reference: values.period.trim().toLowerCase().replace(/\s+/g, '-'),
      template,
      variables: { client: values.client.trim(), amount: Number(values.amount), period: values.period.trim() },
      scheduledAt: schedule,
      simulatedAt: now,
      timezone,
      scenario: scenarioToRun,
      attempt,
    })
    if (!result.valid) {
      setError(result.error === 'notification_recipient_must_be_synthetic'
        ? 'Usá una dirección ficticia terminada en .invalid. No se admiten destinatarios reales.'
        : 'No se pudo validar la simulación. Revisá los campos y volvé a intentar.')
      return
    }
    setHistory((current) => [...current, result.value])
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    runSimulation()
  }

  function retry() {
    if (!latest || !retryValues || latest.attempt >= 3) return
    runSimulation(latest.attempt + 1, retryValues.scenario, retryValues)
  }

  function cancel() {
    if (!latest) return
    const result = cancelNotificationSimulation(latest, new Date().toISOString())
    if (!result.valid) {
      setError('Esta simulación ya no admite cancelación.')
      return
    }
    setHistory((current) => [...current.slice(0, -1), result.value])
    setError('')
  }

  return (
    <main className="sandbox-page">
      <header className="sandbox-topbar">
        <a href="/" className="sandbox-back"><ArrowLeft size={16} /> Volver al resumen</a>
        <div className="sandbox-brand"><span className="sandbox-brand-mark">M</span><span><strong>Mendoza Contable</strong><small>ENTORNO DE DEMOSTRACIÓN</small></span></div>
      </header>

      <div className="sandbox-wrap">
        <div className="sandbox-intro">
          <span className="sandbox-eyebrow">PMV 04 · NOTIFICACIONES</span>
          <h1>Sandbox de notificaciones</h1>
          <p>Prepará un recordatorio de honorarios y simulá distintos resultados sin enviar correos ni contactar destinatarios.</p>
        </div>

        <div className="sandbox-safety"><ShieldCheck size={18} /><div><strong>Modo seguro: simulación local</strong><span>No hay conexión SMTP, proveedor, API ni persistencia. Sólo se aceptan direcciones ficticias bajo el dominio .invalid.</span></div></div>

        <div className="sandbox-grid">
          <section className="sandbox-card">
            <div className="sandbox-card-heading"><div className="sandbox-heading-icon"><Mail size={18} /></div><div><h2>Configurar recordatorio</h2><p>Plantilla honorarios · versión 1</p></div></div>
            <form onSubmit={submit} className="sandbox-form">
              <label>Cliente de demostración<input value={client} onChange={(event) => setClient(event.target.value)} required maxLength={120} /></label>
              <label>Destinatario ficticio<input type="email" value={recipient} onChange={(event) => setRecipient(event.target.value)} required maxLength={254} /></label>
              <div className="sandbox-form-row">
                <label>Período<input value={period} onChange={(event) => setPeriod(event.target.value)} required maxLength={40} /></label>
                <label>Honorarios ($)<input type="number" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required /></label>
              </div>
              <label>Resultado a simular<select value={scenario} onChange={(event) => setScenario(event.target.value as NotificationScenario)}>{Object.entries(scenarioLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label>Programar para (opcional)<input type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} /></label>
              <div className="sandbox-timezone">Zona horaria detectada del navegador: <strong>{timezone}</strong></div>
              {error && <p className="sandbox-error" role="alert">{error}</p>}
              <button className="sandbox-primary" type="submit"><BellRing size={16} /> Simular notificación</button>
            </form>
          </section>

          <section className="sandbox-card sandbox-preview">
            <div className="sandbox-card-heading"><div className="sandbox-heading-icon"><CalendarClock size={18} /></div><div><h2>Vista previa</h2><p>Contenido generado localmente</p></div></div>
            <div className="sandbox-preview-label">ASUNTO</div>
            <div className="sandbox-preview-subject">Recordatorio de honorarios · {period || 'Período'}</div>
            <div className="sandbox-preview-label">MENSAJE</div>
            <div className="sandbox-preview-body">Hola {client || 'Cliente'},<br /><br />Te recordamos que se encuentra pendiente el pago de honorarios por <strong>$ {amount || '0'}</strong> correspondiente a {period || 'el período seleccionado'}.<br /><br />Mendoza Contable</div>
            <div className="sandbox-preview-meta"><span>Para: {recipient}</span><span>Plantilla v1 · Datos ficticios</span></div>
          </section>
        </div>

        <section className="sandbox-card sandbox-history">
          <div className="sandbox-card-heading"><div className="sandbox-heading-icon"><Clock3 size={18} /></div><div><h2>Resultado de la simulación</h2><p>Historial temporal de esta sesión del navegador</p></div><span className="sandbox-history-count">{history.length} {history.length === 1 ? 'ejecución' : 'ejecuciones'}</span></div>
          {!latest ? <div className="sandbox-empty">Todavía no hay simulaciones. Completá los datos y ejecutá una prueba.</div> : <div className="sandbox-result">
            <div className="sandbox-result-status"><span className={`sandbox-status-dot sandbox-status-dot--${latest.status}`} /> <strong>{statusLabels[latest.status]}</strong><time>{formatDate(latest.events[latest.events.length - 1].at)}</time></div>
            <div className="sandbox-result-details"><div><span>Destinatario</span><strong>{retryValues?.recipient ?? recipient}</strong></div><div><span>Intento</span><strong>{latest.attempt} / 3</strong></div><div><span>Próximo intento</span><strong>{latest.nextAttemptAt ? formatDate(latest.nextAttemptAt) : 'No programado'}</strong></div></div>
            <div className="sandbox-events">{latest.events.map((event, index) => <div className="sandbox-event" key={`${event.type}-${index}`}><CheckCircle2 size={15} /><span>{event.type === 'queued' ? 'Programación registrada' : event.type === 'retry_scheduled' ? 'Reintento programado' : event.type === 'cancelled' ? 'Simulación cancelada' : 'Intento simulado'} · {event.detailCode}</span><time>{formatDate(event.at)}</time></div>)}</div>
            <div className="sandbox-result-actions">
              {latest.nextAttemptAt && latest.attempt < 3 && latest.status !== 'queued' && <button type="button" className="sandbox-secondary" onClick={retry}><RotateCcw size={14} /> Simular reintento</button>}
              {latest.nextAttemptAt && <button type="button" className="sandbox-secondary" onClick={cancel}><XCircle size={14} /> Cancelar simulación</button>}
            </div>
            <div className="sandbox-idempotency"><span>Clave de idempotencia</span><code>{latest.idempotencyKey}</code></div>
          </div>}
        </section>
        <p className="sandbox-footnote">Los resultados se conservan sólo mientras esta página permanezca abierta. No se envía ningún correo, no se agenda una tarea real y no se guardan datos en el servidor.</p>
      </div>
    </main>
  )
}
