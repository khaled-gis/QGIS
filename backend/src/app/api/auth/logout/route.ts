import { clearSessionCookie } from '@/helpers/auth';
import { ok } from '@/helpers/response';

export async function POST() {
  const res = ok({ loggedOut: true }, 200, 'تم تسجيل الخروج بنجاح');
  clearSessionCookie(res);
  return res;
}
