# Especificación funcional — PMV 02: Control mensual de documentación

**Producto y marca visible:** Mendoza Contable (confirmado).  
**Dominio previsto:** `mendozacontable.com.ar`; no conectado.  
**Estado:** especificación funcional con primera fundación técnica en rama candidata. Incluye modelo SQL aislado por tenant y reglas de dominio probadas; todavía no incluye API, interfaz operativa ni persistencia conectada.
**Dependencias:** cartera de clientes y acceso autenticado con aislamiento por tenant. La PR #3 que propone conectar clientes permanece separada y sin fusionar.

## Estado de implementación (rama candidata)

- Añadida migración `0002_document_control.sql` con plantillas versionadas, ítems, checklists e ítems snapshot.
- Las cuatro tablas nuevas aplican RLS + FORCE RLS y políticas basadas en `app.tenant_id`.
- Las claves foráneas compuestas impiden asociaciones entre tenants y entre clientes/períodos incompatibles.
- La unicidad de cliente/período/plantilla/versión impide checklists duplicados.
- Reglas de estados, notas obligatorias, snapshots y cálculo de avance tienen pruebas unitarias.
- CI incorpora aplicación de migración y pruebas SQL de restricciones y aislamiento.

**Pendiente:** endpoints autenticados, autorización por rol, transacciones de creación/actualización, auditoría de cambios, exportación CSV y pantalla operativa. La migración no se aplicó a Neon ni a ningún entorno productivo. No se habilita Auth0 ni se introduce un proveedor de identidad alternativo en esta iteración.

## 1. Objetivo y alcance

Dar al equipo del estudio una vista única y confiable de qué documentación debe aportar cada cliente para un período y qué elementos siguen pendientes.

El PMV no es un gestor documental ni un portal para clientes. Registra el estado de recepción y permite que el personal del estudio trabaje sobre una lista compartida.

### Incluido
- Crear y mantener plantillas de requerimientos documentales.
- Abrir un checklist para un cliente y período.
- Marcar cada requerimiento como pendiente, recibido, observado o no aplicable.
- Registrar nota interna, responsable y fecha de actualización.
- Filtrar por período, cliente y estado.
- Mostrar pendientes y avance de recepción.
- Exportar un resumen CSV sencillo.

### Excluido
- Subir, almacenar o compartir archivos.
- OCR, lectura automática o clasificación documental.
- Portal, login o notificaciones para clientes externos.
- Integración con WhatsApp, correo o ARCA.
- Cálculo de obligaciones o vencimientos fiscales.
- Datos ficticios presentados como información real.

## 2. Flujo de trabajo

1. El operador elige un período existente o crea uno mediante el flujo autorizado.
2. Selecciona un cliente activo.
3. El sistema ofrece una plantilla aplicable (por ejemplo, documentación mensual general); el usuario puede revisar la lista antes de crear el checklist.
4. El usuario confirma la generación. La operación es idempotente: no crea una segunda lista para el mismo cliente, período y plantilla/version.
5. A medida que llega documentación por los canales habituales, el operador actualiza el estado del requerimiento.
6. Los elementos observados requieren una nota que explique qué debe corregirse.
7. El panel muestra pendientes, observados, recibidos y no aplicables, con filtros.
8. Al finalizar el período, el usuario puede exportar el estado para control interno.

## 3. Modelo funcional

### Estados de un requerimiento

| Estado | Significado | Cuenta como pendiente |
|---|---|---:|
| `pending` | Todavía no recibido | Sí |
| `received` | Recibido y registrado | No |
| `observed` | Recibido, pero requiere corrección o reemplazo | Sí |
| `not_applicable` | No corresponde a este cliente/período | No |

Reglas:
- El estado inicial es `pending`.
- Pasar a `received` no implica validación contable o fiscal; sólo confirma recepción.
- Pasar a `observed` exige una nota no vacía.
- `not_applicable` exige motivo.
- Volver a `pending` o corregir un estado conserva el historial en auditoría.
- El avance se calcula como `received / (total - not_applicable)`; si el denominador es cero, se muestra “Sin requerimientos aplicables”, no 100%.
- Los requerimientos observados se consideran pendientes de resolución.

