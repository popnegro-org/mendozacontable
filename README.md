# Mendoza Contable — PMV

Plataforma privada de Mendoza Contable para centralizar la recopilación, validación y generación de informes impositivos.

> **Estado:** prototipo de interfaz. Los datos visibles son ficticios. No existe conexión operativa con ARCA ni procesamiento fiscal real en esta versión.

## Stack

- React 18 + Vite 6 + TypeScript 5
- CSS responsive y Lucide React
- Vitest para pruebas unitarias
- ESLint 9 para análisis estático

## Requisitos

- Node.js 20.19+ o 22.12+
- npm

## Desarrollo

```bash
npm ci
npm run dev

# En otra terminal
npm run dev:api
```

## API inicial

- `GET /api/health`: estado del proceso API.
- `GET /api/ready`: comprueba disponibilidad de `DATABASE_URL`; responde 503 si no está configurada o no puede conectarse.
- `WEB_ORIGIN`: lista de orígenes web permitidos separados por coma.
- `PORT`: puerto HTTP (por defecto 3001).

La API incluye endpoints de gestión de organizaciones y clientes protegidos por JWT Auth0:
- `GET /api/tenants`: organizaciones asociadas al subject del access token.
- `GET /api/clients?tenantId=<uuid>`: clientes del tenant, después de verificar la membresía dentro de una transacción.
- `POST /api/clients?tenantId=<uuid>`: crea un cliente con CUIT validado y registra el evento de auditoría en la misma transacción; los miembros `viewer` sólo pueden consultar.

El dashboard desplegado actualmente inicia en **modo demostración sin Auth0** y utiliza datos ficticios/locales. Por eso, la disponibilidad de estos endpoints en el backend no significa que el dashboard tenga habilitada la gestión conectada. Para invocarlos se requiere un access token válido y configuración Auth0/servidor compatible. El backend deriva la identidad del JWT verificado; el `tenantId` solicitado nunca se considera autorización y se comprueba contra `memberships`. El contexto `app.auth_subject` y `app.tenant_id` se establece con alcance transaccional para que RLS limite la consulta. No se deben conectar previews a la base de producción.

La creación de clientes está habilitada sólo para miembros `owner`, `accountant` y `operator`. La API no expone edición ni eliminación. Todavía no existe importación persistente ni generación de informes fiscales.

### Alta inicial controlada del estudio

La primera organización y su membresía `owner` se crean mediante un comando administrativo fuera de la API:

```bash
PROVISIONING_DATABASE_URL='(connection string administrativo)' \
TENANT_LEGAL_NAME='Razón social del estudio' \
TENANT_AUTH_SUBJECT='(sub devuelto por GET /api/auth/me)' \
TENANT_TAX_ID='(CUIT opcional)' \
npm run provision:tenant
```

El comando exige un rol administrativo con `BYPASSRLS`, verifica el CUIT cuando se informa, registra `tenant.provisioned` y es idempotente para la misma identidad/organización. **No usar `app_runtime` ni configurar `PROVISIONING_DATABASE_URL` en Vercel.** Ejecutarlo sólo en una sesión administrativa controlada después de confirmar la identidad y los datos legales del estudio. Nunca compartir la connection string.

## Validaciones

El workflow de CI ejecuta lint, typecheck, tests unitarios y build. También inicia PostgreSQL 16 efímero, aplica `db/migrations/0001_initial.sql` y ejecuta `db/tests/rls.sql` para comprobar aislamiento entre organizaciones e integridad cliente/período. Esta prueba no crea ni modifica una base persistente.

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

## Alcance implementado

- Panel de resumen con métricas demostrativas.
- Listado de clientes ficticios con búsqueda y filtro por estado.
- Importador local CSV/XLSX para comprobantes, con normalización, validación básica y detección de duplicados dentro del archivo.
- Selector de cliente y período para iniciar el flujo de informe.
- Avisos explícitos cuando se intenta consultar ARCA sin conexión habilitada.
- Diseño responsive para escritorio y móvil, con soporte de movimiento reducido.
- Pruebas iniciales de integridad de datos de demostración.

