import { Auth0Provider } from '@auth0/auth0-react'
import App from './App'
import { auth0Config, isAuth0Configured } from './auth-config'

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
      <App authEnabled />
    </Auth0Provider>
  )
}
