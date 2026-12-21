# Portafolio de PMV mensuales — Mendoza Contable

**Destino inicial:** operación interna de Mendoza Contable.  
**Dominio comercial previsto:** `mendozacontable.com.ar`.  
**Estado:** especificación funcional; no habilita despliegue ni conexión del dominio.  
**Alcance de esta propuesta:** documentación y definición de producto. La integración técnica previa permanece pausada.

## 1. Objetivo

Reducir tareas administrativas y operativas que el estudio repite cada mes. Los cuatro módulos deben compartir clientes, períodos, permisos y auditoría, evitando cuatro aplicaciones o bases de datos separadas.

El primer uso será interno en Mendoza Contable. La posibilidad de ofrecerlos luego a otros estudios no forma parte de los criterios de aceptación iniciales.

## 2. Portafolio

### PMV 01 — Cierre mensual de IVA

**Trabajo mensual que resuelve:** consolidar comprobantes de ventas y compras y preparar un resumen de IVA para revisión profesional.

**Flujo principal**
1. Seleccionar cliente y período fiscal.
2. Importar archivo CSV/XLSX admitido.
3. Validar estructura, CUIT, fechas, importes y duplicados.
4. Clasificar comprobantes como ventas/débito o compras/crédito, con posibilidad de revisión manual.
5. Mostrar totales, inconsistencias y documentos excluidos.
6. Generar un resumen descargable para revisión.

**Entradas:** cliente, período, comprobantes importados, clasificación y saldo anterior confirmado por el profesional.

**Salidas:** totales de ventas, compras, IVA débito, IVA crédito, saldo anterior y saldo preliminar; detalle de registros y errores.

**Fuera de alcance:** conexión o presentación ante ARCA, determinación fiscal definitiva, firma, pago o presentación automática de declaraciones.

**Criterios de aceptación**
- Un archivo válido puede importarse sin duplicar comprobantes ya registrados.
- Los registros inválidos se informan con motivo y fila de origen.
- Los totales pueden rastrearse hasta los comprobantes incluidos.
- Se puede corregir la clasificación antes de generar el resumen.
- El reporte identifica claramente período, cliente y carácter preliminar.
- Los cálculos tienen pruebas con casos fiscales de referencia aprobados por el estudio.

### PMV 02 — Control mensual de documentación

**Trabajo mensual que resuelve:** conocer qué documentación fue recibida y qué falta para cada cliente y período.

**Flujo principal**
1. Seleccionar cliente y período.
2. Ver la lista de documentos requeridos para ese tipo de trabajo.
3. Marcar cada documento como pendiente, recibido, observado o no aplicable.
4. Registrar fecha, nota y responsable de la actualización.
5. Consultar pendientes por cliente y por período.

**Entradas:** cliente, período, lista configurable de documentos, estado y notas.

**Salidas:** porcentaje/estado de completitud, listado de pendientes y resumen por cliente.

**Fuera de alcance:** almacenamiento documental avanzado, OCR, extracción automática, recepción automática desde WhatsApp o email y portal externo de clientes.

**Criterios de aceptación**
- Se puede crear una lista de requerimientos por período.
- Cada requerimiento admite los estados definidos.
- El tablero filtra por cliente, período y estado.
- Los cambios conservan responsable y fecha.
- Un documento marcado como no aplicable no aparece como pendiente.
- Los datos quedan aislados por estudio/tenant.

### PMV 03 — Obligaciones y vencimientos

**Trabajo mensual que resuelve:** organizar tareas recurrentes y fechas de vencimiento de la cartera de clientes.

**Flujo principal**
1. Consultar tareas del período.
2. Crear o generar tareas desde plantillas recurrentes.
3. Asignar cliente, responsable y fecha.
4. Actualizar estado: pendiente, en proceso, bloqueada o completada.
5. Filtrar vencidas, próximas y completadas.

**Entradas:** cliente, tipo de obligación/tarea, período, fecha, responsable y estado.

**Salidas:** agenda mensual, lista de tareas por responsable y resumen de pendientes.

**Fuera de alcance:** calendario legal autogestionado, interpretación automática de normativa, presentación ante organismos y garantía de vencimientos sin validación profesional.

