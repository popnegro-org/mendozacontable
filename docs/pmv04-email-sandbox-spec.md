# PMV 04 — Notificaciones por email: especificación sandbox

**Producto:** Mendoza Contable. **Estado:** diseño funcional/técnico; no implementado.
**Objetivo:** validar plantillas, destinatarios, programación, trazabilidad e idempotencia sin enviar mensajes reales ni conectar un proveedor.

## Principio de seguridad

El sandbox no debe poder enviar correo, incluso ante una configuración accidental. No incluir SDK SMTP/HTTP de proveedores, credenciales, llamadas de red salientes, DNS lookup, webhooks ni endpoints de entrega. La ejecución sólo produce eventos simulados y una vista previa local.

La activación de comunicaciones reales queda fuera del PMV inicial y requiere decisión explícita, proveedor aprobado, revisión legal/operativa, pruebas de entregabilidad y Human Gate.

## Alcance del sandbox

- Catálogo pequeño de tipos de aviso configurables.
- Plantillas versionadas con asunto y cuerpo texto/HTML.
- Variables permitidas con esquema por plantilla; no interpolar propiedades arbitrarias.
- Vista previa con datos sintéticos, escape HTML y validación de variables faltantes.
- Destinatario de prueba ficticio o dominio reservado `.invalid`; nunca usar emails de clientes reales.
- Programación simulada: fecha/hora y zona IANA explícitas.
- Acción manual «Ejecutar simulación» que no realiza I/O externo.
- Historial append-only de simulaciones, intentos y resultados sintéticos.
- Estados simulados: `queued`, `sent_simulated`, `deferred_simulated`, `bounced_simulated`, `failed_simulated`, `cancelled`.
- Reintentos simulados acotados y visibles, con backoff determinista.
- Clave de idempotencia por tenant/tipo/destinatario lógico/referencia/versión de plantilla.
- Métricas de cola y resultados, siempre rotuladas «simuladas».

## Fuera de alcance

- Envío real, SMTP, APIs de email, dominios remitentes y verificación DNS.
- Lectura o escritura de buzones y contactos.
- Envío masivo, campañas, adjuntos y tracking de aperturas/clics.
- Rebotes reales, listas de supresión reales y webhooks.
- Recordatorios legales automáticos o cálculo de vencimientos fiscales.
- Importar destinatarios desde datos de producción.
- Integración de Auth0 o bypass de autenticación.

## Modelo conceptual (no migrar todavía)

### `notification_templates`
- `id`, `tenant_id`, `template_key`, `version`, `subject`, `body_text`, `body_html`.
- `variables_schema jsonb`, `active`, `created_by`, timestamps.
- Unique tenant/template_key/version. Versiones publicadas inmutables.

### `notification_jobs`
- `id`, `tenant_id`, `template_id`, `template_version`, `notification_type`.
- `recipient_ref` (identificador lógico; no dirección real), `recipient_preview` reservado a datos sintéticos.
- `scheduled_at timestamptz`, `timezone`, `status`, `idempotency_key`.
- `attempt_count`, `next_attempt_at`, `created_by`, timestamps.
- Unique tenant/idempotency_key.

### `notification_events`
- `id`, `tenant_id`, `job_id`, `event_type`, `simulated_outcome`, `attempt`.
- `detail_code`, metadata sanitizada y timestamp.
- Append-only; no almacenar cuerpo completo ni direcciones reales en eventos.

Todas las tablas futuras requerirán FK compuestas por tenant, RLS + FORCE RLS, índices, límites de retención y pruebas de aislamiento. No aplicar migraciones a Neon Production.

## Contrato de simulación

Una función pura recibe:
- plantilla y versión;
- variables ya validadas;
- destinatario ficticio;
- instante programado, instante de simulación y zona IANA;
- escenario simulado explícito (`success`, `deferred`, `bounce`, `failure`).

Devuelve:
- estado simulado;
- asunto/cuerpo renderizados para preview;
- eventos a persistir por una futura capa transaccional;
- clave idempotente;
- próximo intento simulado cuando aplique.

La función no debe leer reloj global, entorno, red, base de datos ni proveedor. Los tiempos se inyectan como parámetros.

## Reintentos simulados

- Máximo 3 intentos totales.
- Backoff determinista configurable, por ejemplo 5 min y 30 min.
- `bounced_simulated` no se reintenta.
- `deferred_simulated` y `failed_simulated` pueden programar el siguiente intento sólo dentro del sandbox.
- La clave de idempotencia evita duplicar el mismo job; los intentos son eventos del job, no nuevos jobs.
- Cancelar no borra historial.

## Privacidad y seguridad

- Fixtures sólo sintéticos; evitar nombres, CUIT, emails o importes de clientes reales.
- Allowlist estricta de variables; rechazar claves desconocidas y valores con tipos incorrectos.
- Escape contextual de HTML y validación de asunto contra CR/LF para evitar inyección de cabeceras.
- Límites de longitud para asunto, cuerpo y variables.
- No registrar tokens, secretos, direcciones reales ni contenido sensible.
- Identidad y tenant siempre derivados de contexto autenticado futuro, nunca del body/query. El usuario indicó no integrar Auth0: no abrir API/UI multi-tenant hasta resolver identidad segura alternativa.

## UX propuesta

1. Editor de plantilla con variables disponibles visibles.
2. Vista previa de asunto y cuerpo con fixture sintético.
3. Panel de programación con zona horaria explícita y etiqueta «Simulación».
4. Confirmación visual antes de ejecutar la simulación, indicando que no se enviará correo.
5. Historial con fecha, tipo, destinatario ficticio, estado simulado e intentos.
6. Filtros por tipo, estado y rango temporal.
7. Estados vacíos, error de validación y job cancelado accesibles; no usar toasts como única comunicación.

## Pruebas de aceptación

- Plantilla rechaza variables no declaradas, faltantes y tipos incorrectos.
- HTML escapado y asunto sin CR/LF.
- Fixtures nunca aceptan destinatarios reales.
- Programación valida fecha y zona IANA.
- Escenarios simulados producen los estados y eventos esperados.
- Idempotencia no crea jobs duplicados.
- Reintentos respetan máximo, backoff y reglas de rebote.
- Cancelar conserva eventos previos.
- No existe módulo cliente SMTP/API, variables de proveedor ni llamada de red en el sandbox.
- Pruebas multi-tenant y RLS se incorporan sólo cuando exista identidad segura.
- UI responsive y accesible, con la palabra «Simulación» persistente.

## Criterios para una futura activación real

Requiere decisión humana separada. No es parte de esta especificación ni se activa automáticamente al completar el sandbox:
- proveedor y dominio remitente aprobados;
- política de consentimiento, bajas y protección de datos;
- credenciales gestionadas fuera del repositorio;
- pruebas de sandbox del proveedor y control de cuotas;
- listas de supresión y gestión de rebotes;
- auditoría, monitorización, retención y plan de rollback;
- autorización expresa antes del primer envío real.

## Decisiones pendientes

- Catálogo inicial de avisos (propuesta: recordatorio de honorarios y solicitud de documentación).
- Si la programación se calcula desde una fecha manual confirmada o se carga manualmente.
- Roles internos autorizados a editar/publicar plantillas y ejecutar simulaciones.
- Retención del historial de simulaciones.
