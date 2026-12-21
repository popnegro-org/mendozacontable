# Especificación funcional — PMV 01: Cierre mensual de IVA

**Producto:** Mendoza Contable (marca visible pendiente de confirmación).  
**Dominio previsto:** mendozacontable.com.ar; no conectado.  
**Estado:** especificación funcional/técnica preliminar. El repositorio ya contiene un parser local CSV/XLSX y un motor preliminar puro, pero no se asume persistencia ni determinación fiscal definitiva.

## 1. Objetivo

Reducir el tiempo de consolidación mensual de comprobantes y preparar un resumen trazable de IVA débito/crédito para revisión profesional. El sistema ayuda a ordenar y calcular datos previamente clasificados; el profesional conserva la responsabilidad de validar criterios fiscales y resultado.

## 2. Auditoría del punto de partida

En la base main inspeccionada existen:
- Un parser local CSV/XLSX que normaliza CUIT, tipo, fecha, punto de venta, número e importes; informa errores y duplicados dentro del archivo.
- Límites de importación y validaciones de estructura/archivo.
- Un motor puro calculateIvaPeriod que suma conceptos ya clasificados como débito/crédito computable, conserva por separado saldos técnicos y de libre disponibilidad anteriores y marca conceptos no computables para revisión.
- Pruebas unitarias para importación y cálculo preliminar.

No se debe interpretar lo anterior como:
- Persistencia de comprobantes en base de datos.
- Detección de duplicados entre archivos o períodos.
- Clasificación fiscal automática correcta.
- Integración operativa con ARCA.
- Cálculo definitivo ni presentación de declaración jurada.

La interfaz base todavía usa clientes de demostración. La conexión real de clientes propuesta en PR #3 sigue separada y sin merge.

## 3. Alcance inicial

### Incluido
- Seleccionar cliente y período IVA.
- Importar CSV/XLSX en formatos documentados.
- Validar estructura y filas con detalle de errores.
- Detectar duplicados dentro del archivo y, una vez persistido, contra comprobantes existentes.
- Revisar y clasificar manualmente cada comprobante.
- Marcar si un concepto es computable, no computable o requiere revisión según reglas aprobadas.
- Cargar saldos anteriores confirmados por el profesional.
- Mostrar resumen preliminar y detalle trazable.
- Exportar un reporte de trabajo para revisión.

### Excluido
- Login fiscal, claves, certificados o delegaciones ARCA.
- Consulta automática o scraping de ARCA.
- Presentación, firma o pago de declaraciones.
- Clasificación fiscal autónoma por IA.
- Determinación de impuestos nacionales/provinciales distintos del alcance validado.
- Asesoramiento o aprobación fiscal automática.

## 4. Flujo operativo

1. El operador selecciona cliente y período.
2. Carga el archivo desde el equipo; la aplicación valida tipo, tamaño y estructura.
3. Se presenta un resumen de filas válidas, inválidas y duplicadas.
4. El operador confirma la importación. El backend persiste archivo, hash y comprobantes en una transacción.
5. El sistema identifica duplicados existentes mediante clave documental y hash de origen; no inserta dos veces un comprobante.
6. El operador revisa registros y asigna componente fiscal, computabilidad y estado de revisión.
7. Un profesional confirma los saldos anteriores y revisa los conceptos que afectan el cálculo.
8. El motor genera un resumen preliminar y deja visibles las exclusiones/inconsistencias.
9. El operador exporta el informe identificado como “preliminar — sujeto a revisión profesional”.

## 5. Datos y reglas

### Datos mínimos por comprobante
- CUIT emisor/receptor según la fuente y rol documentado.
- Tipo de comprobante.
- Fecha de emisión.
- Punto de venta y número.
- Neto, IVA y total.
- Clasificación fiscal (débito/crédito) y computabilidad, ambas revisables.
- Origen de importación, fila de origen y estado de revisión.

### Reglas de integridad
- Validar CUIT con dígito verificador.
- Validar fechas reales y período correspondiente.
- Validar importes finitos/no negativos y consistencia según reglas aprobadas.
- Identificar duplicados por clave documental y ámbito tenant/cliente.
- Conservar los datos originales importados para auditoría y trazabilidad sin sobreescribirlos silenciosamente.
- Corregir mediante edición controlada con actor y motivo.
- No asumir que todo IVA de una compra es computable ni que toda factura emitida genera el mismo tratamiento.

### Cálculo preliminar
El motor actual recibe entradas ya clasificadas. El resultado debe mostrar por separado:
- IVA débito fiscal.
- IVA crédito fiscal computable.
- Saldo técnico anterior.
- Saldo de libre disponibilidad anterior.
- Saldo técnico preliminar.
- Cantidad de comprobantes/conceptos.
- Indicador de revisión pendiente.

El saldo de libre disponibilidad debe mostrarse por separado y no mezclarse automáticamente con el saldo técnico. La fórmula y su presentación deben ser aprobadas por el profesional responsable antes de uso operativo.

## 6. UX y pantallas

### A. Períodos
- Selector de cliente y período.
- Estado del período: abierto, en procesamiento, revisión, aprobado o cerrado.
- Resumen de importaciones y última actividad.

### B. Importación
- Zona de carga con formatos y límites visibles.
- Resumen de validación por archivo.
- Tabla de errores con fila y motivo.
- Confirmación antes de persistir.
- No mostrar un “éxito” si sólo se procesó localmente y no se guardó.

