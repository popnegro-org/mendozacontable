import { useMemo, useState } from 'react'
import { Activity, ArrowDownToLine, ArrowUpRight, Bell, Building2, CalendarDays, Check, ChevronDown, CircleHelp, Clock3, FileBarChart2, FileCheck2, FileClock, FileSpreadsheet, LayoutDashboard, Menu, Plus, Search, Settings2, ShieldCheck, Users, WalletCards, X } from 'lucide-react'
import { demoClients, type ClientStatus } from './data'

const statusClass: Record<ClientStatus, string> = { 'Al día': 'status status--ok', Pendiente: 'status status--pending', 'En revisión': 'status status--review' }

function App() {
  const todayLabel = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())
  const formattedToday = todayLabel.charAt(0).toLocaleUpperCase('es-AR') + todayLabel.slice(1)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('Todos')
  const [period, setPeriod] = useState('Noviembre 2026')
  const [selectedClient, setSelectedClient] = useState('')
  const [notice, setNotice] = useState('')
  const [mobileNav, setMobileNav] = useState(false)
  const [importSummary, setImportSummary] = useState<{ name: string; valid: number; invalid: number; duplicates: number } | null>(null)
  const [importError, setImportError] = useState('')

  const filteredClients = useMemo(() => demoClients.filter((client) => {
    const matchesQuery = `${client.name} ${client.cuit}`.toLowerCase().includes(query.toLowerCase())
    return matchesQuery && (status === 'Todos' || client.status === status)
  }), [query, status])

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
        <div className="brand"><div className="brand-mark">M</div><div><strong>Mendoza</strong><span>CONTABLE</span></div><button className="icon-button mobile-close" aria-label="Cerrar menú" onClick={() => setMobileNav(false)}><X size={18} /></button></div>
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
          <div className="profile"><div className="avatar">MC</div><div className="profile-copy"><strong>Mendoza Contable</strong><span>Administrador</span></div><ChevronDown size={16} className="muted-icon" /></div>
        </div>
      </aside>

      {mobileNav && <button className="mobile-backdrop" aria-label="Cerrar navegación" onClick={() => setMobileNav(false)} />}
      <main className="main-content" id="inicio">
        <header className="topbar"><button className="icon-button mobile-menu" aria-label="Abrir menú" onClick={() => setMobileNav(true)}><Menu size={20} /></button><div className="breadcrumb">Estudio <span>/</span> <strong>Resumen</strong></div><div className="topbar-actions"><span className="auth-status">Modo demostración · sin inicio de sesión</span><span className="today-label"><CalendarDays size={15} /> {formattedToday}</span><button className="icon-button notification-button" aria-label="Notificaciones"><Bell size={18} /><i /></button></div></header>
        <div className="page-wrap">
          <section className="welcome-row"><div><div className="eyebrow">PANEL DE GESTIÓN</div><h1>Resumen del estudio</h1><p>Una vista general de tus clientes y tareas impositivas.</p></div><button className="primary-button" onClick={() => document.getElementById('report-client')?.focus()}><Plus size={17} /> Nuevo informe</button></section>

          <section className="metric-grid" aria-label="Indicadores del estudio">
            <article className="metric-card"><div className="metric-top"><span>Clientes registrados</span><span className="metric-icon metric-icon--blue"><Users size={18} /></span></div><div className="metric-value">05</div><div className="metric-foot"><span className="metric-note">Cartera del estudio</span><span className="metric-link">Ver clientes <ArrowUpRight size={13} /></span></div></article>
            <article className="metric-card"><div className="metric-top"><span>Informes generados</span><span className="metric-icon metric-icon--green"><FileCheck2 size={18} /></span></div><div className="metric-value">03</div><div className="metric-foot"><span className="metric-note">Durante diciembre</span><span className="metric-trend"><Activity size={13} /> Actividad reciente</span></div></article>
            <article className="metric-card"><div className="metric-top"><span>Pendientes de revisión</span><span className="metric-icon metric-icon--amber"><Clock3 size={18} /></span></div><div className="metric-value">02</div><div className="metric-foot"><span className="metric-note">Requieren atención</span><span className="metric-link">Revisar <ArrowUpRight size={13} /></span></div></article>
            <article className="metric-card"><div className="metric-top"><span>Conexión ARCA</span><span className="metric-icon metric-icon--slate"><Building2 size={18} /></span></div><div className="metric-value metric-value--text">Sin configurar</div><div className="metric-foot"><span className="metric-note">Entorno de demostración</span><span className="connection-state"><i /> No conectada</span></div></article>
          </section>

          <section className="content-grid">
            <div className="panel clients-panel" id="clientes"><div className="panel-heading"><div><h2>Clientes</h2><p>Listado y estado de seguimiento.</p></div><button className="text-button" onClick={() => setNotice('La gestión completa de clientes se incorporará en la siguiente iteración.')}>Ver todos <ArrowUpRight size={15} /></button></div>
              <div className="table-tools"><label className="search-box"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nombre o CUIT" aria-label="Buscar clientes" /></label><select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filtrar por estado"><option>Todos</option><option>Al día</option><option>Pendiente</option><option>En revisión</option></select></div>
              <div className="table-scroll"><table><thead><tr><th>CLIENTE</th><th>CUIT</th><th>ESTADO</th><th>ÚLTIMO INFORME</th><th aria-label="Acciones" /></tr></thead><tbody>{filteredClients.map((client) => <tr key={client.id}><td><div className="client-cell"><div className="client-avatar">{client.name.split(' ').slice(0, 2).map((part) => part[0]).join('')}</div><div><strong>{client.name}</strong><span>{client.activity}</span></div></div></td><td className="cuit-cell">{client.cuit}</td><td><span className={statusClass[client.status]}>{client.status}</span></td><td className="date-cell">{client.lastReport}</td><td><button className="row-action" aria-label={`Seleccionar ${client.name}`} onClick={() => { setSelectedClient(client.id); document.getElementById('report-client')?.focus() }}><ArrowUpRight size={16} /></button></td></tr>)}</tbody></table>{filteredClients.length === 0 && <div className="empty-state">No hay clientes que coincidan con la búsqueda.</div>}</div>
              <div className="panel-footer"><span>Mostrando {filteredClients.length} de {demoClients.length} clientes de demostración</span><span>Datos ficticios</span></div>
            </div>

            <aside className="panel report-panel" id="informes"><div className="panel-heading"><div><h2>Generar informe</h2><p>Prepará una nueva consulta.</p></div><div className="report-heading-icon"><FileBarChart2 size={19} /></div></div><div className="form-field"><label htmlFor="report-client">Cliente</label><select id="report-client" value={selectedClient} onChange={(event) => setSelectedClient(event.target.value)}><option value="">Seleccionar cliente</option>{demoClients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select></div><div className="form-field"><label htmlFor="report-period">Período fiscal</label><select id="report-period" value={period} onChange={(event) => setPeriod(event.target.value)}><option>Noviembre 2026</option><option>Octubre 2026</option><option>Septiembre 2026</option></select></div><div className="report-includes"><span>EL INFORME INCLUIRÁ</span><div><Check size={15} /> Ventas y compras</div><div><Check size={15} /> IVA débito y crédito</div><div><Check size={15} /> Saldo anterior informado</div></div><button className="primary-button report-button" onClick={requestReport}><FileBarChart2 size={17} /> Preparar informe</button><p className="report-disclaimer"><ShieldCheck size={14} /> La consulta real requiere autorización y conexión habilitada con ARCA.</p></aside>
          </section>

          <section className="panel import-panel" id="importaciones">
            <div className="panel-heading"><div><h2>Importar comprobantes</h2><p>Validación local de archivos exportados desde ARCA.</p></div><div className="report-heading-icon"><FileSpreadsheet size={19} /></div></div>
            <div className="import-content"><div className="import-copy"><strong>Ventas y compras en un solo paso</strong><span>Subí un archivo CSV o XLSX para revisar columnas, importes y comprobantes duplicados antes de incorporarlos al sistema.</span><small>El archivo se procesa en este navegador. Todavía no se guarda ni se envía a un servidor.</small></div><label className="upload-button"><ArrowDownToLine size={16} /> Seleccionar archivo<input type="file" accept=".csv,.xlsx" onChange={(event) => { void handleImport(event.currentTarget.files?.[0]); event.currentTarget.value = '' }} /></label></div>
            {importError && <div className="import-feedback import-feedback--error" role="alert">{importError}</div>}
            {importSummary && <div className="import-result" role="status"><div className="import-result-title"><strong>{importSummary.name}</strong><span>Procesamiento local completado</span></div><div className="import-result-stats"><span><strong>{importSummary.valid}</strong> válidos</span><span><strong>{importSummary.invalid}</strong> observaciones</span><span><strong>{importSummary.duplicates}</strong> duplicados</span></div></div>}
          </section>

          <section className="panel activity-panel" id="historial"><div className="panel-heading"><div><h2>Actividad reciente</h2><p>Últimos movimientos registrados en el panel.</p></div><button className="text-button" onClick={() => setNotice('El historial completo estará disponible cuando se integre la persistencia de datos.')}>Ver historial <ArrowUpRight size={15} /></button></div><div className="activity-list"><div className="activity-item"><div className="activity-icon activity-icon--green"><FileCheck2 size={17} /></div><div className="activity-copy"><strong>Informe preparado · Andes Distribuciones S.A.</strong><span>Período noviembre 2026 · Datos de demostración</span></div><time>Hoy, 10:42</time><span className="activity-tag">Demo</span></div><div className="activity-item"><div className="activity-icon activity-icon--blue"><ArrowDownToLine size={17} /></div><div className="activity-copy"><strong>Archivo importado · Bodega del Parque S.A.</strong><span>Comprobantes de compras · Datos de demostración</span></div><time>Ayer, 16:18</time><span className="activity-tag">Demo</span></div><div className="activity-item"><div className="activity-icon activity-icon--amber"><WalletCards size={17} /></div><div className="activity-copy"><strong>Revisión pendiente · Cuyo Servicios SRL</strong><span>Falta incorporar saldo anterior</span></div><time>09 dic, 11:05</time><span className="activity-tag">Demo</span></div></div></section>
          <footer className="page-footer"><span>Mendoza Contable <span>·</span> Plataforma de gestión interna</span><span>Versión inicial · Entorno de demostración</span></footer>
        </div>
      </main>
      {notice && <div className="notice" role="status"><span>{notice}</span><button aria-label="Cerrar aviso" onClick={() => setNotice('')}><X size={16} /></button></div>}
    </div>
  )
}

export default App
