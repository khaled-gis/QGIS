export function getDataSource(): 'mongodb' | 'seed' {
  if (process.env.DATA_SOURCE === 'mongodb' && process.env.MONGODB_URI) {
    return 'mongodb';
  }
  if (process.env.MONGODB_URI && process.env.DATA_SOURCE !== 'seed') {
    return 'mongodb';
  }
  return 'seed';
}

export function getAllowedOrigins(): string[] {
  return (process.env.ALLOWED_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

export function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET must be set in production');
    }
    return new TextEncoder().encode('dev-only-qgis-pro-jwt-secret-change-in-prod-2026');
  }
  return new TextEncoder().encode(secret);
}
