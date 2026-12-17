# Hoja de ruta de VELTRO POS

## v0.1 - Base funcional

### Etapa 0 - Fundaciones
- [x] Inspección del entorno
- [x] Documento de arquitectura
- [x] Monorepo, workspaces y contratos compartidos
- [x] Esquema PostgreSQL + migración inicial + seed

### Etapa 1 - Backend
- [x] Autenticación (login, refresh rotativo, logout, perfil)
- [x] Usuarios y roles
- [x] Categorías y productos
- [x] Clientes
- [x] Inventario (bodegas, stock, kardex, ajustes, alertas)
- [x] Ventas POS (idempotencia, transacciones, anulación)
- [x] Caja (apertura, cierre, arqueo, movimientos)
- [x] Dashboard (indicadores, gráfico, últimas ventas)
- [x] Swagger, validación, auditoría y pruebas unitarias

### Etapa 2 - Frontend
- [x] Login y sesión
- [x] Layout con menú lateral, modo claro/oscuro y responsive
- [x] Dashboard con tarjetas, gráficos y tablas
- [x] Categorías, productos y clientes
- [x] Inventario y kardex
- [x] POS de venta y caja
- [x] Configuración y usuarios (pantallas)

### Etapa 3 - Aplicaciones
- [x] PWA instalable (manifest, service worker, shell offline)
- [x] Electron para Windows (ejecución local)
- [x] Cola offline de ventas (IndexedDB + reintento idempotente)
- [x] Instalador de Windows (electron-builder / NSIS)
- [ ] Firma de código del instalador (certificado)
- [ ] Cola offline para movimientos manuales de inventario y caja (requiere idempotencia en el servidor)

### Etapa 4 - Facturación electrónica
- [x] XML de factura (esquema SRI v2.1.0) y clave de acceso (49 dígitos, módulo 11)
- [x] Firma XAdES-BES con certificado .p12 (almacenado cifrado)
- [x] Recepción y autorización SOAP (ambiente de pruebas/producción)
- [x] Persistencia de comprobantes, idempotencia por venta, reintentos y RIDE PDF
- [ ] Prueba real contra el SRI con la firma electrónica del contribuyente (pendiente del certificado)

## v0.2 - Reportes y configuración avanzada
- [ ] Reportes PDF/Excel
- [ ] Impresoras y comprobantes
- [ ] Respaldos y restauración desde la interfaz

## v1.0 - Producto comercial
- [ ] Instalador Windows
- [ ] Facturación electrónica certificada
- [ ] Actualizaciones y soporte
