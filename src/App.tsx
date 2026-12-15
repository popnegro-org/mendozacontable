import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Activity, ArrowDownToLine, ArrowUpRight, Bell, Building2, CalendarDays, Check, ChevronDown, CircleHelp, Clock3, FileBarChart2, FileCheck2, FileClock, FileSpreadsheet, LayoutDashboard, Menu, Plus, Search, Settings2, ShieldCheck, Users, WalletCards, X } from 'lucide-react'
import { createClient, listClients, listTenants, type ApiClient, type Tenant } from './api'
import { AuthControls } from './AuthControls'

type ClientStatus = 'Activo' | 'Inactivo'
const statusClass: Record<ClientStatus, string> = { Activo: 'status status--ok', Inactivo: 'status status--pending' }

function App({ authEnabled, getAccessToken }: { authEnabled: boolean; getAccessToken?: () => Promise<string> }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('Todos')
  const [tenants, setTenants] = useState<Tenant[]>([])
  const [selectedTenant, setSelectedTenant] = useState('')
  const [clients, setClients] = useState<ApiClient[]>([])
  const [loadingTenants, setLoadingTenants] = useState(false)
  const [loadingClients, setLoadingClients] = useState(false)
  const [clientError, setClientError] = useState('')
  const [newClientName, setNewClientName] = useState('')
  const [newClientTaxId, setNewClientTaxId] = useState('')
  const [newClientEmail, setNewClientEmail] = useState('')
  const [savingClient, setSavingClient] = useState(false)
  const [period, setPeriod] = useState('Noviembre 2026')
  const [selectedClient, setSelectedClient] = useState('')
  const [notice, setNotice] = useState('')
  const [mobileNav, setMobileNav] = useState(false)
  const [importSummary, setImportSummary] = useState<{ name: string; valid: number; invalid: number; duplicates: number } | null>(null)
  const [importError, setImportError] = useState('')

  useEffect(() => {
    if (!getAccessToken) return
    let cancelled = false
    const loadTenants = async () => {
      setLoadingTenants(true); setClientError('')
      try {
        const records = await listTenants(await getAccessToken())
        if (cancelled) return
        setTenants(records)
        setSelectedTenant((current) => current || records[0]?.tenant_id || '')
        if (!records.length) setClientError('Tu usuario todavía no tiene una organización asignada.')
      } catch (error) {
        if (!cancelled) setClientError(error instanceof Error ? error.message : 'No se pudieron cargar las organizaciones.')
      } finally { if (!cancelled) setLoadingTenants(false) }
    }
    void loadTenants()
    return () => { cancelled = true }
  }, [getAccessToken])

  useEffect(() => {
    if (!getAccessToken || !selectedTenant) { setClients([]); return }
    let cancelled = false
    const loadClients = async () => {
      setLoadingClients(true); setClientError('')
      try {
        const records = await listClients(await getAccessToken(), selectedTenant)
        if (!cancelled) {
          setClients(records)
          setSelectedClient((current) => records.some((client) => client.id === current) ? current : '')
        }
      } catch (error) {
        if (!cancelled) setClientError(error instanceof Error ? error.message : 'No se pudieron cargar los clientes.')
      } finally { if (!cancelled) setLoadingClients(false) }
    }
    void loadClients()
    return () => { cancelled = true }
  }, [getAccessToken, selectedTenant])

  const filteredClients = useMemo(() => clients.filter((client) => {
    const matchesQuery = (client.legal_name + ' ' + client.tax_id).toLowerCase().includes(query.toLowerCase())
    const matchesStatus = status === 'Todos' || (status === 'Activos' ? client.active : !client.active)
    return matchesQuery && matchesStatus
  }), [clients, query, status])

  const submitClient = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!getAccessToken || !selectedTenant) return
    setSavingClient(true); setClientError('')
    try {
      const token = await getAccessToken()
      await createClient(token, selectedTenant, { legalName: newClientName, taxId: newClientTaxId, ...(newClientEmail.trim() ? { email: newClientEmail.trim() } : {}) })
      setClients(await listClients(token, selectedTenant))
      setNewClientName(''); setNewClientTaxId(''); setNewClientEmail('')
      setNotice('Cliente creado correctamente.')
    } catch (error) {
      const code = error instanceof Error ? error.message : ''
      const messages: Record<string, string> = {
        invalid_legal_name: 'Ingresá una razón social válida.',
        invalid_tax_id: 'El CUIT no es válido. Revisá sus 11 dígitos y el verificador.',
        invalid_email: 'El correo electrónico no tiene un formato válido.',
        client_already_exists: 'Ya existe un cliente con ese CUIT en esta organización.',
        insufficient_tenant_role: 'Tu rol no tiene permiso para crear clientes.',
        tenant_not_found: 'No tenés acceso a la organización seleccionada.',
      }
      setClientError(messages[code] ?? 'No se pudo crear el cliente. Intentá nuevamente.')
    } finally { setSavingClient(false) }
  }

  const handleImport = async (file?: File) => {
    if (!file) return
    setImportError('')
    setImportSummary(null)
    if (!/\.(csv|xlsx)$/i.test(file.name)) {
      setImportError('Formato no compatible. Seleccioná un archivo CSV o XLSX.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setImportError('El archivo supera el límite de 10 MB. Dividilo en archivos más pequeños e intentá nuevamente.')
      return
    }
    try {
      const { parseInvoiceWorkbook } = await import('./importer')
      const result = parseInvoiceWorkbook(await file.arrayBuffer())
      setImportSummary({ name: file.name, valid: result.valid.length, invalid: result.issues.length, duplicates: result.duplicates })
      if (result.valid.length === 0 && result.issues.length > 0) setImportError(result.issues[0].message)
    } catch {
      setImportError('No se pudo leer el archivo. Verificá que no esté dañado o protegido con contraseña.')
    }
  }

  const requestReport = () => {
    if (!selectedClient) {
      setNotice('Seleccioná un cliente para preparar la consulta.')
      return
    }
    setNotice('Demostración: la conexión con ARCA todavía no está habilitada. No se realizó ninguna consulta fiscal.')
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? 'sidebar--open' : ''}`}>
        <div className="brand"><div className="brand-mark">M</div><div><strong>Martínez</strong><span>CONTABLE</span></div><button className="icon-button mobile-close" aria-label="Cerrar menú" onClick={() => setMobileNav(false)}><X size={18} /></button></div>
        <div className="workspace-label">ESTUDIO</div>
        <nav className="nav-list" aria-label="Navegación principal">
          <a className="nav-item nav-item--active" href="#inicio"><LayoutDashboard size={18} />Resumen</a>
          <a className="nav-item" href="#clientes"><Users size={18} />Clientes<span className="nav-count">05</span></a>
          <a className="nav-item" href="#informes"><FileBarChart2 size={18} />Informes de IVA</a>
          <a className="nav-item" href="#importaciones"><FileSpreadsheet size={18} />Importaciones</a>
          <a className="nav-item" href="#historial"><FileClock size={18} />Historial</a>
        </nav>
        <div className="sidebar-bottom">
          <div className="connection-card"><div className="connection-icon"><ShieldCheck size={17} /></div><div><strong>Conexiones fiscales</strong><span>Configuración pendiente</span></div><span className="connection-dot" /></div>
          <a className="nav-item" href="#configuracion"><Settings2 size={18} />Configuración</a>
          <a className="nav-item" href="#ayuda"><CircleHelp size={18} />Centro de ayuda</a>
          <div className="profile"><div className="avatar">MC</div><div className="profile-copy"><strong>Martínez Contable</strong><span>Administrador</span></div><ChevronDown size={16} className="muted-icon" /></div>
        </div>
      </aside>

      {mobileNav && <button className="mobile-backdrop" aria-label="Cerrar navegación" onClick={() => setMobileNav(false)} />}
      <main className="main-content" id="inicio">
        <header className="topbar"><button className="icon-button mobile-menu" aria-label="Abrir menú" onClick={() => setMobileNav(true)}><Menu size={20} /></button><div className="breadcrumb">Estudio <span>/</span> <strong>Resumen</strong></div><div className="topbar-actions">{authEnabled ? <AuthControls /> : <span className="auth-status">Acceso Auth0 pendiente de configurar</span>}<span className="today-label"><CalendarDays size={15} /> Jueves, 10 de diciembre de 2026</span><button className="icon-button notification-button" aria-label="Notificaciones"><Bell size={18} /><i /></button></div></header>
        <div className="page-wrap">
          <section className="welcome-row"><div><div className="eyebrow">PANEL DE GESTIÓN</div><h1>Resumen del estudio</h1><p>Una vista general de tus clientes y tareas impositivas.</p></div><button className="primary-button" onClick={() => document.getElementById('report-client')?.focus()}><Plus size={17} /> Nuevo informe</button></section>

          <section className="metric-grid" aria-label="Indicadores del estudio">
            <article className="metric-card"><div className="metric-top"><span>Clientes registrados</span><span className="metric-icon metric-icon--blue"><Users size={18} /></span></div><div className="metric-value">05</div><div className="metric-foot"><span className="metric-note">Cartera del estudio</span><span className="metric-link">Ver clientes <ArrowUpRight size={13} /></span></div></article>
            <article className="metric-card"><div className="metric-top"><span>Informes generados</span><span className="metric-icon metric-icon--green"><FileCheck2 size={18} /></span></div><div className="metric-value">03</div><div className="metric-foot"><span className="metric-note">Durante diciembre</span><span className="metric-trend"><Activity size={13} /> Actividad reciente</span></div></article>
            <article className="metric-card"><div className="metric-top"><span>Pendientes de revisión</span><span className="metric-icon metric-icon--amber"><Clock3 size={18} /></span></div><div className="metric-value">02</div><div className="metric-foot"><span className="metric-note">Requieren atención</span><span className="metric-link">Revisar <ArrowUpRight size={13} /></span></div></article>
            <article className="metric-card"><div className="metric-top"><span>Conexión ARCA</span><span className="metric-icon metric-icon--slate"><Building2 size={18} /></span></div><div className="metric-value metric-value--text">Sin configurar</div><div className="metric-foot"><span className="metric-note">Entorno de demostración</span><span className="connection-state"><i /> No conectada</span></div></article>
          </section>

          <section className="content-grid">
            <div className="panel clients-panel" id="clientes"><div className="panel-heading"><div><h2>Clientes</h2><p>Listado real de la organización seleccionada.</p></div>{tenants.length > 1 && <select aria-label="Organización" value={selectedTenant} onChange={(event) => setSelectedTenant(event.target.value)}>{tenants.map((tenant) => <option key={tenant.tenant_id} value={tenant.tenant_id}>{tenant.legal_name}</option>)}</select>}</div>
              <div className="table-tools"><label className="search-box"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por razón social o CUIT" aria-label="Buscar clientes" /></label><select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filtrar por estado"><option>Todos</option><option>Activos</option><option>Inactivos</option></select></div>
              {clientError && <div className="import-feedback import-feedback--error" role="alert">{clientError}</div>}
              {authEnabled && <form className="table-tools" onSubmit={submitClient} aria-label="Crear cliente">
                <input value={newClientName} onChange={(event) => setNewClientName(event.target.value)} placeholder="Razón social" aria-label="Razón social" maxLength={200} required />
                <input value={newClientTaxId} onChange={(event) => setNewClientTaxId(event.target.value)} placeholder="CUIT (11 dígitos)" aria-label="CUIT" inputMode="numeric" required />
                <input value={newClientEmail} onChange={(event) => setNewClientEmail(event.target.value)} placeholder="Email (opcional)" aria-label="Email" type="email" />
                <button className="primary-button" type="submit" disabled={savingClient || !selectedTenant}>{savingClient ? 'Guardando…' : 'Agregar cliente'}</button>
              </form>}
              <div className="table-scroll"><table><thead><tr><th>CLIENTE</th><th>CUIT</th><th>ESTADO</th><th>FECHA DE ALTA</th><th aria-label="Acciones" /></tr></thead><tbody>{filteredClients.map((client) => {
                const clientStatus: ClientStatus = client.active ? 'Activo' : 'Inactivo'
                return <tr key={client.id}><td><div className="client-cell"><div className="client-avatar">{client.legal_name.split(' ').slice(0, 2).map((part) => part[0]).join('')}</div><div><strong>{client.legal_name}</strong><span>{client.email || 'Sin correo informado'}</span></div></div></td><td className="cuit-cell">{client.tax_id}</td><td><span className={statusClass[clientStatus]}>{clientStatus}</span></td><td className="date-cell">{new Date(client.created_at).toLocaleDateString('es-AR')}</td><td><button className="row-action" aria-label={`Seleccionar ${client.legal_name}`} onClick={() => { setSelectedClient(client.id); document.getElementById('report-client')?.focus() }}><ArrowUpRight size={16} /></button></td></tr>
              })}</tbody></table>{(loadingTenants || loadingClients) ? <div className="empty-state">Cargando datos de la organización…</div> : filteredClients.length === 0 && <div className="empty-state">{authEnabled ? 'No hay clientes para mostrar en esta organización.' : 'Iniciá sesión para consultar los clientes reales.'}</div>}</div>
              <div className="panel-footer"><span>Mostrando {filteredClients.length} de {clients.length} clientes</span><span>{tenants.find((tenant) => tenant.tenant_id === selectedTenant)?.legal_name ?? 'Sin organización'}</span></div>
            </div>

            <aside className="panel report-panel" id="informes"><div className="panel-heading"><div><h2>Generar informe</h2><p>Prepará una nueva consulta.</p></div><div className="report-heading-icon"><FileBarChart2 size={19} /></div></div><div className="form-field"><label htmlFor="report-client">Cliente</label><select id="report-client" value={selectedClient} onChange={(event) => setSelectedClient(event.target.value)}><option value="">Seleccionar cliente</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.legal_name}</option>)}</select></div><div className="form-field"><label htmlFor="report-period">Período fiscal</label><select id="report-period" value={period} onChange={(event) => setPeriod(event.target.value)}><option>Noviembre 2026</option><option>Octubre 2026</option><option>Septiembre 2026</option></select></div><div className="report-includes"><span>EL INFORME INCLUIRÁ</span><div><Check size={15} /> Ventas y compras</div><div><Check size={15} /> IVA débito y crédito</div><div><Check size={15} /> Saldo anterior informado</div></div><button className="primary-button report-button" onClick={requestReport}><FileBarChart2 size={17} /> Preparar informe</button><p className="report-disclaimer"><ShieldCheck size={14} /> La consulta real requiere autorización y conexión habilitada con ARCA.</p></aside>
          </section>

          <section className="panel import-panel" id="importaciones">
            <div className="panel-heading"><div><h2>Importar comprobantes</h2><p>Validación local de archivos exportados desde ARCA.</p></div><div className="report-heading-icon"><FileSpreadsheet size={19} /></div></div>
            <div className="import-content"><div className="import-copy"><strong>Ventas y compras en un solo paso</strong><span>Subí un archivo CSV o XLSX para revisar columnas, importes y comprobantes duplicados antes de incorporarlos al sistema.</span><small>El archivo se procesa en este navegador. Todavía no se guarda ni se envía a un servidor.</small></div><label className="upload-button"><ArrowDownToLine size={16} /> Seleccionar archivo<input type="file" accept=".csv,.xlsx" onChange={(event) => { void handleImport(event.currentTarget.files?.[0]); event.currentTarget.value = '' }} /></label></div>
            {importError && <div className="import-feedback import-feedback--error" role="alert">{importError}</div>}
            {importSummary && <div className="import-result" role="status"><div className="import-result-title"><strong>{importSummary.name}</strong><span>Procesamiento local completado</span></div><div className="import-result-stats"><span><strong>{importSummary.valid}</strong> válidos</span><span><strong>{importSummary.invalid}</strong> observaciones</span><span><strong>{importSummary.duplicates}</strong> duplicados</span></div></div>}
          </section>

          <section className="panel activity-panel" id="historial"><div className="panel-heading"><div><h2>Actividad reciente</h2><p>Últimos movimientos registrados en el panel.</p></div><button className="text-button" onClick={() => setNotice('El historial completo estará disponible cuando se integre la persistencia de datos.')}>Ver historial <ArrowUpRight size={15} /></button></div><div className="activity-list"><div className="activity-item"><div className="activity-icon activity-icon--green"><FileCheck2 size={17} /></div><div className="activity-copy"><strong>Informe preparado · Andes Distribuciones S.A.</strong><span>Período noviembre 2026 · Datos de demostración</span></div><time>Hoy, 10:42</time><span className="activity-tag">Demo</span></div><div className="activity-item"><div className="activity-icon activity-icon--blue"><ArrowDownToLine size={17} /></div><div className="activity-copy"><strong>Archivo importado · Bodega del Parque S.A.</strong><span>Comprobantes de compras · Datos de demostración</span></div><time>Ayer, 16:18</time><span className="activity-tag">Demo</span></div><div className="activity-item"><div className="activity-icon activity-icon--amber"><WalletCards size={17} /></div><div className="activity-copy"><strong>Revisión pendiente · Cuyo Servicios SRL</strong><span>Falta incorporar saldo anterior</span></div><time>09 dic, 11:05</time><span className="activity-tag">Demo</span></div></div></section>
          <footer className="page-footer"><span>Martínez Contable <span>·</span> Plataforma de gestión interna</span><span>Versión inicial · Entorno de demostración</span></footer>
        </div>
      </main>
      {notice && <div className="notice" role="status"><span>{notice}</span><button aria-label="Cerrar aviso" onClick={() => setNotice('')}><X size={16} /></button></div>}
    </div>
  )
}

export default App
