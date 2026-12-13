# Auth0 y Vercel

La aplicación web es una SPA React/Vite desplegada en Vercel. Auth0 autentica al usuario en el navegador; la API Express valida por separado los access tokens JWT. La interfaz exige una sesión Auth0 cuando las variables públicas están configuradas. Sin ellas, conserva el modo demostración con datos ficticios.

## 1. Aplicación y API Auth0

La SPA debe ser de tipo **Single Page Application**. La API debe usar el Identifier configurado como audience y el algoritmo de firma **RS256**.

En Auth0 Dashboard → Applications → Applications → [SPA] → Settings, registrar el alias estable de la rama candidata:

- Allowed Callback URLs: `https://mendozacontable-git-pmv-validation-candidate-popnegros-projects.vercel.app/`
- Allowed Logout URLs: `https://mendozacontable-git-pmv-validation-candidate-popnegros-projects.vercel.app/`
- Allowed Web Origins: `https://mendozacontable-git-pmv-validation-candidate-popnegros-projects.vercel.app`
- Allowed Origins (CORS): agregar el mismo origen si la configuración del tenant lo requiere.

El alias estable evita tener que actualizar Auth0 en cada nuevo deployment. Para probar una URL de deployment puntual, agregar también su origen exacto temporalmente.

## 2. Variables Vercel

El proyecto `mendozacontable` tiene estas variables configuradas en **Preview exclusivamente**:

- `VITE_AUTH0_DOMAIN`: dominio del tenant, sin protocolo.
- `VITE_AUTH0_CLIENT_ID`: Client ID público de la SPA.
- `VITE_AUTH0_AUDIENCE`: Identifier de la API Auth0.

Se almacenan cifradas en Vercel. Los valores `VITE_*` se incorporan al bundle del navegador y, por tanto, no deben contener secretos. No colocar Client Secret ni tokens en variables `VITE_*`.

Cada cambio de variables requiere un nuevo deployment Preview para incorporarse al bundle. El deployment validado más reciente debe consultarse en Vercel; no usar URLs efímeras antiguas.

## 3. API Express en Vercel

La API Express se publica como función serverless mediante `api/[...path].ts`; las rutas `/api/health`, `/api/ready` y `/api/auth/me` se ejecutan en el mismo proyecto Vercel que la SPA.

En Vercel → Project → Settings → Environment Variables, configurar para **Preview** y restringir a la rama `pmv-validation-candidate`:

- `AUTH0_ISSUER_BASE_URL`: `https://<AUTH0_DOMAIN>/` (con protocolo y barra final).
- `AUTH0_AUDIENCE`: el mismo Identifier de la API.
- `WEB_ORIGIN`: origen del alias estable del frontend, sin barra final.

Estas variables son exclusivas del servidor y no deben llevar prefijo `VITE_`. El middleware `requireAuth` valida firma RS256, issuer y audience. `GET /api/auth/me` permite comprobar la identidad autenticada. Sin configuración responde 503; sin bearer token válido rechaza la petición. La API no expone datos fiscales ni acceso a PostgreSQL hasta implementar autorización multiempresa.

Para Production, configurar estas variables únicamente después de aprobar el paso a producción.

## 4. Verificación requerida

1. Confirmar que el dominio, Client ID y API Identifier pertenecen al mismo tenant y a la SPA/API correctas.
2. Probar login, callback y logout desde el alias estable de Preview.
3. Obtener un access token para el audience de la API y comprobar `GET /api/auth/me`.
4. Confirmar que una petición sin token devuelve 401 y que un token con issuer/audience incorrectos es rechazado.
5. Repetir en Production solo después de validar Preview y autorizar su configuración.

La configuración de Auth0 no completa por sí sola la autorización multiempresa. Antes de habilitar datos fiscales, el backend debe resolver membership/tenant a partir de la identidad autenticada y aplicar controles de acceso y RLS.
