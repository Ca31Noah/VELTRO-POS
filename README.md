# VELTRO POS

Sistema de punto de venta, inventario, clientes y facturación electrónica para comercios de Ecuador.

- **Moneda:** USD
- **Idioma:** Español
- **Arquitectura:** cliente-servidor local (PC principal con API + PostgreSQL, dispositivos de la red local como clientes)
- **Plataformas:** Windows (Electron), PWA (Android / iOS), web

## Stack

| Capa | Tecnología |
| --- | --- |
| Frontend | React + TypeScript + Vite + Tailwind CSS |
| Backend | Node.js + NestJS |
| Base de datos | PostgreSQL |
| ORM | Prisma |
| API | REST + Swagger |
| Escritorio | Electron |
| Móvil | PWA |

## Estructura del repositorio

```
veltro-pos/
├── backend/     API REST (NestJS) + lógica de negocio
├── frontend/    Aplicación React (web / PWA / Electron)
├── desktop/     Empaquetado Electron para Windows
├── database/    Esquema Prisma, migraciones y datos semilla
├── shared/      Tipos, enums y utilidades compartidas
└── docs/        Arquitectura, hoja de ruta y documentación técnica
```

## Requisitos

- Node.js 22 o superior
- npm 10 o superior
- PostgreSQL 16 o superior (local o en red)
- Git

## PostgreSQL local (desarrollo)

Este equipo tiene un PostgreSQL 18.7 **portable** (sin servicio de Windows) en
`%LOCALAPPDATA%\Veltro\pgsql`, con sus datos en `%LOCALAPPDATA%\Veltro\pgdata`.
La contraseña del usuario `postgres` está en `%LOCALAPPDATA%\Veltro\pg-password.txt`.

```bash
npm run db:start    # inicia el servidor (tras reiniciar el equipo)
npm run db:status
npm run db:stop
npm run db:psql     # consola SQL
```

La base se llama `veltro_pos`. El servidor solo escucha en `localhost:5432`.

## Puesta en marcha (desarrollo)

```bash
# 0. Base de datos local
npm run db:start

# 1. Dependencias
npm install

# 2. Configurar variables de entorno
copy .env.example .env
# edita DATABASE_URL con la contraseña local y genera un JWT_ACCESS_SECRET propio

# 3. Generar el cliente Prisma y aplicar migraciones
npm run db:generate
npm run db:migrate

# 4. Cargar datos de demostración (solo desarrollo)
npm run db:seed

# 5. Levantar API y frontend en desarrollo
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:3000/api
- Swagger: http://localhost:3000/api/docs

En producción (red local) el backend sirve el frontend compilado:

```bash
npm run build
npm run start -w backend
```

- Aplicación: http://IP-DEL-EQUIPO:3000
- API: http://IP-DEL-EQUIPO:3000/api

Credenciales de demostración (solo tras ejecutar el seed en desarrollo):

| Rol | Correo | Contraseña |
| --- | --- | --- |
| Administrador | `admin@veltro.local` | `Admin123!` |
| Vendedor | `vendedor@veltro.local` | `Vendedor123!` |

> Cambia estas credenciales antes de usar el sistema en un negocio real.

## Scripts principales

| Comando | Descripción |
| --- | --- |
| `npm run dev` | API + frontend en modo desarrollo |
| `npm run build` | Compila shared, backend y frontend |
| `npm test` | Pruebas automatizadas |
| `npm run db:generate` | Genera el cliente Prisma |
| `npm run db:start` | Inicia el PostgreSQL local |
| `npm run db:stop` | Detiene el PostgreSQL local |
| `npm run db:status` | Estado del PostgreSQL local |
| `npm run db:psql` | Consola SQL de la base `veltro_pos` |
| `npm run db:migrate` | Aplica migraciones |
| `npm run db:seed` | Datos de demostración |
| `npm run db:studio` | Prisma Studio |

## PWA y escritorio

- **PWA:** el backend sirve la aplicación instalable (`manifest.webmanifest`, service worker y shell offline). Se instala desde el navegador en Android, iOS o escritorio. La API nunca se cachea.
- **Escritorio (Electron):** `npm run desktop:dev` con el frontend de desarrollo en marcha, o `VELTRO_APP_URL=http://localhost:3000` contra el backend. `npm run desktop:dist` genera el instalador de Windows en `desktop/release/`.

> La PWA abre sin red y las **ventas** se encolan en IndexedDB cuando el servidor local no responde; se reintentan automáticamente conservando su `Idempotency-Key`, por lo que el servidor nunca las registra dos veces. La cola es por dispositivo y por usuario. Los movimientos manuales de inventario y caja todavía requieren conexión.

## Red local

El equipo principal ejecuta el backend y PostgreSQL. Los demás dispositivos
(PC, tablets, celulares) acceden a la PWA apuntando a la IP del equipo
principal, por ejemplo `http://192.168.1.10:3000`. El backend sirve el frontend
compilado y expone la API en `/api`.

## Respaldos

```powershell
# Respaldo
& "$env:LOCALAPPDATA\Veltro\pgsql\bin\pg_dump.exe" -h localhost -U postgres -F c -f "respaldo-veltro.dump" veltro_pos

# Restauración (sobre una base vacía)
& "$env:LOCALAPPDATA\Veltro\pgsql\bin\pg_restore.exe" -h localhost -U postgres -d veltro_pos "respaldo-veltro.dump"
```

## Documentación

- [Arquitectura](docs/ARCHITECTURE.md)
- [Hoja de ruta](docs/ROADMAP.md)

## Licencia

Propietario. Todos los derechos reservados.
