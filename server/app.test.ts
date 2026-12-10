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

  it('returns JSON for unknown routes', async () => {
    const response = await request(app).get('/api/unknown')
    expect(response.status).toBe(404)
    expect(response.body.error).toBe('not_found')
  })
})
