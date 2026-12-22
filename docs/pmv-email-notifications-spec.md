# Especificación funcional — PMV 04: Notificaciones automáticas por email

**Producto y marca visible:** Mendoza Contable (confirmado).  
**Dominio previsto:** `mendozacontable.com.ar`; no conectado.  
**Estado:** especificación funcional/técnica; no hay proveedor conectado ni envíos habilitados.  
**Objetivo:** automatizar comunicaciones administrativas mensuales del estudio sin convertir el PMV en una plataforma de marketing.

## 1. Problema y resultado esperado

El equipo repite comunicaciones a clientes para recordar honorarios, solicitar documentación y avisar tareas o vencimientos. El PMV debe permitir preparar una comunicación una vez, seleccionar destinatarios, programarla y consultar qué ocurrió con cada email.

El producto reduce trabajo manual, pero no debe decidir si una deuda existe, si un pago fue realizado ni si una fecha fiscal es correcta. Esos datos deben ser mantenidos y confirmados por el estudio.

## 2. Alcance inicial

### Incluido
- Contactos email asociados a clientes existentes.
- Preferencia de contacto y exclusión por dirección.
- Plantillas simples de asunto y cuerpo con variables permitidas.
- Vista previa con datos de muestra y por destinatario.
- Envío individual bajo confirmación del operador.
- Programación de un envío para fecha/hora futura.
- Recordatorios mensuales recurrentes, con fecha y zona horaria explícitas.
- Historial individual por destinatario.
- Estados de aceptación, fallo, rebote y cancelación.
- Reintentos controlados e idempotentes.
- Modo sandbox/simulación sin entregar mensajes reales.

### Excluido
- Campañas de marketing, newsletters y segmentación comercial.
- Secuencias complejas y automatizaciones condicionales.
- WhatsApp/SMS.
- Lectura de respuestas de clientes.
- Conciliación bancaria o detección automática de pagos.
- Tracking de apertura como requisito (no fiable y no necesario).
- Adjuntos.
- Envíos a listas externas o contactos no asociados a clientes.
- Envíos reales en entornos de desarrollo/test.

## 3. Casos de uso

### A. Recordatorio de honorarios
El estudio registra importe, período y fecha de vencimiento confirmados para el cliente. El sistema prepara un email que solicita revisar el pago. No calcula deuda ni interpreta que un pago esté pendiente por ausencia de información.

### B. Solicitud de documentación
Puede iniciarse desde un checklist con ítems pendientes. El mensaje enumera sólo los elementos que el operador revisó y autorizó incluir. La integración automática con el PMV de documentación puede quedar para una iteración posterior; la primera versión permite seleccionar destinatarios y completar variables manualmente.

### C. Aviso de vencimiento/tarea
El operador selecciona una tarea cuya fecha fue revisada. El email informa la fecha y el concepto registrados; no afirma que el cliente deba presentar una declaración si esa obligación no fue confirmada.

## 4. Experiencia y flujo de envío

1. Entrar a “Notificaciones”.
2. Elegir una plantilla activa.
3. Elegir destinatarios desde clientes activos con email válido y contacto habilitado.
4. Completar variables que no provengan de un campo persistido.
5. Revisar resumen: cantidad de destinatarios, direcciones excluidas y datos faltantes.
6. Abrir vista previa individual; el sistema escapa HTML y no ejecuta contenido dinámico.
7. Elegir “Enviar prueba” (sandbox), “Enviar ahora” o “Programar”.
8. Para más de un destinatario, mostrar el resumen final y exigir confirmación explícita.
9. Consultar historial por destinatario y motivo de fallo.

No se debe enviar automáticamente al guardar una plantilla o crear una programación. La activación de una regla requiere una acción deliberada de un usuario autorizado.

## 5. Plantillas y variables

Variables iniciales permitidas:
- `{{client_name}}`
- `{{studio_name}}`
- `{{period}}`
- `{{fee_amount}}`
- `{{due_date}}`
- `{{concept}}`
- `{{contact_email}}`

