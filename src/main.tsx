import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import NotificationSandbox from './NotificationSandbox'
import './styles.css'

// PMV temporalmente público: se omite el proveedor Auth0 y se muestran
// únicamente los datos de demostración locales. La API conserva sus guards.
const isNotificationSandbox = window.location.pathname.replace(/\/+$/, '') === '/notificaciones'
const Root = isNotificationSandbox ? NotificationSandbox : App

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
)
