# PMV 03 — Especificación funcional: obligaciones y vencimientos

**Producto:** Mendoza Contable. **Estado:** propuesta funcional; no implementada.
**Objetivo:** organizar tareas y fechas de trabajo confirmadas por el estudio. El sistema no determina obligaciones legales ni calcula vencimientos oficiales.

## Alcance

Incluye:
- Crear obligaciones internas asociadas a clientes activos.
- Título, descripción breve, categoría, período de referencia opcional, fecha objetivo confirmada, responsable interno y prioridad.
- Estados: `pending`, `in_progress`, `blocked`, `completed`, `cancelled`.
- Motivo obligatorio para bloquear o cancelar.
- Fecha y actor de finalización; historial de cambios.
- Agenda y listado cronológico, filtros por cliente, responsable, estado y rango de fechas.
- Indicadores derivados de vencidas, próximas, bloqueadas y completadas.
- Repetición mensual opcional, inactiva por defecto, con día 1–28 y zona IANA explícita.

Excluye:
- Cálculo automático de vencimientos ARCA, ATM u otros organismos.
- Presentaciones, pagos o trámites fiscales.
- Calendarios externos, scraping, WhatsApp y emails.
- Creación automática de obligaciones legales sin confirmación humana.

## Reglas del dominio

- Crear una tarea no implica que exista una obligación legal.
- La fecha objetivo la carga/confirma un usuario autorizado y se muestra como tal.
- Período de referencia opcional; no crea ni modifica `tax_periods`.
- “Vencida” es una condición derivada: fecha local anterior a hoy y estado no terminal.
- `blocked` exige motivo; `cancelled` exige motivo.
- `completed` registra actor y timestamp. Reabrir conserva el evento histórico.
- Prioridades: `low`, `normal`, `high`.
- Zona horaria por defecto: `America/Argentina/Mendoza`, persistida como identificador IANA.
- Las reglas mensuales admiten días 1–28 para evitar ambigüedad de fin de mes.
- Una regla nueva queda inactiva. Al activarla no genera ocurrencias pasadas.
- Cada ocurrencia es una obligación independiente con snapshot del contenido y clave idempotente por tenant/regla/fecha.
- Editar o pausar una regla no modifica ni cancela obligaciones ya generadas.

## UX propuesta

### Agenda
- Selector hoy / próximos 7 días / mes / rango personalizado.
- Resumen de vencidas, próximas, bloqueadas y completadas.
- Lista cronológica con fecha, cliente, título, responsable, prioridad y estado.
- Indicador textual “Fecha confirmada por el estudio”.
- Filtros combinables y estado vacío sin datos ficticios.

### Detalle y edición
- Datos de cliente, fecha objetivo, zona horaria, responsable, prioridad y estado.
- Historial cronológico.
- Acciones contextuales para iniciar, bloquear, completar, reabrir o cancelar.
- Motivo obligatorio para bloquear/cancelar.
- En móvil, tarjetas cronológicas; en desktop, tabla compacta.

## Modelo de datos conceptual (no ejecutar todavía)

### `obligations`
- `id`, `tenant_id`, `client_id`, `title`, `description`, `category`.
- `reference_period char(6) null`, `due_date date`, `timezone text`.
- `assignee_subject text null`, `priority`, `status`, `origin`.
- `recurrence_id null`, `occurrence_key null`, `blocked_reason null`, `cancelled_reason null`.
- `completed_at null`, `completed_by null`, `created_by`, timestamps.
- FK compuesta a cliente por tenant; unique parcial de ocurrencia por tenant/regla/clave.

### `obligation_recurrences`
- Tenant y cliente; snapshot de título, descripción, categoría, responsable y prioridad.
- `local_day between 1 and 28`, `timezone`, `starts_on`, `ends_on null`, `active default false`, actor y timestamps.

### `obligation_events`
- Tenant, obligación, actor, tipo de evento, estado anterior/nuevo, nota, metadata y timestamp.
- FK compuesta a obligación.

Todas las tablas requerirán claves compuestas por tenant, RLS + FORCE RLS, índices y pruebas de aislamiento. La migración deberá revisarse contra el esquema real antes de ejecutarse. No aplicar en Neon Production.

## API propuesta

- `GET /api/obligations?from=&to=&clientId=&assignee=&status=`
- `POST /api/obligations`, `GET /api/obligations/:id`, `PATCH /api/obligations/:id`
- `POST /api/obligations/:id/transitions`
- CRUD de `/api/obligation-recurrences` más acciones activate/pause.

El tenant, actor y rol se derivan de identidad verificada y membership; nunca del cuerpo de la petición. Las operaciones que generan ocurrencias, cambian estados o escriben auditoría son transaccionales.

## Permisos propuestos (pendientes de confirmar)

- owner/accountant: administrar obligaciones y recurrencias.
- operator: crear y actualizar tareas operativas.
- viewer: sólo lectura.
- El responsable asignado debe ser miembro del mismo tenant.

## Seguridad y bloqueo de identidad

El usuario pidió no integrar Auth0. El backend actual depende de middleware Auth0 y falla cerrado si no está configurado. No exponer endpoints ni crear bypasses. La capa de dominio puede desarrollarse con pruebas unitarias; la activación de API/UI con datos reales espera una decisión e implementación de identidad segura alternativa o autorización expresa de integración.

## Pruebas de aceptación

- Validación de títulos, fechas, prioridad, zona horaria y motivos.
- Transiciones válidas/inválidas y auditoría de reapertura.
- Cálculo de vencida por fecha local y estado no terminal.
- Recurrencia mensual día 1–28, idempotencia y snapshot.
- Editar/pausar regla no modifica obligaciones existentes.
- Sin membership no hay acceso; viewer no modifica; tenant A no accede a tenant B.
- Cliente y responsable pertenecen al tenant.
- Error transaccional no deja obligaciones/eventos parciales.
- QA responsive, teclado, foco, filtros, estados vacío/error/éxito.
- No se infieren vencimientos legales ni se envían comunicaciones.

## Criterios de salida

1. CRUD persistente y auditado.
2. Fechas confirmadas y responsables explícitos.
3. Transiciones y permisos validados en servidor y DB.
4. Recurrencias mensuales idempotentes.
5. Aislamiento multi-tenant probado.
6. Agenda accesible y responsive.
7. CI completo exitoso.
8. Sin vencimientos legales inferidos, emails ni operaciones productivas no autorizadas.

## Decisiones para una iteración posterior

Confirmar si el módulo será exclusivamente interno (supuesto actual), catálogo inicial de categorías, asignación sólo a miembros del estudio y mecanismo de identidad sin Auth0.
