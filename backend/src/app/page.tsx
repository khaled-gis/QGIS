import { getDataSource } from '@/configs/env';

export default function HomePage() {
  const source = getDataSource();
  return (
    <main style={{ maxWidth: 680, margin: '3rem auto' }}>
      <h1 style={{ fontSize: '1.75rem', marginBottom: '0.5rem' }}>QGIS PRO — Backend API</h1>
      <p style={{ color: '#94a3b8' }}>
        خادم Next.js App Router يعمل بنجاح. مصدر البيانات الحالي:{' '}
        <strong style={{ color: source === 'mongodb' ? '#34d399' : '#fbbf24' }}>{source}</strong>
      </p>
      <p style={{ color: '#64748b', marginTop: '1rem' }}>
        نقطة الفحص: <code>/api/health</code>
      </p>
    </main>
  );
}
