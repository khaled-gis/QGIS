import type { NextRequest } from 'next/server';
import { getDataSource } from '@/configs/env';
import { requireAuth } from '@/helpers/auth';
import { ok } from '@/helpers/response';

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.error) return auth.error;
  return ok({
    user: auth.user,
    dataSource: getDataSource(),
  });
}
