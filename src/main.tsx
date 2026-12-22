import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles.css'

// PMV temporalmente público: se omite el proveedor Auth0 y se muestran
// únicamente los datos de demostración locales. La API conserva sus guards.
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App authEnabled={false} />
  </React.StrictMode>,
)
