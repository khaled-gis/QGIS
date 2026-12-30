import { connectDB } from '@/configs/db';
import { getDataSource } from '@/configs/env';
import { ok } from '@/helpers/response';

export async function GET() {
  const source = getDataSource();
  let dbStatus: 'connected' | 'not_configured' | 'error' = 'not_configured';

  if (source === 'mongodb') {
    try {
      await connectDB();
      dbStatus = 'connected';
    } catch {
      dbStatus = 'error';
    }
  }

  return ok({
    status: 'ok',
    dataSource: source,
    database: dbStatus,
    timestamp: new Date().toISOString(),
  });
}
