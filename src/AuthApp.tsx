import { Auth0Provider, useAuth0 } from '@auth0/auth0-react'
import App from './App'
import { AuthApiStatus } from './AuthApiStatus'
import { auth0Config, isAuth0Configured } from './auth-config'

function AuthGate() {
  const { isAuthenticated, isLoading, loginWithRedirect, getAccessTokenSilently } = useAuth0()

  if (isLoading) return <main className="auth-gate"><p>Verificando acceso…</p></main>
  if (!isAuthenticated) {
    return (
      <main className="auth-gate">
        <section className="auth-gate-card">
          <div className="brand-mark">M</div>
          <h1>Martínez Contable</h1>
          <p>Ingresá con tu cuenta autorizada para acceder al panel de gestión.</p>
          <button className="auth-button" onClick={() => void loginWithRedirect()}>Iniciar sesión</button>
        </section>
      </main>
    )
  }

  return (
    <>
      <App authEnabled getAccessToken={async () => { const token = await getAccessTokenSilently({ authorizationParams: { audience: auth0Config.audience } }); if (!token) throw new Error('auth_token_unavailable'); return token }} />
      <AuthApiStatus />
    </>
  )
}

export default function AuthApp() {
  if (!isAuth0Configured) return <App authEnabled={false} />

  return (
    <Auth0Provider
      domain={auth0Config.domain}
      clientId={auth0Config.clientId}
      authorizationParams={{
        redirect_uri: window.location.origin,
        ...(auth0Config.audience ? { audience: auth0Config.audience } : {}),
      }}
      useRefreshTokens
      cacheLocation="memory"
    >
      <AuthGate />
    </Auth0Provider>
  )
}