### C. Revisión de comprobantes
- Tabla con fecha, tipo/número, CUIT, neto, IVA, total, componente, computabilidad y revisión.
- Filtros por estado y componente.
- Acciones rápidas para clasificar; detalle completo al seleccionar.
- Indicador visible de origen y fila de importación.
- No ocultar registros observados o excluidos.

### D. Resumen
- Tarjetas para débito, crédito, saldos anteriores y saldo preliminar.
- Enlace desde cada total al detalle que lo compone.
- Advertencia de revisión cuando existan conceptos no computables o pendientes.
- Exportación con cliente, período, fecha de generación y estado preliminar.

### Responsive
- Desktop prioriza tabla de revisión.
- Móvil muestra filas como tarjetas compactas; edición de clasificación con controles accesibles.
- Filtros y resumen no deben ocupar la mayor parte de la pantalla.
- Estados y advertencias no dependen sólo del color.

## 7. Modelo de datos y contrato existente

Reutilizar cuando se confirme la integración de datos:
- tenants y memberships para aislamiento y permisos.
- clients para cartera.
- tax_periods para el período.
- imports para archivo, hash y estado.
- invoices para comprobantes normalizados.
- audit_events para cambios.

El esquema inicial ya contempla claves documentales únicas por tenant/cliente, hash de importación y claves foráneas compuestas entre cliente, período, importación y comprobantes. Cualquier cambio debe preservar esas invariantes.

Campos adicionales potenciales a revisar antes de migrar:
- original_row jsonb o un conjunto de campos de origen estrictamente limitado.
- classification_source y reviewed_by/reviewed_at.
- review_note con límite de longitud.
- import batch metadata para reportar rechazos y correcciones.

No agregar columnas redundantes si pueden derivarse con seguridad. No guardar archivos completos en JSON ni incluir información sensible innecesaria en auditoría.

## 8. API propuesta

Todas las rutas requieren autenticación, membership, rol y contexto tenant transaccional:
- GET /api/tax-periods?clientId=
- POST /api/tax-periods
- POST /api/imports/validate (sin persistir)
- POST /api/imports (persistencia transaccional)
- GET /api/imports/:id
- GET /api/invoices?periodId=&reviewStatus=&component=
- PATCH /api/invoices/:id/classification
- PATCH /api/tax-periods/:id/balances
- POST /api/tax-periods/:id/calculate
- GET /api/tax-periods/:id/report

El servidor debe validar tenant y membresía desde el token verificado; nunca confiar en tenantId del navegador como autorización. La carga debe limitar tamaño y formato, validar contenido y evitar nombres de archivo como rutas. El cálculo debe ejecutarse sobre registros persistidos y revisados.

## 9. Seguridad y auditoría

- RLS habilitado y FORCE RLS en todas las tablas nuevas/modificadas.
- Runtime no es owner ni BYPASSRLS.
- Claves foráneas compuestas evitan relaciones entre tenants.
- Importaciones con hash y restricciones contra duplicados.
- No guardar credenciales fiscales ni tokens ARCA.
- Límites de archivo y protección del parser se mantienen también en backend si el archivo se procesa allí.
- Registrar importación, clasificación, corrección, cálculo y aprobación.
- Exportaciones autenticadas, acotadas por tenant y sin URLs públicas.
- Mantener los registros de origen; las correcciones no deben borrar trazabilidad.

## 10. Pruebas requeridas

### Unitarias
- Parser CSV/XLSX con formatos y encabezados admitidos.
- CUIT, fechas e importes inválidos.
- Límites de archivo, filas y columnas.
- Duplicados dentro del archivo.
- Cálculo de débito/crédito, saldos y redondeo.
- Conceptos no computables y bandera de revisión.
- Rechazo de importes no finitos/negativos e identificadores duplicados.

### Integración
- Importación persistida idempotente por hash.
- Duplicados entre importaciones no se insertan de nuevo.
- Error de una fila no corrompe el lote.
- No se puede asociar un comprobante a cliente/período de otro tenant.
- Viewer no puede importar ni clasificar.
- Operator/accountant sólo realizan acciones autorizadas.
- Cálculo sólo considera conceptos válidos y estados aprobados por la regla de negocio.
- Exportación coincide con los datos que componen el resumen.
- Auditoría registra actor y cambios.

### QA
- Archivos válidos, parcialmente válidos e inválidos.
- Grandes archivos dentro de límites.
- Tabla de revisión desktop/móvil.
- Estados vacío, carga, error y persistencia confirmada.
- Accesibilidad de filtros y acciones.
- Mensaje explícito de resultado preliminar.

## 11. Criterios de salida

1. Importaciones admitidas pueden persistirse de forma segura.
2. Duplicados dentro y entre archivos se detectan.
3. Clasificación y computabilidad son revisables.
4. El resumen es trazable a los comprobantes incluidos.
5. Los saldos anteriores se ingresan y confirman por un profesional.
6. RLS, permisos y auditoría pasan pruebas multi-tenant.
7. Cálculos pasan casos de referencia aprobados por el estudio.
8. CI pasa lint, typecheck, tests y build.
9. UX desktop/móvil supera QA funcional.
10. No hay consulta ni presentación ARCA, ni declaración de resultado fiscal definitivo.

## 12. Decisiones pendientes

- Formatos reales de archivos y fuentes que usa el estudio.
- Definición de CUIT emisor/receptor por tipo de comprobante.
- Reglas de clasificación y computabilidad aprobadas.
- Tratamiento de notas de crédito/débito, percepciones, retenciones y comprobantes especiales.
- Fórmula y presentación de saldos anteriores.
- Quién revisa, aprueba y cierra cada período.
- Política de retención y acceso a comprobantes.
