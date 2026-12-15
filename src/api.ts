export interface Tenant { tenant_id: string; legal_name: string; tax_id: string | null; role: 'owner' | 'accountant' | 'operator' | 'viewer' }
export interface ApiClient { id: string; legal_name: string; tax_id: string; email: string | null; active: boolean; created_at: string }
export interface ClientInput { legalName: string; taxId: string; email?: string }

async function request<T>(accessToken: string, path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (init.body) headers.set('Content-Type', 'application/json')
  headers.set('Authorization', 'Bearer ' + accessToken)
  const response = await fetch(path, { ...init, headers, cache: 'no-store' })
  if (!response.ok) { const payload = await response.json().catch(() => ({})) as { error?: string }; throw new Error(payload.error ?? 'api_' + response.status) }
  return response.json() as Promise<T>
}
export async function listTenants(token: string): Promise<Tenant[]> { return (await request<{ tenants: Tenant[] }>(token, '/api/tenants')).tenants }
export async function listClients(token: string, tenantId: string): Promise<ApiClient[]> { return (await request<{ clients: ApiClient[] }>(token, '/api/clients?tenantId=' + encodeURIComponent(tenantId))).clients }
export async function createClient(token: string, tenantId: string, input: ClientInput): Promise<ApiClient> { return (await request<{ client: ApiClient }>(token, '/api/clients?tenantId=' + encodeURIComponent(tenantId), { method: 'POST', body: JSON.stringify(input) })).client }