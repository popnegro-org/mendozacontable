import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import postgres from 'postgres'

export const app = express()

const allowedOrigins = (process.env.WEB_ORIGIN ?? 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

app.disable('x-powered-by')
app.use(helmet())
app.use(cors({ origin: allowedOrigins }))
app.use(express.json({ limit: '1mb' }))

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