Reglas:
- Lista blanca de variables; rechazar cualquier variable desconocida.
- No interpolar HTML sin escapar.
- Variables monetarias y fechas deben tener formato explícito y validado.
- Si una variable obligatoria falta, no se encola el envío.
- El contenido renderizado se congela por job para que una edición posterior de la plantilla no cambie un envío ya programado.
- Registrar versión de plantilla y hash del contenido; no registrar tokens ni credenciales.
- La vista previa debe mostrar el resultado real por destinatario antes de confirmar.

## 6. Estados del envío

Estados del job:
- `draft`: preparado, aún no programado.
- `scheduled`: fecha futura confirmada.
- `queued`: listo para procesar.
- `processing`: tomado por un worker.
- `accepted`: el proveedor aceptó la solicitud; no equivale a entrega ni lectura.
- `delivered`: sólo cuando el proveedor informa un evento verificable de entrega.
- `failed`: error transitorio o permanente antes de aceptación.
- `bounced`: el proveedor notificó rebote.
- `cancelled`: cancelado antes del procesamiento.

El estado final de un lote se deriva de sus destinatarios; no reemplaza los resultados individuales. Un webhook posterior puede actualizar `accepted` a `delivered` o `bounced` si el proveedor ofrece un evento verificable. `delivered` no equivale a lectura. Nunca inferir lectura.

## 7. Reglas operativas y de seguridad

### Permisos iniciales
- `owner`: administra plantillas y reglas, ejecuta pruebas sandbox y puede confirmar un envío real individual o masivo cuando exista habilitación explícita del entorno y aprobación humana del contenido/destinatarios.
- `accountant`: administra plantillas y reglas, ejecuta sandbox y puede preparar envíos; sólo confirma envíos reales si el `owner` le delegó expresamente esa capacidad.
- `operator`: consulta historial y puede preparar datos/preview; sólo programa o ejecuta sandbox si recibe permiso explícito. No confirma envíos reales.
- `viewer`: sólo lectura.

Estos permisos son una propuesta inicial y deben confirmarse antes de implementarse. Ningún permiso de aplicación elimina el Human Gate de comunicaciones reales.

- **Modo seguro por defecto:** sin configuración explícita, el sistema opera en sandbox y no entrega mensajes reales. La primera entrega funcional del PMV debe limitarse a sandbox; no habilitar envío real mediante una simple variable o despliegue.
- **Separación de entornos:** credenciales de sandbox y producción no se comparten. El proveedor de producción sólo se habilita mediante configuración protegida del entorno.
- **Human gate de comunicaciones:** todo envío masivo real exige confirmación de una persona autorizada sobre el resumen exacto de destinatarios, asunto y contenido. El despliegue de software no equivale a autorizar emails.
- **Idempotencia:** cada destinatario/ocurrencia tiene una clave única. Reintentar un job nunca genera una segunda entrega intencional.
- **Concurrencia:** reclamar jobs con bloqueo transaccional (`FOR UPDATE SKIP LOCKED`) y lease/timeout para recuperar workers interrumpidos.
- **Reintentos:** sólo para errores transitorios, con backoff exponencial y máximo acotado. Los errores permanentes no se reintentan.
- **No enviar duplicados:** una ocurrencia se identifica por tenant, regla, cliente, destinatario y fecha/período lógico.
- **Exclusiones:** dirección inválida, rebote permanente, baja o exclusión manual impiden nuevas comunicaciones automáticas hasta revisión.
- **Rate limits:** límite por tenant, destinatario y proveedor; limitar tamaño de lote.
- **Zona horaria:** usar inicialmente `America/Argentina/Mendoza`, guardar timestamps UTC y zona IANA explícita para interpretar reglas recurrentes; no asumir zona del navegador.
- **Auditoría:** registrar actor, plantilla/versión, destinatarios, fecha, acción y resultado.
- **Datos mínimos:** no almacenar más datos personales de los necesarios; definir retención de eventos y contenido renderizado.
- **Webhooks:** validar firma, timestamp y tolerancia anti-replay; procesar eventos idempotentemente.
- **Privacidad/legal:** el estudio define base de contacto, textos de identificación, mecanismo de exclusión cuando corresponda y política de retención con asesoramiento adecuado. No tratar un recordatorio operativo como permiso para marketing.

