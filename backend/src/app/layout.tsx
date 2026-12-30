import type { ReactNode } from 'react';

export const metadata = {
  title: 'QGIS PRO API',
  description: 'Next.js App Router Backend API with MongoDB & Mongoose',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', background: '#0f172a', color: '#f8fafc' }}>
        {children}
      </body>
    </html>
  );
}
