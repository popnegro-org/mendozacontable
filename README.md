# Mendoza Contable — PMV

Plataforma privada para centralizar la recopilación, validación y generación de informes impositivos de Martínez Contable.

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
npm install
npm run dev

# En otra terminal
npm run dev:api
```

## API inicial

- `GET /api/health`: estado del proceso API.
- `GET /api/ready`: comprueba disponibilidad de `DATABASE_URL`; responde 503 si no está configurada o no puede conectarse.
- `WEB_ORIGIN`: lista de orígenes web permitidos separados por coma.
- `PORT`: puerto HTTP (por defecto 3001).

La API todavía no expone datos de clientes ni endpoints fiscales. La persistencia y autenticación se implementarán antes de habilitar operaciones con datos reales.

## Validaciones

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
