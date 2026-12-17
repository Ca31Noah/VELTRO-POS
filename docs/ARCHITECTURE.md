# Arquitectura de VELTRO POS

## 1. Visión general

VELTRO POS es un sistema **cliente-servidor local** pensado para comercios
pequeños y medianos de Ecuador. Una computadora del negocio (el "servidor
local") ejecuta la API NestJS y PostgreSQL; los demás dispositivos (PC,
tablets, celulares) se conectan por la red local mediante la API REST o la PWA.

```
                     LAN del negocio (o el mismo equipo)
  ┌───────────────┐        ┌───────────────────────┐        ┌──────────────┐
  │  PWA / Web    │  HTTP  │  API NestJS :3000      │  TCP   │ PostgreSQL   │
  │  Electron     │ ─────▶ │  /api  (REST)          │ ─────▶ │ :5432        │
  │  (React)      │        │  sirve el frontend     │        │              │
  └───────────────┘        └───────────────────────┘        └──────────────┘
        │                            │
        │                    ┌───────┴────────┐
        │                    │ Módulo SRI     │  (fase posterior)
        │                    │ XML / firma /  │
        │                    │ autorización   │
        │                    └────────────────┘
        └── cola de operaciones pendientes (offline) ──▶ reintento idempotente
```

Una instalación = un negocio = una base de datos. No hay multitenencia en la
misma base: cada negocio comercializado tiene su propia instalación y su propia
base de datos, lo que simplifica el aislamiento de datos.

## 2. Decisiones de arquitectura

| Decisión | Motivo |
| --- | --- |
| Monorepo con npm workspaces | Un solo repositorio, contratos compartidos y despliegue coordinado. |
| API REST en NestJS | Módulos independientes, validación por DTO, Swagger y transacciones claras. |
| PostgreSQL + Prisma | Integridad relacional, transacciones ACID y migraciones versionadas. |
| Frontend React + Vite | Rápido en desarrollo, compilable como PWA y reutilizable por Electron. |
| Backend sirve el frontend compilado | En producción un solo puerto (`:3000`) para toda la LAN. |
| JWT de corta duración + refresh rotativo | El access token viaja en `Authorization`; el refresh se guarda **hasheado** en base de datos y rota en cada uso. |
| Idempotencia en ventas | Un reintento (red intermitente, doble clic) nunca registra dos veces la misma venta. |
| Dinero en `Decimal(12,2)` y cálculos en centavos | Evita errores de punto flotante en totales e impuestos. |
| Eliminación lógica de productos | Preserva el histórico de ventas y kardex. |
| Módulo SRI aislado | La facturación electrónica se integra detrás de una frontera propia y nunca se simula una autorización real. |

## 3. Contratos compartidos

`shared/` contiene enums (roles, métodos de pago, tipos de movimiento), constantes
(IVA por defecto, moneda) y utilidades monetarias. Se compila a CommonJS y lo
consumen backend y frontend.

## 4. Seguridad

- Contraseñas con **bcrypt** (nunca en texto plano).
- Autenticación por access token JWT (15 min) y refresh token opaco rotativo (7 días),
  almacenado como hash SHA-256.
- Autorización por roles (`ADMIN`, `SELLER`) con guardas por endpoint.
- Validación de entrada con `class-validator` y `ValidationPipe` global
  (`whitelist`, `forbidNonWhitelisted`, `transform`).
- `helmet`, CORS restringido a orígenes configurados y rate limiting en el login.
- Registro de auditoría de operaciones sensibles.
- Operaciones de negocio críticas dentro de **transacciones** de base de datos.
- Respaldos: `pg_dump` programado (ver documentación de operación).

## 5. Consistencia e idempotencia

- Cada venta acepta un encabezado `Idempotency-Key`; la clave se guarda en
  `Sale.idempotencyKey` con índice único. Un reintento devuelve la venta ya
  registrada en lugar de crear otra.
- El stock se descuenta con una actualización condicional
  (`quantity >= cantidad`) dentro de la transacción: nunca queda negativo.
- Los movimientos de inventario y de caja se crean en la misma transacción que
  la venta.

## 6. Estrategia offline (fase PWA)

La PWA mantiene una cola local (IndexedDB) de **ventas pendientes**, por usuario
y por dispositivo. Cada venta conserva su `Idempotency-Key` desde el primer
intento; al recuperar la conexión se reenvía en orden y el servidor descarta
duplicados por clave. Las ventas pendientes se muestran en la interfaz con su
estado (en espera, sincronizando, requiere atención) hasta recibir confirmación
del servidor. Los movimientos manuales de inventario y caja todavía requieren
conexión porque aún no son idempotentes en el servidor.

## 7. Facturación electrónica (frontera)

El módulo vive en `backend/src/modules/billing` (fase posterior) con estas piezas
separadas:

1. Generación del XML (factura, nota de crédito).
2. Clave de acceso (49 dígitos, según especificación vigente del SRI).
3. Firma electrónica con el certificado del contribuyente (clave privada cifrada
   y nunca en texto plano).
4. Comunicación con los servicios web del SRI (recepción/autorización).
5. Generación del RIDE en PDF.
6. Cola de reintentos y consulta de estado.

> Antes de implementar se deben verificar las especificaciones oficiales vigentes
> del SRI (ficha técnica de comprobantes, esquema XSD, endpoints de pruebas y
> producción). No se generan autorizaciones simuladas.

## 8. Estructura de carpetas objetivo

```
backend/src
├── common/            # Prisma, guards, filtros, auditoría, decoradores
│   ├── auth/
│   ├── audit/
│   └── prisma/
└── modules/
    ├── auth/          # login, refresh, logout, perfil
    ├── users/         # usuarios y roles
    ├── categories/
    ├── products/
    ├── customers/
    ├── inventory/     # bodegas, stock, kardex, ajustes
    ├── sales/         # POS, venta, anulación
    ├── cash/          # apertura, cierre, arqueo, movimientos
    └── dashboard/     # indicadores y gráficos

frontend/src
├── app/               # router y providers
├── components/        # UI reutilizable
├── features/          # auth, dashboard, products, ...
├── lib/               # api client, utilidades
└── styles/

desktop/               # Electron (main, preload, empaquetado)
mobile/                # manifiesto y configuración PWA (dentro de frontend)
database/prisma        # schema, migraciones, seed
shared/src             # enums, constantes y utilidades compartidas
docs/                  # arquitectura, operación y API
```

## 9. Entornos

| Entorno | Uso |
| --- | --- |
| `development` | Datos de demostración, Swagger expuesto, CORS de desarrollo. |
| `production` | Datos reales, sin seed de demostración, tokens y secretos propios. |

El SRI maneja además sus propios ambientes de **pruebas** y **producción**, que se
configuran en el módulo de facturación, independientes del entorno de la app.