**Criterios de aceptación**
- Las tareas pueden crearse manualmente y desde una plantilla.
- Una tarea recurrente genera como máximo una instancia por cliente y período.
- Se pueden filtrar tareas próximas, vencidas y completadas.
- Los cambios de estado quedan auditados.
- La zona horaria operativa inicial se configura explícitamente como `America/Argentina/Mendoza`; guardar timestamps en UTC y convertir sólo al presentar/ejecutar reglas locales.
- Las fechas y reglas fiscales son cargadas o verificadas por el estudio.

### PMV 04 — Notificaciones automáticas por email

**Trabajo mensual que resuelve:** enviar comunicaciones repetitivas a clientes sin redactar y enviar cada email manualmente.

**Casos iniciales**
1. Recordatorio de honorarios profesionales.
2. Solicitud de documentación pendiente.
3. Aviso de vencimientos o tareas próximas.

**Flujo principal**
1. Seleccionar destinatarios o un segmento de clientes.
2. Elegir una plantilla aprobada.
3. Revisar los datos que completarán las variables.
4. Enviar ahora o programar fecha y hora.
5. Procesar los envíos y registrar cada resultado.
6. Consultar historial, fallos y reintentos.

**Variables iniciales:** nombre del cliente, nombre del estudio, período, importe, fecha de vencimiento, concepto y datos de contacto. Las variables financieras sólo se completan con datos cargados y confirmados por el estudio.

**Estados mínimos:** borrador, programado, en cola, procesando, aceptado por proveedor, entregado (sólo ante evento verificable), fallido, rebotado y cancelado. La aceptación no prueba entrega, lectura ni pago.

**Reglas de seguridad y operación**
- El PMV no debe enviar emails reales durante pruebas; usar modo simulación/sandbox hasta que el estudio autorice explícitamente el primer envío real.
- Vista previa obligatoria y confirmación humana antes de un envío masivo.
- Envíos idempotentes: una misma notificación programada no se duplica ante reintentos.
- Guardar destinatario, plantilla/versión, fecha, proveedor, identificador externo y resultado; no guardar secretos del proveedor.
- Registrar exclusiones, direcciones inválidas, rebotes y solicitudes de no recibir comunicaciones.
- Límite de frecuencia por cliente y prevención de envíos fuera de la ventana horaria configurada.
- Los recordatorios de honorarios no confirman pagos ni calculan deuda por sí solos; el estado del pago debe ser cargado/confirmado por el estudio.
- Las notificaciones fiscales deben incluir una indicación de que las fechas fueron verificadas por el estudio y no reemplazan asesoramiento profesional.

**Criterios de aceptación**
- Se pueden crear, editar, previsualizar y activar plantillas.
- Las variables faltantes bloquean el envío y se identifican claramente.
- Se puede enviar una notificación individual en sandbox.
- Se puede programar un envío y cancelarlo antes de su ejecución.
- Un job reintentado no produce un segundo email para la misma notificación.
- Cada destinatario tiene un resultado individual consultable.
- Un rebote o una exclusión impide nuevos envíos automáticos a esa dirección hasta revisión.
- Los envíos masivos requieren revisión y confirmación explícita.
- Todas las operaciones quedan aisladas por tenant y auditadas.

## 3. Contrato compartido y relación con el esquema actual

### Entidades existentes que se reutilizan

| Entidad | Uso en los módulos |
|---|---|
| `tenants` | Estudio propietario de los datos |
| `memberships` | Identidad, pertenencia y permisos |
| `clients` | Cartera y datos de contacto |
| `tax_periods` | Período de trabajo fiscal |
| `imports` | Registro de importaciones para IVA |
| `invoices` | Comprobantes para preparación de IVA |
| `audit_events` | Auditoría de operaciones |

El esquema existente de clientes incluye email, pero no debe asumirse que está validado para notificaciones hasta verificar formato, habilitación/preferencia de contacto y vigencia.

**Límite de período en la base actual:** `tax_periods` sólo admite `tax_type = 'IVA'`. Por eso, la primera versión de documentación se vincula a períodos IVA existentes. No se debe ofrecer selección de períodos genéricos (laborales, administrativos u otros impuestos) sin diseñar y probar previamente un modelo de períodos compartido.

### Entidades nuevas sugeridas

