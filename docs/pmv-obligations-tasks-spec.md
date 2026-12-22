# Especificación funcional — PMV 03: Obligaciones y vencimientos

**Producto y marca visible:** Mendoza Contable (confirmado).  
**Dominio previsto:** mendozacontable.com.ar; no conectado.  
**Estado:** especificación funcional/técnica preliminar; sin implementación ni calendario fiscal automático.

## 1. Objetivo

Centralizar las tareas mensuales que el equipo del estudio debe realizar para cada cliente, con responsable, fecha objetivo y estado. El PMV funciona como tablero de trabajo interno, no como fuente autónoma de normativa fiscal.

## 2. Alcance

### Incluido
- Crear tareas manuales asociadas a un cliente y período.
- Crear plantillas de tareas recurrentes.
- Generar instancias mensuales desde plantillas.
- Asignar responsable, fecha objetivo y prioridad.
- Estados: pendiente, en proceso, bloqueada y completada.
- Vistas por período, cliente, responsable y estado.
- Listas de próximas y vencidas.
- Historial de cambios y exportación CSV.

### Excluido
- Calendario normativo conectado a ARCA u organismos.
- Cálculo o inferencia de vencimientos a partir de CUIT.
- Presentaciones, pagos o trámites externos.
- Notificaciones automáticas (se delegan al PMV 04).
- Gestión de proyectos compleja, subtareas anidadas o dependencias.
- Portal de tareas para clientes.

## 3. Modelo de tarea

Campos mínimos:
- Cliente y período (cuando corresponda).
- Título y descripción breve.
- Categoría configurable por el estudio.
- Fecha objetivo (opcional para tareas sin vencimiento).
- Responsable (membership del mismo tenant).
- Prioridad: baja, normal o alta.
- Estado: pending, in_progress, blocked, completed.
- Origen: manual o plantilla.
- Identificador de ocurrencia para recurrencias.
- Fechas de creación/actualización y actor.

Reglas:
- Una tarea completada conserva fecha y actor de cierre.
- Una tarea bloqueada requiere una nota breve con el motivo.
- Reabrir una tarea conserva auditoría y no borra el cierre anterior del historial.
- Una fecha vencida se deriva de due_at < now() y estado distinto de completed; no se guarda como estado separado.
- Las tareas sin fecha no se etiquetan como vencidas.
- El cambio de período no debe mover tareas ni alterar fechas existentes.
- Los nombres de clientes y responsables se obtienen de entidades autorizadas, no de texto libre.

## 4. Plantillas recurrentes

Una plantilla define nombre, descripción, categoría, periodicidad, fecha relativa/criterio de generación, prioridad por defecto, rol o responsable por defecto y estado activo.

La primera versión admite periodicidad mensual. La zona horaria operativa inicial es `America/Argentina/Mendoza`; guardar timestamps UTC y calcular/mostrar fechas con esa zona explícita. No asumir automáticamente el día de vencimiento fiscal. El usuario define día del mes y comportamiento de fin de mes (último día, día anterior hábil si lo calcula manualmente o fecha fija). Las fechas fiscales específicas deben cargarse o verificarse por el estudio.

Idempotencia: cada instancia generada se identifica por tenant, plantilla, cliente y período/ocurrencia. Ejecutar dos veces el generador no debe crear duplicados.

Editar una plantilla afecta instancias futuras. Las tareas ya generadas conservan una instantánea de título, descripción y fecha definida en el momento de generación, salvo edición manual posterior.

## 5. Pantallas y UX

### A. Agenda
- Selector de período y rango.
- Resumen: pendientes, en proceso, bloqueadas, completadas y vencidas.
- Tabla con tarea, cliente, fecha, responsable, prioridad y estado.
- Filtros combinables por cliente, responsable y estado.
- Búsqueda por título o cliente.
- Acción primaria “Nueva tarea”.
- Vista de lista primero; calendario mensual como vista secundaria sólo si mejora la exploración.

### B. Detalle/edición de tarea
- Título, cliente, período, categoría, fecha, responsable, prioridad y estado.
- Nota obligatoria para estado bloqueado.
- Historial visible de cambios.
- Guardado con feedback no intrusivo y manejo de conflictos.

### C. Plantillas
- Lista de plantillas activas e inactivas.
- Crear/editar regla mensual.
- Previsualizar cuántas tareas se generarían y para qué período antes de confirmar.
- No activar reglas ni generar lotes al guardar cambios de plantilla.

### Responsive
- En móvil, lista de tareas en tarjetas compactas con fecha, cliente, responsable y estado.
- Filtros en panel desplegable, con filtros activos visibles y acción para limpiar.
- Acciones frecuentes accesibles sin hover.
- No depender únicamente del color para diferenciar estados.

