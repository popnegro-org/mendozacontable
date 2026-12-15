import { afterEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import { app } from './app'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('API health endpoints', () => {
  it('returns a non-sensitive health response', async () => {
    const response = await request(app).get('/api/health')
    expect(response.status).toBe(200)
    expect(response.body).toEqual({ status: 'ok', service: 'mendoza-contable-api' })
  })

  it('reports database readiness as unavailable when DATABASE_URL is absent', async () => {
    vi.stubEnv('DATABASE_URL', '')
    const response = await request(app).get('/api/ready')
    expect(response.status).toBe(503)
    expect(response.body.reason).toBe('database_not_configured')
  })

  it('fails closed when Auth0 API configuration is missing', async () => {
    vi.stubEnv('AUTH0_ISSUER_BASE_URL', '')
    vi.stubEnv('AUTH0_AUDIENCE', '')
    const response = await request(app).get('/api/auth/me')
    expect(response.status).toBe(503)
    expect(response.body).toEqual({ error: 'authentication_not_configured' })
  })

  it('rejects requests without an Auth0 bearer token', async () => {
    vi.stubEnv('AUTH0_ISSUER_BASE_URL', 'https://example.auth0.com/')
    vi.stubEnv('AUTH0_AUDIENCE', 'https://api.example.com')
    const response = await request(app).get('/api/auth/me')
    expect(response.status).toBe(401)
  })

  it('protects tenant and client data endpoints with Auth0 bearer authentication', async () => {
    vi.stubEnv('AUTH0_ISSUER_BASE_URL', 'https://example.auth0.com/')
    vi.stubEnv('AUTH0_AUDIENCE', 'https://api.example.com')

    const tenants = await request(app).get('/api/tenants')
    const clients = await request(app).get('/api/clients?tenantId=00000000-0000-4000-8000-000000000001')
    const createClient = await request(app)
      .post('/api/clients?tenantId=00000000-0000-4000-8000-000000000001')
      .send({ legalName: 'Cliente de prueba', taxId: '30-12345678-1' })

    expect(tenants.status).toBe(401)
    expect(clients.status).toBe(401)
    expect(createClient.status).toBe(401)
  })

  it('returns JSON for unknown routes', async () => {
    const response = await request(app).get('/api/unknown')
    expect(response.status).toBe(404)
    expect(response.body.error).toBe('not_found')
  })
})
