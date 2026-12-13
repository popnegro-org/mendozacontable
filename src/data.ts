export type ClientStatus = 'Al día' | 'Pendiente' | 'En revisión'

export interface Client {
  id: string
  name: string
  cuit: string
  activity: string
  status: ClientStatus
  lastReport: string
}

// Datos ficticios para validar la interfaz. Nunca representan contribuyentes reales.
export const demoClients: Client[] = [
  { id: 'c-001', name: 'Andes Distribuciones S.A.', cuit: '30-00000001-0', activity: 'Comercio mayorista', status: 'Al día', lastReport: '10 dic 2026' },
  { id: 'c-002', name: 'Cuyo Servicios SRL', cuit: '30-00000002-0', activity: 'Servicios empresariales', status: 'Pendiente', lastReport: '—' },
  { id: 'c-003', name: 'Bodega del Parque S.A.', cuit: '30-00000003-0', activity: 'Elaboración de vinos', status: 'En revisión', lastReport: '09 dic 2026' },
  { id: 'c-004', name: 'Punto Oeste SAS', cuit: '30-00000004-0', activity: 'Venta minorista', status: 'Al día', lastReport: '08 dic 2026' },
  { id: 'c-005', name: 'Logística Mendocina SRL', cuit: '30-00000005-0', activity: 'Transporte y logística', status: 'Al día', lastReport: '05 dic 2026' },
]
