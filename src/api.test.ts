import { afterEach, describe, expect, it, vi } from 'vitest'
import { createClient, listClients, listTenants } from './api'
afterEach(() => vi.restoreAllMocks())
describe('tenant-scoped API client', () => {
  it('loads memberships with the Auth0 bearer token', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ tenants: [{ tenant_id: 'tenant-1', legal_name: 'Estudio QA', tax_id: null, role: 'owner' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    await expect(listTenants('access-token')).resolves.toMatchObject([{ tenant_id: 'tenant-1', role: 'owner' }])
    expect(fetchMock).toHaveBeenCalledWith('/api/tenants', expect.objectContaining({ cache: 'no-store' }))
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Authorization')).toBe('Bearer access-token')
  })
  it('encodes tenant identifiers when listing clients', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ clients: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    await expect(listClients('access-token', 'tenant/with space')).resolves.toEqual([])
    expect(fetchMock).toHaveBeenCalledWith('/api/clients?tenantId=tenant%2Fwith%20space', expect.any(Object))
  })
  it('creates a client and returns the persisted API record', async () => {
    const client = { id: 'client-1', legal_name: 'Cliente QA', tax_id: '30123456781', email: null, active: true, created_at: '2026-12-15T12:00:00Z' }
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ client }), { status: 201, headers: { 'Content-Type': 'application/json' } }))
    await expect(createClient('access-token', 'tenant-1', { legalName: 'Cliente QA', taxId: '30-12345678-1' })).resolves.toEqual(client)
    expect(fetchMock).toHaveBeenCalledWith('/api/clients?tenantId=tenant-1', expect.objectContaining({ method: 'POST', body: JSON.stringify({ legalName: 'Cliente QA', taxId: '30-12345678-1' }) }))
  })
  it('surfaces permission errors to the caller', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ error: 'insufficient_tenant_role' }), { status: 403, headers: { 'Content-Type': 'application/json' } }))
    await expect(createClient('access-token', 'tenant-1', { legalName: 'Cliente QA', taxId: '30-12345678-1' })).rejects.toThrow('insufficient_tenant_role')
  })
})