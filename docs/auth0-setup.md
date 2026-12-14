# Auth0, Vercel y autorización multiempresa

La SPA React/Vite se autentica con Auth0. La API Express valida los access tokens JWT mediante issuer, audience y firma RS256. El backend obtiene la identidad desde el claim `sub`; nunca confía en un subject enviado por el navegador.

## 1. Configuración Auth0

La aplicación web debe ser de tipo **Single Page Application**. La API debe tener como Identifier el audience configurado en Vercel y utilizar **RS256**.

En Auth0 Dashboard → Applications → Applications → SPA → Settings, registrar el alias estable de la rama candidata:

- Allowed Callback URLs: `https://mendozacontable-git-feat-tenant-api-f-a8751b-popnegros-projects.vercel.app`
- Allowed Logout URLs: `https://mendozacontable-git-feat-tenant-api-f-a8751b-popnegros-projects.vercel.app`
- Allowed Web Origins: `https://mendozacontable-git-feat-tenant-api-f-a8751b-popnegros-projects.vercel.app`
- Allowed Origins (CORS): agregar el mismo origen sólo si la configuración del tenant lo requiere.

Las tres URLs se registran sin barra final porque el SDK utiliza `window.location.origin` como `redirect_uri` y como `returnTo` al cerrar sesión. Auth0 compara estos valores de forma exacta. El alias de rama es estable entre deployments; no registrar URLs efímeras `*.vercel.app` de cada build. Para Production, mantener el origen estable `https://mendozacontable.vercel.app` en sus listas correspondientes. No habilitar Production adicionalmente hasta completar la validación de Preview.

## 2. Variables Vercel

Las variables públicas de la SPA están configuradas para Preview:

- `VITE_AUTH0_DOMAIN`: dominio del tenant, sin protocolo.
- `VITE_AUTH0_CLIENT_ID`: Client ID público de la SPA.
- `VITE_AUTH0_AUDIENCE`: Identifier de la API Auth0.

Los valores `VITE_*` forman parte del bundle del navegador y nunca deben contener secretos.

Las variables de backend están restringidas a Preview y a la rama `feat/tenant-api-foundation`:

- `AUTH0_ISSUER_BASE_URL`: issuer del tenant con protocolo y barra final.
- `AUTH0_AUDIENCE`: el mismo Identifier de la API.
- `WEB_ORIGIN`: origen estable de la rama Preview, sin barra final.
- `DATABASE_URL`: connection string sensitive del rol `app_runtime`, apuntando únicamente a la rama Neon aislada `preview/feat/tenant-api-foundation`.

No se comparte `DATABASE_URL` de Production con Preview. La variable administrativa `PROVISIONING_DATABASE_URL` nunca se configura en Vercel.

## 3. API y autorización por tenant

- `GET /api/auth/me`: requiere bearer token válido y devuelve el claim `sub`.
- `GET /api/tenants`: lista las organizaciones asociadas al subject verificado.
- `GET /api/clients?tenantId=<uuid>`: verifica la membresía antes de establecer el contexto transaccional `app.tenant_id` y consultar clientes.
- `POST /api/clients?tenantId=<uuid>`: crea clientes para roles `owner`, `accountant` y `operator`; el rol `viewer` no puede escribir.

El backend establece `app.auth_subject` y `app.tenant_id` mediante `set_config(..., true)` dentro de la transacción. RLS aplica aislamiento en PostgreSQL. El tenant recibido como parámetro no constituye autorización.

El rol de conexión `app_runtime` no es propietario de las tablas, no es superuser y no tiene `BYPASSRLS`.

## 4. Provisionamiento inicial controlado

La primera organización y membresía `owner` se crean fuera de la API con `npm run provision:tenant`. Requiere:

- `PROVISIONING_DATABASE_URL`: connection string administrativo temporal con `BYPASSRLS`.
- `TENANT_LEGAL_NAME`: razón social confirmada.
- `TENANT_AUTH_SUBJECT`: subject exacto devuelto por `GET /api/auth/me`.
- `TENANT_TAX_ID`: CUIT opcional, validado con dígito verificador.

El comando es idempotente para la misma identidad y organización, crea un evento de auditoría y rechaza el rol `app_runtime`. Ejecutarlo sólo desde una sesión administrativa controlada; no guardar ni compartir la connection string. No se ejecutó contra Production.

## 5. Verificación E2E

1. Configurar las URLs permitidas de la SPA en Auth0 Dashboard.
2. Abrir el alias estable Preview e iniciar sesión con un usuario autorizado.
3. Confirmar que la interfaz muestre **“Sesión y API autenticadas”**.
4. Verificar que `GET /api/auth/me` devuelve el subject esperado y que `GET /api/tenants` lista sólo las organizaciones de esa identidad.
5. Comprobar que un usuario sin membresía no accede a clientes y que un miembro `viewer` no puede crear clientes.
6. Repetir las pruebas con dos tenants sintéticos para confirmar aislamiento cruzado.

Sin bearer token, los endpoints protegidos deben responder 401. Un issuer, audience o firma incorrectos también deben rechazarse.

## 6. Límites actuales

La base de Preview está conectada y aislada. La prueba automatizada cubre provisionamiento idempotente, esquema, RLS y autenticación anónima. Falta la sesión interactiva real de Auth0 y la prueba E2E de membresías/clientes con tenants sintéticos.

No se debe habilitar procesamiento fiscal real, importación persistente ni conectores ARCA hasta validar autorización, reglas fiscales, auditoría y revisión profesional.