## 8. Modelo de datos propuesto

Las tablas son diseño preliminar. No ejecutar migraciones hasta verificar el esquema real, claves, permisos y RLS.

### `notification_templates`
- `id uuid primary key`, `tenant_id uuid not null`
- `name text not null`, `purpose text not null` (fees, documents, due_date)
- `subject text not null`, `body_html text not null`, `body_text text not null`
- `version integer not null`, `active boolean not null default false`
- `created_by text not null`, timestamps
- Unique `(tenant_id, id)` y `(tenant_id, name, version)`.

### `notification_preferences`
- `id uuid primary key`, `tenant_id uuid not null`, `client_id uuid not null`
- `email text not null`, `enabled boolean not null default true`
- `suppression_reason text null`, `updated_by text not null`, `updated_at timestamptz not null`
- Foreign key compuesta a cliente.
- No asumir que `clients.email` implica autorización para enviar. El registro de preferencia debe validarse antes del primer envío.

### `notification_schedules`
- `id uuid primary key`, `tenant_id uuid not null`, `template_id uuid not null`
- `name text not null`, `purpose text not null`, `schedule_type text not null` (once/monthly)
- `scheduled_at timestamptz null`, `timezone text not null`
- `local_day integer null`, `active boolean not null default false`
- `created_by text not null`, timestamps
- Para una regla mensual, validar el día 1–28 o definir explícitamente el comportamiento para fin de mes. Evitar fechas ambiguas.

### `notification_jobs`
- `id uuid primary key`, `tenant_id uuid not null`, `schedule_id uuid null`
- `client_id uuid not null`, `template_id uuid not null`, `template_version integer not null`
- `recipient_email text not null`, `subject_snapshot text not null`, `body_snapshot text not null`
- `idempotency_key text not null`, `status text not null check (status in ('draft','scheduled','queued','processing','accepted','delivered','failed','bounced','cancelled'))`
- `attempt_count integer not null default 0`, `next_attempt_at timestamptz null`
- `provider_message_id text null`, `last_error_code text null`
- `scheduled_at timestamptz not null`, `processed_at timestamptz null`, timestamps
- Unique `(tenant_id, id)` y `(tenant_id, idempotency_key)`.
- La clave idempotente debe ser estable para la ocurrencia, no cambiar al reintentar.

### `notification_events`
- `id uuid primary key`, `tenant_id uuid not null`, `job_id uuid not null`
- `event_type text not null`, `provider_event_id text null`
- `occurred_at timestamptz not null`, `metadata jsonb not null default '{}'`
- Unique para evitar procesar dos veces el mismo evento del proveedor cuando exista ID.

Todas las tablas deben usar claves foráneas compuestas por tenant, RLS habilitado y FORCE RLS. El rol runtime no puede ser owner ni BYPASSRLS. Las credenciales del proveedor no se almacenan en PostgreSQL ni en el frontend.

## 9. API propuesta

Rutas autenticadas, con autorización de tenant y rol validada en servidor:
- `GET /api/notification-templates`
- `POST /api/notification-templates`
- `PATCH /api/notification-templates/:id`
- `POST /api/notifications/preview`
- `POST /api/notifications/test` — sandbox solamente
- `POST /api/notifications/send` — encola; requiere confirmación explícita y permisos
- `POST /api/notification-schedules`
- `PATCH /api/notification-schedules/:id`
- `POST /api/notification-schedules/:id/cancel`
- `GET /api/notification-jobs?status=&clientId=&from=&to=`
- `POST /api/webhooks/email-provider` — firma verificada; ruta limitada al proveedor

