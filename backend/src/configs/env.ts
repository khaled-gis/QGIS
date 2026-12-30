import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  MONGODB_URI: z.string().optional(),
  DATA_SOURCE: z.enum(['mongodb', 'seed']).default('seed'),
  JWT_SECRET: z.string().min(16).optional(),
  ALLOWED_ORIGIN: z.string().default('http://localhost:5173'),
  ATLAS_PDF_URL: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
}

export const env = parsed.success
  ? parsed.data
  : {
      NODE_ENV: 'development' as const,
      DATA_SOURCE: 'seed' as const,
      ALLOWED_ORIGIN: 'http://localhost:5173',
      MONGODB_URI: undefined,
      JWT_SECRET: undefined,
      ATLAS_PDF_URL: undefined,
    };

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
