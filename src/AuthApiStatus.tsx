import { useEffect, useState } from 'react'
import { useAuth0 } from '@auth0/auth0-react'
import { auth0Config } from './auth-config'

type CheckState = { kind: 'pending' | 'success' | 'error'; message: string }

export function AuthApiStatus() {
  const { getAccessTokenSilently } = useAuth0()
  const [state, setState] = useState<CheckState>({
    kind: 'pending',
    message: 'Verificando acceso a la API…',
  })

  useEffect(() => {
    let cancelled = false

    const verifyApiAccess = async () => {
      if (!auth0Config.audience) {
        setState({ kind: 'error', message: 'Falta configurar el audience de Auth0' })
        return
      }

      setState({ kind: 'pending', message: 'Verificando acceso a la API…' })

      try {
        const accessToken = await getAccessTokenSilently({
          authorizationParams: { audience: auth0Config.audience },
        })
        const response = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: 'no-store',
        })

        if (!response.ok) {
          throw new Error(`api_${response.status}`)
        }

        const identity = (await response.json()) as { sub?: string }
        if (!identity.sub) throw new Error('identity_missing')

        if (!cancelled) {
          setState({ kind: 'success', message: 'Sesión y API autenticadas' })
        }
      } catch (error) {
        if (cancelled) return
        const message = error instanceof Error && error.message.startsWith('api_')
          ? `La API rechazó el access token (HTTP ${error.message.slice(4)})`
          : 'No se pudo obtener o validar el access token de Auth0'
        setState({ kind: 'error', message })
      }
    }

    void verifyApiAccess()
    return () => {
      cancelled = true
    }
  }, [getAccessTokenSilently])

  return (
    <div className={`auth-api-check auth-api-check--${state.kind}`} role="status" aria-live="polite">
      <span className="auth-api-check-dot" />
      {state.message}
    </div>
  )
}
