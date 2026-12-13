import { describe, expect, it } from 'vitest'
import { demoClients } from './data'

describe('demo client fixtures', () => {
  it('uses unique client identifiers', () => {
    expect(new Set(demoClients.map((client) => client.id)).size).toBe(demoClients.length)
  })

  it('contains only supported follow-up statuses', () => {
    expect(demoClients.every((client) => ['Al día', 'Pendiente', 'En revisión'].includes(client.status))).toBe(true)
  })

  it('uses clearly fictitious CUIT fixtures', () => {
    expect(demoClients.every((client) => client.cuit.startsWith('30-000000'))).toBe(true)
  })
})
