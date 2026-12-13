import { app } from '../../../server/app.js'

// Explicit Vercel route for the protected identity endpoint.
// The shared Express app enforces bearer-token validation and returns 401
// for requests without a valid Auth0 access token.
export default app
