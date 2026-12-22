import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import postgres from 'postgres'
import { auth } from 'express-oauth2-jwt-bearer'
import type { Request, RequestHandler } from 'express'
import { listTenantMemberships, TenantAccessError, TenantPermissionError, withTenantContext } from './tenant.js'
import { validateClientInput } from './client-validation.js'

export const app = express()

const allowedOrigins = (process.env.WEB_ORIGIN ?? 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

app.disable('x-powered-by')
app.use(helmet())
app.use(cors({ origin: allowedOrigins }))
app.use(express.json({ limit: '1mb' }))

export const requireAuth: RequestHandler = (request, response, next) => {
  const issuerBaseURL = process.env.AUTH0_ISSUER_BASE_URL
  const audience = process.env.AUTH0_AUDIENCE

  if (!issuerBaseURL || !audience) {
    response.status(503).json({ error: 'authentication_not_configured' })
    return
  }

  return auth({ issuerBaseURL, audience, tokenSigningAlg: 'RS256' })(request, response, next)
}

app.get('/api/auth/me', requireAuth, (request, response) => {
  const claims = (request as Request & { auth?: { payload?: { sub?: string } } }).auth
  if (!claims?.payload?.sub) {
    response.status(401).json({ error: 'invalid_identity' })
    return
  }
  response.status(200).json({ sub: claims.payload.sub })
})

app.get('/api/tenants', requireAuth, async (request, response) => {
  const subject = (request as Request & { auth?: { payload?: { sub?: string } } }).auth?.payload?.sub
  const databaseUrl = process.env.DATABASE_URL
  if (!subject) {
    response.status(401).json({ error: 'invalid_identity' })
    return
  }
  if (!databaseUrl) {
    response.status(503).json({ error: 'database_not_configured' })
    return
  }

  try {
    const memberships = await listTenantMemberships(databaseUrl, subject)
    response.status(200).json({ tenants: memberships })
  } catch {
    response.status(503).json({ error: 'tenant_lookup_unavailable' })
  }
})

app.get('/api/clients', requireAuth, async (request, response) => {
  const subject = (request as Request & { auth?: { payload?: { sub?: string } } }).auth?.payload?.sub
  const databaseUrl = process.env.DATABASE_URL
  const tenantId = typeof request.query.tenantId === 'string' ? request.query.tenantId : ''

  if (!subject) {
    response.status(401).json({ error: 'invalid_identity' })
    return
  }
  if (!databaseUrl) {
    response.status(503).json({ error: 'database_not_configured' })
    return
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId)) {
    response.status(400).json({ error: 'invalid_tenant_id' })
    return
  }

  try {
    const clients = await withTenantContext(databaseUrl, subject, tenantId, async (tx) => tx `
      select id, legal_name, tax_id, email, active, created_at
      from clients
      order by legal_name
      limit 500
    `)
    response.status(200).json({ clients })
  } catch (error) {
    if (error instanceof TenantAccessError) {
      response.status(404).json({ error: 'tenant_not_found' })
      return
    }
    response.status(503).json({ error: 'client_lookup_unavailable' })
  }
})

app.post('/api/clients', requireAuth, async (request, response) => {
  const subject = (request as Request & { auth?: { payload?: { sub?: string } } }).auth?.payload?.sub
  const databaseUrl = process.env.DATABASE_URL
  const tenantId = typeof request.query.tenantId === 'string' ? request.query.tenantId : ''

  if (!subject) {
    response.status(401).json({ error: 'invalid_identity' })
    return
  }
  if (!databaseUrl) {
    response.status(503).json({ error: 'database_not_configured' })
    return
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId)) {
    response.status(400).json({ error: 'invalid_tenant_id' })
    return
  }

  const validation = validateClientInput(request.body)
  if (validation.valid === false) {
    response.status(400).json({ error: validation.error })
    return
  }

  try {
    const client = await withTenantContext(databaseUrl, subject, tenantId, async (tx, role) => {
      if (role === 'viewer') throw new TenantPermissionError()
      const [created] = await tx`
        insert into clients (tenant_id, legal_name, tax_id, email)
        values (${tenantId}::uuid, ${validation.value.legalName}, ${validation.value.taxId}, ${validation.value.email})
        returning id, legal_name, tax_id, email, active, created_at
      `
      await tx`
        insert into audit_events (tenant_id, actor_subject, action, resource_type, resource_id)
        values (${tenantId}::uuid, ${subject}, 'client.created', 'client', ${created.id})
      `
      return created
    })
    response.status(201).json({ client })
  } catch (error) {
    if (error instanceof TenantAccessError) {
      response.status(404).json({ error: 'tenant_not_found' })
      return
    }
    if (error instanceof TenantPermissionError) {
      response.status(403).json({ error: 'insufficient_tenant_role' })
      return
    }
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
      response.status(409).json({ error: 'client_already_exists' })
      return
    }
    response.status(503).json({ error: 'client_create_unavailable' })
  }
})

app.get('/api/health', (_request, response) => {
  response.status(200).json({ status: 'ok', service: 'mendoza-contable-api' })
})

app.get('/api/ready', async (_request, response) => {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    response.status(503).json({ status: 'not_ready', reason: 'database_not_configured' })
    return
  }

  const sql = postgres(databaseUrl, { max: 1, connect_timeout: 5 })
  try {
    await sql`select 1`
    response.status(200).json({ status: 'ready', database: 'connected' })
  } catch {
    response.status(503).json({ status: 'not_ready', reason: 'database_unavailable' })
  } finally {
    await sql.end({ timeout: 1 })
  }
})

app.use((_request, response) => {
  response.status(404).json({ error: 'not_found' })
})
