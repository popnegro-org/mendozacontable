import { app } from '../server/app.js'

// Vercel catch-all function keeps the existing Express route paths (/api/*).
// Authentication remains enforced by the server-side JWT middleware.
export default app
