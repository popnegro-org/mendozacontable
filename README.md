# Martínez Contable — plataforma de gestión interna

Plataforma privada para centralizar clientes, importaciones y preparación de información impositiva del estudio Martínez Contable.

> **Estado:** autenticación Auth0, API multiempresa y esquema PostgreSQL con RLS implementados. Esta rama conecta el panel de clientes con los endpoints reales. La integración ARCA, la persistencia de importaciones y la generación de declaraciones fiscales completas siguen pendientes.

## Stack
- React 18, Vite 6 y TypeScript 5.
- Express 4, Auth0 (JWT RS256) y PostgreSQL/Neon.
- Aislamiento multiempresa mediante membresías y Row-Level Security.
- Vitest y ESLint.

## Desarrollo
Requisitos: Node.js 22 y npm 10 o compatible.

```bash
npm ci
npm run dev
```

En otra terminal: `npm run dev:api`. Configurar las variables locales indicadas en `.env.example`. No conectar previews ni entornos locales a la base de producción.

## API
- `GET /api/health`: estado del proceso.
- `GET /api/ready`: disponibilidad de PostgreSQL.
- `GET /api/auth/me`: identidad del access token validado.
- `GET /api/tenants`: organizaciones asociadas al subject Auth0.
- `GET /api/clients?tenantId=<uuid>`: clientes tras verificar la membresía.
- `POST /api/clients?tenantId=<uuid>`: alta para `owner`, `accountant` y `operator`; `viewer` sólo consulta.

El backend deriva la identidad del JWT verificado. `tenantId` identifica la organización solicitada, pero no concede acceso: se comprueba la membresía antes de establecer el contexto transaccional utilizado por RLS.

## Gestión de clientes
El panel obtiene el access token mediante Auth0, carga las organizaciones del usuario y consulta los clientes de la organización seleccionada. El alta envía razón social, CUIT y email opcional al backend; el servidor valida los datos, aplica permisos y registra auditoría dentro de la transacción. La lista se vuelve a consultar después del alta.

Los estados visibles derivan del campo persistido `active` y la fecha corresponde a `created_at`. No se simula historial de informes. Si el usuario no tiene membresías, no se muestran clientes ficticios ni se crea una organización automáticamente.

## Provisionamiento inicial
La primera organización y su membresía `owner` se crean mediante `npm run provision:tenant`, en una sesión administrativa controlada. Requiere `PROVISIONING_DATABASE_URL`, `TENANT_LEGAL_NAME` y `TENANT_AUTH_SUBJECT`; `TENANT_TAX_ID` es opcional. El comando exige rol administrativo con `BYPASSRLS`, valida datos, registra auditoría y es idempotente. No usar `app_runtime` ni configurar la URL administrativa en Vercel.

## Validaciones
```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

CI aplica el esquema sobre PostgreSQL efímero, prueba provisionamiento sintético e aislamiento RLS. Estas pruebas no modifican Neon Production.

## Alcance y límites
- Implementados: autenticación y autorización multiempresa, API de clientes, panel conectado, importador local CSV/XLSX y motor preliminar de IVA.
- Pendientes: login E2E validado con usuario real, persistencia de importaciones y comprobantes, historial operativo completo, informes fiscales definitivos e integración ARCA.
- Los cálculos preliminares requieren revisión profesional y no constituyen declaraciones definitivas.

## Seguridad
- No solicitar ni almacenar claves fiscales personales.
- No exponer secretos Auth0 ni cadenas de conexión.
- Mantener RLS habilitado y forzado; el rol runtime no debe ser propietario ni tener `BYPASSRLS`.
- Provisionar organizaciones sólo mediante el proceso administrativo controlado.
- No habilitar datos fiscales reales hasta completar la validación E2E de Auth0 y membresías.