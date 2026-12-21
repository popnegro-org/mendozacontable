import type { NextFunction, Request, Response } from 'express'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'

const tenantMocks = vi.hoisted(() => ({
  withTenantContext: vi.fn(),
  listTenantMemberships: vi.fn(),
}))

vi.mock('express-oauth2-jwt-bearer', () => ({
  auth: () => (
    req: Request & { auth?: { payload?: { sub?: string } } },
    res: Response,
    next: NextFunction,
  ) => {
    if (req.headers.authorization !== 'Bearer test-token') {
      res.status(401).json({ error: 'unauthorized' })
      return
    }

    Object.assign(req, { auth: { payload: { sub: 'auth0|route-test-user' } } })
    next()
  },
}))

vi.mock('./tenant.js', () => ({
  listTenantMemberships: tenantMocks.listTenantMemberships,
  withTenantContext: tenantMocks.withTenantContext,
  TenantAccessError: class TenantAccessError extends Error {},
  TenantPermissionError: class TenantPermissionError extends Error {},
}))

import { app } from './app'

const tenantId = '00000000-0000-4000-8000-000000000001'
const createdClient = {
  id: '00000000-0000-4000-8000-000000000002',
  legal_name: 'Cliente de prueba S.A.',
  tax_id: '30123456781',
  email: null,
  active: true,
  created_at: '2026-12-21T12:00:00.000Z',
}

function createTransaction(role: 'owner' | 'viewer' = 'owner') {
  const tx = async (strings: TemplateStringsArray) => {
    const query = strings.join(' ').toLowerCase()
    return query.includes('insert into clients') ? [createdClient] : []
  }

  tenantMocks.withTenantContext.mockImplementation(async (...args: unknown[]) => {
    const operation = args[3] as (transaction: typeof tx, membershipRole: string) => Promise<unknown>
    return operation(tx, role)
  })
}

beforeEach(() => {
  vi.stubEnv('AUTH0_ISSUER_BASE_URL', 'https://example.auth0.com/')
  vi.stubEnv('AUTH0_AUDIENCE', 'https://api.example.com')
  vi.stubEnv('DATABASE_URL', 'postgres://test:test@127.0.0.1:5432/test')
  tenantMocks.withTenantContext.mockReset()
  tenantMocks.listTenantMemberships.mockReset()
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('POST /api/clients route contract', () => {
  it('returns HTTP 400 for an invalid CUIT before opening a tenant transaction', async () => {
    const response = await request(app)
      .post(`/api/clients?tenantId=${tenantId}`)
      .set('Authorization', 'Bearer test-token')
      .send({ legalName: 'Cliente de prueba S.A.', taxId: '30-12345678-9' })

    expect(response.status).toBe(400)
    expect(response.body).toEqual({ error: 'invalid_tax_id' })
    expect(tenantMocks.withTenantContext).not.toHaveBeenCalled()
  })

  it('returns HTTP 201 and the created client for valid input', async () => {
    createTransaction()

    const response = await request(app)
      .post(`/api/clients?tenantId=${tenantId}`)
      .set('Authorization', 'Bearer test-token')
      .send({ legalName: 'Cliente de prueba S.A.', taxId: '30-12345678-1' })

    expect(response.status).toBe(201)
    expect(response.body).toEqual({ client: createdClient })
    expect(tenantMocks.withTenantContext).toHaveBeenCalledWith(
      'postgres://test:test@127.0.0.1:5432/test',
      'auth0|route-test-user',
      tenantId,
      expect.any(Function),
    )
  })

  it('returns HTTP 403 when the authenticated membership has viewer role', async () => {
    createTransaction('viewer')

    const response = await request(app)
      .post(`/api/clients?tenantId=${tenantId}`)
      .set('Authorization', 'Bearer test-token')
      .send({ legalName: 'Cliente de prueba S.A.', taxId: '30-12345678-1' })

    expect(response.status).toBe(403)
    expect(response.body).toEqual({ error: 'insufficient_tenant_role' })
  })
})