## 6. Modelo de datos propuesto

No ejecutar migraciones hasta contrastar con el esquema y permisos existentes.

### task_templates
- id uuid primary key, tenant_id uuid not null
- name text not null, description text null, category text not null
- cadence text not null (monthly)
- day_of_month integer null, end_of_month_rule text not null
- default_priority text not null, default_assignee_subject text null
- active boolean not null default false, version integer not null
- created_by text not null, timestamps
- Unique (tenant_id, id).

### client_tasks
- id uuid primary key, tenant_id uuid not null, client_id uuid not null
- tax_period_id uuid null, template_id uuid null, template_version integer null
- title text not null, description text null, category text not null
- due_at timestamptz null, assignee_subject text null
- priority text not null, status text not null
- blocked_reason text null, completed_at timestamptz null, completed_by text null
- occurrence_key text null, created_by text not null, timestamps
- Foreign keys compuestas a cliente, período, plantilla y membership cuando aplique.
- Unique parcial por (tenant_id, occurrence_key) para instancias generadas desde plantillas.
- Check constraints para estados, prioridad y coherencia entre estado bloqueado/motivo.

Los usuarios se identifican con el auth_subject de memberships; no duplicar perfiles personales ni guardar nombres de usuario como fuente de autorización.

## 7. API propuesta

Rutas autenticadas; tenant y rol se resuelven en servidor:
- GET /api/tasks?periodId=&clientId=&assignee=&status=&from=&to=
- POST /api/tasks
- GET /api/tasks/:id
- PATCH /api/tasks/:id
- GET /api/task-templates
- POST /api/task-templates
- PATCH /api/task-templates/:id
- POST /api/task-templates/:id/preview-generation
- POST /api/task-templates/:id/generate
- GET /api/tasks/export

El endpoint de generación debe validar período y clientes activos, insertar en transacción y respetar la clave idempotente. No aceptar tenantId del navegador como autorización.

## 8. Seguridad y auditoría

- Todas las tablas deben incluir tenant_id, claves foráneas compuestas, RLS y FORCE RLS.
- Runtime no puede ser owner ni BYPASSRLS.
- El responsable asignado debe ser una membership del mismo tenant.
- Viewer tiene sólo lectura.
- Registrar creación, asignación, cambio de fecha, cambio de estado, cierre, reapertura y generación por plantilla en audit_events.
- Exportaciones protegidas y limitadas por tenant/rol.
- No almacenar información fiscal sensible en descripción o motivo de bloqueo.
- No crear tareas automáticamente a partir de calendarios no verificados.

## 9. Pruebas necesarias

### Unitarias
- Transiciones de estado válidas e inválidas.
- Bloqueada exige motivo.
- Completada fija actor y fecha de cierre.
- Cálculo de vencidas sin fecha y con estados completados.
- Generación de fecha mensual y reglas de fin de mes.
- Clave de ocurrencia estable e idempotente.

### Integración
- Usuario sin membership: 403.
- Viewer no puede crear ni editar.
- No se asigna responsable fuera del tenant.
- No se vinculan cliente y período de tenants diferentes.
- Generar dos veces una plantilla no duplica tareas.
- Dos ejecuciones concurrentes no generan duplicados.
- La edición de plantilla no cambia tareas históricas.
- Exportación respeta aislamiento.

### QA
- Filtros combinables, lista vacía, errores y estados de carga.
- Agenda desktop y móvil.
- Accesibilidad por teclado y foco.
- Tareas sin fecha no aparecen vencidas.
- Las fechas se muestran en zona horaria configurada del estudio.

## 10. Criterios de salida

1. Tareas manuales persistidas pueden crearse, asignarse, filtrarse y actualizarse.
2. Las plantillas mensuales generan instancias sin duplicados.
3. Cambios de estado y asignación quedan auditados.
4. Fechas vencidas se calculan correctamente.
5. Permisos y RLS pasan pruebas multi-tenant.
6. UX desktop/móvil supera QA funcional y accesible.
7. Lint, typecheck, tests y build pasan en CI.
8. No hay tareas demo en el panel operativo.
9. No se envían emails ni se conecta el dominio como efecto colateral.

## 11. Decisiones pendientes

- Categorías de tareas reales usadas por el estudio.
- Roles y responsables habilitados.
- Reglas para feriados y días inhábiles, si el estudio las necesita.
- Zona horaria y horario de trabajo.
- Qué tareas se repiten por cliente, tipo de cliente o régimen.
- Si una tarea debe asociarse siempre a un período fiscal o puede ser administrativa.
