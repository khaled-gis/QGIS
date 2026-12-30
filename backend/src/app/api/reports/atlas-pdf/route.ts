import type { NextRequest } from 'next/server';
import { requireAuth } from '@/helpers/auth';
import { ok } from '@/helpers/response';

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.error) return auth.error;

  const url = process.env.ATLAS_PDF_URL?.trim() || null;
  return ok({
    available: Boolean(url),
    url,
    filename: 'Syria_Idlib_GIS_Atlas.pdf',
    pages: 5,
    note: url
      ? 'الأطلس جاهز للتحميل من التخزين السحابي.'
      : 'يمكنك رفع Syria_Idlib_GIS_Atlas.pdf إلى Vercel Blob أو Cloudinary وتعيين ATLAS_PDF_URL، أو استخدام التصدير الحي من صفحة التقارير.',
  });
}
