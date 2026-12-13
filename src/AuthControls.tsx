import { useAuth0 } from '@auth0/auth0-react'

export function AuthControls() {
  const { isAuthenticated, isLoading, user, loginWithRedirect, logout } = useAuth0()

  if (isLoading) return <span className="auth-status">Verificando acceso…</span>

  if (!isAuthenticated) {
    return <button className="auth-button" onClick={() => void loginWithRedirect()}>Iniciar sesión</button>
  }

  return (
    <div className="auth-user">
      <span>{user?.name ?? user?.email ?? 'Usuario autenticado'}</span>
      <button className="auth-button auth-button--secondary" onClick={() => logout({ logoutParams: { returnTo: window.location.origin } })}>Cerrar sesión</button>
    </div>
  )
}
