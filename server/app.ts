import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import postgres from 'postgres'
import { auth } from 'express-oauth2-jwt-bearer'
import type { Request, RequestHandler } from 'express'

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