### Plantillas

Una plantilla define nombre, descripción, tipo de trabajo, estado activo y una lista ordenada de ítems. Los cambios de plantilla no deben alterar checklists históricos ya generados. Cada checklist conserva la versión/instantánea del requerimiento usado.

No precargar una lista fiscal universal: los tipos documentales y su aplicabilidad deben ser aprobados por el estudio.

## 4. Pantallas y UX

### A. Resumen de documentación
- Encabezado: “Documentación”.
- Selector de período visible y persistente.
- Indicadores: clientes con checklist, completos, con pendientes y observados.
- Tabla/lista de clientes con nombre, progreso, cantidad pendiente y última actualización.
- Búsqueda por nombre o CUIT.
- Filtros accesibles y combinables; evitar filtros ocultos en desktop.
- Estado vacío que explique cómo crear el primer checklist, sin datos de demostración.

### B. Detalle de cliente
- Nombre del cliente y período seleccionado.
- Lista de requerimientos agrupada por categoría opcional.
- Cada fila muestra nombre, estado, última actualización y responsable.
- Acción primaria contextual “Marcar recibido”.
- Acciones secundarias “Marcar observado”, “No aplica” y “Volver a pendiente”.
- Notas breves en línea o panel lateral; evitar modales para cambios simples.
- Confirmación antes de una acción que cambie muchos requerimientos.

### C. Plantillas
- Listado de plantillas activas/inactivas.
- Crear y editar nombre y requerimientos.
- Ordenar ítems.
- Aviso explícito: editar una plantilla afecta checklists futuros, no los ya creados.
- No incluir editor HTML ni funciones de automatización en este PMV.

### Responsive
- Desktop: tabla compacta con filtros y detalle legible.
- Móvil: tarjetas/lista vertical con estado y acción principal accesible; filtros en panel desplegable.
- Controles con etiquetas accesibles, foco visible y áreas táctiles adecuadas.
- No depender sólo del color para comunicar estados.

## 5. Contrato de datos propuesto

Las siguientes tablas son propuestas; no ejecutar migración hasta revisar claves, índices, políticas y permisos con el esquema real.

**Límite de la primera versión:** la migración base sólo admite períodos `tax_periods` de IVA. Este PMV vincula inicialmente sus checklists a esos períodos existentes; no debe simular soporte para períodos administrativos u otros impuestos. Ampliar el alcance requiere un modelo de períodos genérico revisado en una migración independiente.

### `document_templates`
- `id uuid primary key`
- `tenant_id uuid not null`
- `name text not null`
- `description text null`
- `work_type text not null`
- `version integer not null`
- `active boolean not null default true`
- `created_at/updated_at timestamptz`
- Unique: `(tenant_id, id)` y `(tenant_id, work_type, name, version)`.

### `document_template_items`
- `id uuid primary key`
- `tenant_id uuid not null`
- `template_id uuid not null`
- `label text not null`
- `category text null`
- `position integer not null`
- `required boolean not null default true`
- Foreign key compuesta a `document_templates(tenant_id, id)`.
- Unique por `(tenant_id, template_id, position)`.

### `client_document_checklists`
- `id uuid primary key`
- `tenant_id uuid not null`
- `client_id uuid not null`
- `tax_period_id uuid not null`
- `template_id uuid not null`
- `template_version integer not null`
- `status text not null`
- `created_by text not null`
- `created_at/updated_at timestamptz`
- Foreign keys compuestas para garantizar que cliente, período y plantilla pertenecen al mismo tenant.
- Unique por `(tenant_id, client_id, tax_period_id, template_id, template_version)`.

### `client_document_items`
- `id uuid primary key`
- `tenant_id uuid not null`
- `checklist_id uuid not null`
- `template_item_id uuid null`
- `label_snapshot text not null`
- `status text not null check (status in ('pending','received','observed','not_applicable'))`
- `note text null`
- `updated_by text not null`
- `updated_at timestamptz not null`
- Foreign key compuesta a checklist.
- El snapshot mantiene el nombre aunque se edite la plantilla después.