Las rutas de usuario no deben aceptar destinatarios arbitrarios fuera de clientes autorizados. El tenant se deriva de membership, no del cuerpo de la petición.

## 10. Arquitectura de procesamiento

1. La API valida permisos, variables y destinatarios.
2. Una transacción inserta un job por destinatario con clave idempotente.
3. Un worker programado reclama jobs vencidos de forma concurrente segura.
4. Antes de enviar, vuelve a comprobar que el contacto no esté suprimido y que el job siga autorizado.
5. El adaptador del proveedor envía con clave idempotente cuando esté soportada.
6. Se registra el identificador y resultado del proveedor.
7. Webhooks firmados actualizan aceptación, entrega o rebote.
8. Fallos transitorios se reintentan; permanentes pasan a revisión.

La primera implementación puede usar un worker/cron existente en la plataforma elegida; la selección entre Vercel Cron, Cloudflare Workers Cron o una cola administrada se hará después de inspeccionar el hosting y el presupuesto real. No desplegar ni provisionar servicios en esta fase.

## 11. Pruebas requeridas

### Unitarias
- Render seguro de variables permitidas.
- Rechazo de variables desconocidas o ausentes.
- Formato de importes y fechas.
- Cálculo de próxima ocurrencia mensual y zona horaria.
- Clasificación de errores transitorios/permanentes.
- Generación estable de clave idempotente.
- Supresión por rebote o exclusión.

### Integración
- Un usuario sin membership no puede crear jobs.
- Viewer no puede programar ni enviar.
- No se encolan destinatarios fuera del tenant.
- No se encola una dirección inválida o suprimida.
- Un lote genera un job por destinatario.
- Repetir la misma solicitud no duplica jobs.
- Dos workers no procesan el mismo job simultáneamente.
- Un error transitorio se reintenta dentro del máximo configurado.
- Un webhook duplicado no duplica eventos ni transiciones.
- Un rebote permanente bloquea futuros envíos a esa dirección.
- Sandbox no contacta al proveedor de producción.

### QA
- Vista previa desktop/móvil.
- Revisión de asunto, contenido y variables por destinatario.
- Estados programado, en cola, aceptado, fallido, rebotado y cancelado.
- Confirmación de lote y prevención de doble clic.
- Registro e historial comprensibles para operadores.
- Accesibilidad de formularios y mensajes de error.

## 12. Criterios de salida

El PMV no se considera listo hasta que:
1. Plantillas versionadas pueden crearse, editarse, previsualizarse y desactivarse.
2. Sólo se seleccionan clientes con dirección válida y contacto habilitado.
3. En sandbox se prueba el ciclo completo sin entregar mensajes reales.
4. Programación, cancelación y recurrencia se validan con zona horaria.
5. Idempotencia y concurrencia pasan pruebas.
6. Rebotes y exclusiones impiden nuevos envíos.
7. RLS, permisos y auditoría pasan pruebas multi-tenant.
8. Historial muestra el resultado individual por destinatario.
9. CI pasa lint, typecheck, tests y build.
10. Un envío real piloto se habilita únicamente tras aprobación expresa del estudio sobre proveedor, dominio remitente, destinatarios y contenido exacto.

## 13. Decisiones pendientes

- Proveedor transaccional y región/ubicación de procesamiento.
- Dominio remitente y autenticación SPF/DKIM/DMARC, cuando se autorice.
- Límites mensuales de envío y costos.
- Zona horaria y ventana de envío.
- Frecuencia de recordatorios y reglas de fin de mes.
- Origen autorizado de importes/estado de honorarios.
- Preferencias de contacto, exclusiones y retención.
- Roles autorizados a programar y aprobar.
- Textos institucionales y legales aprobados.
