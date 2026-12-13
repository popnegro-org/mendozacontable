# Auth0 y Vercel

La aplicación web es una SPA React/Vite desplegada en Vercel. Auth0 autentica al usuario en el navegador; la API Express valida por separado los access tokens JWT. La interfaz de demostración queda visible solo cuando Auth0 está configurado y existe una sesión. Si las variables públicas no están configuradas, el panel conserva el modo demostración con datos ficticios.

## 1. Crear la aplicación Auth0

En Auth0 Dashboard, crear una aplicación **Single Page Application** y una API identificada por un audience propio, por ejemplo:

`https://api.martinezcontable.com`

Configurar en la aplicación SPA:

- Allowed Callback URLs: URL del Preview de Vercel y dominio final, cada uno terminado en `/`.
- Allowed Logout URLs: las mismas URLs.
- Allowed Web Origins: los mismos orígenes, sin ruta.
- Allowed Origins (CORS): los mismos orígenes si el SDK/API lo requiere.

Para el Preview actual, usar:
- Callback / Logout: `https://mendozacontable-8q1t7badf-popnegros-projects.vercel.app/`
- Web Origin: `https://mendozacontable-8q1t7badf-popnegros-projects.vercel.app`

Añadir también el alias estable de Preview si se utiliza. No registrar URLs efímeras de cada deployment como única callback.

En la API de Auth0, habilitar RS256 y usar el mismo Audience configurado en el frontend y en el backend.

## 2. Variables de Vercel

En **Project → Settings → Environment Variables**, crear para Preview y Production según corresponda:

- `VITE_AUTH0_DOMAIN`: dominio del tenant Auth0, sin `https://`.
- `VITE_AUTH0_CLIENT_ID`: Client ID de la SPA.
- `VITE_AUTH0_AUDIENCE`: Identifier de la API Auth0.

Son variables públicas de configuración del cliente; nunca colocar Client Secret ni AUTH0_SECRET en variables `VITE_*`. Después de guardarlas, generar un nuevo deployment Preview para incorporar los valores al bundle.

## 3. Variables del servidor API

En el entorno donde se ejecute Express (Render u otro Node host), configurar:

- `AUTH0_ISSUER_BASE_URL`: issuer del tenant, con `https://` y barra final.
- `AUTH0_AUDIENCE`: el mismo Identifier de la API.
- `WEB_ORIGIN`: origen del frontend autorizado.

El middleware `requireAuth` valida firma RS256, issuer y audience. `GET /api/auth/me` permite comprobar la identidad autenticada. Sin configuración, responde 503; sin bearer token válido, rechaza la petición. No se debe exponer una ruta de datos fiscales sin este middleware.

## 4. Verificación requerida

1. Configurar los valores reales de Auth0 en Vercel y en el host de API.
2. Probar login, callback, refresh y logout en Preview.
3. Obtener un access token para el audience de la API y comprobar `GET /api/auth/me`.
4. Confirmar que una petición sin token devuelve 401 y que un token con issuer/audience incorrectos es rechazado.
5. Repetir en Production solo después de validar Preview.

La integración de código no configura automáticamente un tenant Auth0 ni crea credenciales. No se han creado secretos ni se han cambiado variables de Vercel porque el proyecto todavía no dispone de los valores reales del tenant.