## Seguridad del importador XLSX

El parser utiliza la distribución oficial de SheetJS `0.20.3` desde el CDN del mantenedor porque el paquete `xlsx` publicado en npm quedó desactualizado en `0.18.5`. Las opciones de lectura deshabilitan fórmulas, HTML, estilos, macros y archivos embebidos que el flujo no necesita. La interfaz limita los archivos a 10 MB y el parser limita cada hoja a 50.000 comprobantes y 100 columnas. No se deben habilitar importaciones de archivos no confiables con la versión antigua del registro npm.

## Motor preliminar de IVA

Se incorporó `src/fiscalEngine.ts`, un módulo puro que agrega conceptos fiscales previamente clasificados como débito o crédito computable. Conserva por separado los saldos técnicos y de libre disponibilidad anteriores, redondea a centavos, detecta identificadores duplicados y marca conceptos no computables para revisión.

**Límite funcional:** este motor no clasifica comprobantes automáticamente, no determina el impuesto definitivo y no reemplaza la revisión profesional. Los datos de entrada deben provenir de fuentes verificadas y reglas fiscales aprobadas.

## Próximos incrementos

1. Persistencia PostgreSQL y autenticación.
2. Persistencia segura de importaciones y detección de duplicados entre archivos.
3. Modelo normalizado de comprobantes y períodos fiscales.
4. Motor de cálculo fiscal con reglas versionadas y pruebas profesionales.
5. Conectores ARCA habilitados y probados en homologación.
6. Informes exportables y auditoría.

## Seguridad

No solicitar ni almacenar claves fiscales personales. El importador actual procesa archivos localmente en el navegador y no los transmite ni persiste. Los certificados y secretos de integración, cuando corresponda, deberán residir en un gestor de secretos y ser utilizados únicamente por procesos backend autorizados.

## Esquema PostgreSQL (base de persistencia)

Se incorpora `db/migrations/0001_initial.sql` como primera versión del esquema:

- Organizaciones (`tenants`) y membresías por identidad externa.
- Clientes y períodos fiscales.
- Registro de archivos importados con hash SHA-256 para idempotencia.
- Comprobantes normalizados y estado de revisión profesional.
- Eventos de auditoría.
- Claves foráneas compuestas para impedir referencias entre organizaciones y asociar cada comprobante/importación al período fiscal del mismo cliente.
- Validación de períodos `AAAAMM` con meses entre 01 y 12.
- Row-Level Security (RLS) en tablas operativas y lectura de organización limitada a membresías verificadas.

### Condiciones obligatorias antes de habilitar datos reales

1. Aplicar la migración con un rol de administración, nunca con el usuario runtime de la API.
2. Crear un rol runtime que no sea propietario de las tablas y no tenga `BYPASSRLS`.
3. Validar el JWT en backend; establecer `app.auth_subject` con el subject verificado y resolver la membresía.
4. Dentro de cada transacción, establecer `app.tenant_id` con `SET LOCAL` o `set_config(..., true)`; no aceptar ese identificador directamente desde el cliente.
5. Conceder únicamente los permisos SQL necesarios al rol runtime y probar aislamiento entre dos organizaciones.
6. Configurar backups, retención y cifrado antes de cargar información fiscal.

La migración define el esquema y las políticas; las pruebas de CI aplican el esquema sobre PostgreSQL efímero y verifican el aislamiento. Esto no acredita una migración operativa sobre Neon Production. Aunque el backend contiene middleware JWT y endpoints de clientes multiempresa, el dashboard permanece desconectado de ellos mientras se mantenga el modo demostración sin Auth0. No habilitar procesamiento fiscal real hasta completar configuración de autenticación, entorno de base de datos aislado, pruebas E2E y validación profesional. La creación inicial de organizaciones y membresías debe realizarse mediante un flujo administrativo controlado.