| Entidad | Propósito |
|---|---|
| `document_templates` | Plantillas versionadas de requerimientos documentales |
| `document_template_items` | Ítems ordenados de cada plantilla |
| `client_document_checklists` | Checklist por cliente, período y versión de plantilla |
| `client_document_items` | Snapshot de cada requerimiento y su estado |
| `task_templates` | Definiciones de tareas recurrentes |
| `client_tasks` | Instancias mensuales asignadas |
| `notification_templates` | Plantillas versionadas de email |
| `notification_preferences` | Preferencias y supresión de contacto por cliente |
| `notification_schedules` | Reglas y programaciones |
| `notification_jobs` | Trabajos de envío idempotentes |
| `notification_events` | Resultados del proveedor y eventos verificables de aceptación, entrega o rebote |

Todas las tablas con datos del estudio deben incluir `tenant_id`, claves foráneas compuestas donde corresponda, índices adecuados, RLS habilitado y FORCE RLS. Los endpoints deben comprobar membresía y rol antes de establecer el contexto transaccional. Nunca confiar en un `tenantId` enviado por el navegador como autorización.

## 4. Roles propuestos

| Acción | owner | accountant | operator | viewer |
|---|---:|---:|---:|---:|
| Consultar módulos | Sí | Sí | Sí | Sí |
| Gestionar clientes | Sí | Sí | Sí | No |
| Revisar/importar IVA | Sí | Sí | Según permiso | No |
| Gestionar documentación y tareas | Sí | Sí | Sí | No |
| Editar plantillas | Sí | Sí | No | No |
| Crear/editar plantillas y programar notificaciones | Sí | Sí | Según permiso explícito | No |
| Ejecutar pruebas en sandbox | Sí | Sí | Según permiso | No |
| Confirmar envío masivo real | Sí | Sólo con delegación explícita | No | No |
| Consultar auditoría | Sí | Según permiso | No | No |

Los permisos finales deben confirmarse con la operatoria real del estudio antes de implementarse. La tabla define el mínimo inicial; ningún rol operator puede autorizar envíos reales masivos.

## 5. Secuencia de implementación recomendada

1. **Validación operativa:** relevar con Mendoza Contable los pasos, responsables, datos y excepciones de un mes real.
2. **Base compartida:** revisar clientes, períodos, permisos y auditoría; no ampliar la integración Auth0 pausada.
3. **Control documental:** menor complejidad y base útil para notificaciones de pendientes.
4. **Notificaciones por email:** primero sandbox, luego piloto con destinatarios autorizados y confirmación humana.
5. **Obligaciones y vencimientos:** aprovechar tareas y períodos para generar recordatorios.
6. **Cierre mensual de IVA:** requiere validar formatos de origen, reglas fiscales y casos de prueba con el profesional.

La secuencia prioriza valor operativo temprano sin presentar cálculos fiscales preliminares como resultados definitivos.

## 6. Criterios transversales de aceptación

- No se muestran datos ficticios en módulos conectados.
- Todos los datos se consultan dentro del tenant autorizado.
- RLS está habilitado y forzado en las nuevas tablas.
- Las operaciones críticas registran actor, acción, recurso y fecha.
- Los estados de carga, vacío, error y éxito están resueltos.
- Las pantallas son utilizables en desktop y móvil.
- Lint, typecheck, tests y build pasan en CI.
- Los tests cubren permisos, aislamiento entre tenants, duplicados y errores.
- Las pruebas de email usan sandbox hasta obtener autorización expresa para comunicaciones reales.
- No se conecta `mendozacontable.com.ar`, no se despliega a producción y no se fusiona a `main` como parte de esta especificación.

## 7. Decisiones pendientes de validación con el estudio

- Formatos reales de comprobantes y reglas de cálculo de IVA.
- Tipos de clientes, obligaciones y listas documentales.
- Quién puede crear, aprobar y enviar comunicaciones.
- Frecuencia y horarios de recordatorios de honorarios.
- Fuente de verdad del importe y estado de pago de honorarios.
- Proveedor de email y política de rebotes/exclusiones.
- Plantillas y tono institucional aprobados.
- Zona horaria y calendario operativo.

Estas decisiones son datos de negocio que no deben inventarse durante la implementación.
