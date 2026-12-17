/** Valida las variables de entorno mínimas antes de arrancar la aplicación. */
export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const databaseUrl = config.DATABASE_URL;
  if (typeof databaseUrl !== 'string' || !/^postgres(ql)?:\/\//.test(databaseUrl)) {
    throw new Error('DATABASE_URL es obligatoria y debe ser una URL de PostgreSQL.');
  }

  const secret = config.JWT_ACCESS_SECRET;
  if (typeof secret !== 'string' || secret.length < 32) {
    throw new Error('JWT_ACCESS_SECRET es obligatoria y debe tener al menos 32 caracteres.');
  }

  const port = Number(config.PORT ?? 3000);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error('PORT debe ser un puerto válido.');
  }

  return { ...config, PORT: port };
}