El estado del checklist se deriva de sus ítems y no debe mantenerse como contador duplicado sin una estrategia transaccional.

## 6. API propuesta

Todas las rutas requieren access token válido. El backend obtiene el subject del JWT verificado, comprueba membership y rol, y establece el tenant dentro de la transacción. El tenant solicitado nunca sustituye la autorización.

- `GET /api/document-templates`
- `POST /api/document-templates`
- `PATCH /api/document-templates/:id`
- `GET /api/document-checklists?periodId=&clientId=&status=`
- `POST /api/document-checklists`
- `GET /api/document-checklists/:id`
- `PATCH /api/document-items/:id`
- `GET /api/document-checklists/:id/export`

La generación del checklist y la copia de ítems debe ejecutarse en una transacción. Las actualizaciones de estado deben comprobar tenant, membresía y permiso, validar transiciones y registrar auditoría.

## 7. Seguridad y privacidad

- Todas las tablas nuevas deben tener RLS habilitado y FORCE RLS.
- El rol runtime no puede ser propietario ni tener BYPASSRLS.
- Políticas y claves foráneas compuestas deben impedir referencias cruzadas entre tenants.
- No almacenar el contenido de documentos ni datos fiscales adicionales en notas.
- Limitar longitud de notas y limpiar/controlar texto de salida.
- Las exportaciones deben respetar tenant y permisos y no quedar públicas.
- Registrar actor, acción, recurso y fecha en `audit_events`.
- No usar nombres o CUIT reales en fixtures, capturas ni pruebas.
- No activar emails automáticos desde este módulo.

## 8. Pruebas necesarias antes de considerar el PMV aceptado

### Unitarias
- Cálculo de avance con requerimientos aplicables, no aplicables y cero ítems.
- Validación de estados y transiciones.
- Nota obligatoria para `observed` y motivo para `not_applicable`.
- Snapshot de ítems al generar checklist.
- Idempotencia por cliente/período/plantilla/versión.

### Integración/API
- Usuario sin membership recibe 403.
- Viewer no puede cambiar estados.
- Operator autorizado puede actualizar checklist.
- Tenant A no puede leer ni modificar datos de tenant B.
- No se puede asociar cliente y período de distintos tenants.
- Creación duplicada del checklist no genera ítems duplicados.
- Error transaccional no deja checklist parcial.
- Exportación sólo incluye registros autorizados.

### UX/QA
- Estados loading, vacío, error, sin resultados y éxito.
- Teclado y foco visibles.
- Desktop y móvil.
- Filtros combinados y navegación de regreso.
- No se muestran cifras ficticias en el entorno autenticado.

## 9. Dependencias y bloqueos conocidos

- La rama actual de esta documentación parte de `main`; no incorpora los cambios de conexión real de clientes de PR #3.
- El `src/App.tsx` revisado en la base sigue mostrando `demoClients` y textos de demostración. Por tanto, esta especificación no afirma que exista persistencia funcional de clientes ni de documentación.
- La marca comercial confirmada es Mendoza Contable. La actualización integral de textos de interfaz queda fuera del alcance de esta especificación documental.
- Auth0, Preview con variables propias de la rama y login E2E no están validados en esta rama.
- No se deben conectar datos reales hasta completar la autenticación, autorización, aislamiento y QA de la candidata correspondiente.

## 10. Criterios de salida del PMV

El módulo sólo se considera listo cuando:
1. Se puede gestionar la lista documental desde datos persistidos.
2. Se generan checklists sin duplicados.
3. Los estados y notas respetan las reglas anteriores.
4. Los permisos y aislamiento entre tenants pasan pruebas de integración.
5. Auditoría registra los cambios.
6. La experiencia desktop/móvil supera QA funcional y accesible.
7. CI pasa lint, typecheck, tests y build.
8. No hay datos de demostración en las pantallas operativas.
9. No se envían comunicaciones ni se modifica el dominio/producción como efecto colateral.
