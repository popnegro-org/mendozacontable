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
```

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

## Próximos incrementos

1. Persistencia PostgreSQL y autenticación.
2. Persistencia segura de importaciones y detección de duplicados entre archivos.
3. Modelo normalizado de comprobantes y períodos fiscales.
4. Motor de cálculo fiscal con reglas versionadas y pruebas profesionales.
5. Conectores ARCA habilitados y probados en homologación.
6. Informes exportables y auditoría.

## Seguridad

No solicitar ni almacenar claves fiscales personales. El importador actual procesa archivos localmente en el navegador y no los transmite ni persiste. Los certificados y secretos de integración, cuando corresponda, deberán residir en un gestor de secretos y ser utilizados únicamente por procesos backend autorizados.
