# QGIS PRO — Full-Stack GIS Intelligence Platform

منصة ويب ديناميكية متكاملة (**Full-Stack**) لعرض وتحليل وإدارة الأهداف والأحداث والمسارات ونطاقات الخلايا التقديرية، مبنية بهندسة مفصولة بالكامل:

- **`frontend/`**: React 19 + Vite + TypeScript + Tailwind CSS v4 + Leaflet + TanStack Query + TanStack Table + Recharts + Zustand + React Hook Form + Zod + Sonner + Lucide + Motion
- **`backend/`**: Next.js 15 App Router API (`app/api/**/route.ts`) + TypeScript + **MongoDB / Mongoose** (`2dsphere` GeoJSON indexes) + Zod + JWT (`HttpOnly` cookies) + CORS مركزي
- **`shared/types/`**: عقود TypeScript المشتركة (بدون أي استيرادات Runtime خاصة بالخادم)

## المزايا الرئيسية
- **التاريخ بجانب كل عنصر**: `موقع: ... · YYYY-MM-DD`، `حدث: لقاء فلان بـ فلان · YYYY-MM-DD`، `مسار #...: ... · YYYY-MM-DD`.
- **خريطة تفاعلية بمستوى أطلس**:
  - 3 خرائط أساس (أطلس المحافظات السورية الكلاسيكي بالعربية، OpenStreetMap، خريطة داكنة).
  - تحكم بالطبقات: الأهداف، الأحداث، المسارات (مع أسهم اتجاه الحركة)، نطاقات الخلايا، وخرائط حرارية.
  - **شريط زمني تفاعلي (`Timeline Player`)** لتشغيل الأحداث والمسارات يوماً بيوم.
- **لوحة قيادة ديناميكية** ببطاقات KPI ومخططات `Recharts`.
- **إدارة كاملة (CRUD)** للأهداف والأحداث والمسارات مع مصادقة RBAC (`admin` / `analyst` / `user`).
- **دعم RTL/LTR** والوضع الداكن/الفاتح (`Dark` / `Light`).

## التشغيل المحلي

### 1. الواجهة الخلفية (`backend/`)
```bash
cd backend
cp .env.example .env.local
# اضبط JWT_SECRET و ALLOWED_ORIGIN
# اختيارياً: اضبط MONGODB_URI لربط MongoDB Atlas، أو اترك DATA_SOURCE=seed للعرض الفوري
npm install
npm run dev
```

### 2. الواجهة الأمامية (`frontend/`)
```bash
cd frontend
cp .env.example .env.local
# VITE_API_URL=http://localhost:3000
npm install
npm run dev
```

### 3. ترحيل البيانات إلى MongoDB لاحقاً
بعد إضافة `MONGODB_URI` في `backend/.env.local`:
```bash
cd backend
npm run seed
```
ثم غيّر `DATA_SOURCE=mongodb` وأعد التشغيل.

## النشر على Vercel (مشروعَين منفصلَين)
1. **Backend Project**: Root Directory = `backend`  
   متغيرات البيئة: `MONGODB_URI`, `JWT_SECRET`, `ALLOWED_ORIGIN`, `DATA_SOURCE`, `NODE_ENV=production`
2. **Frontend Project**: Root Directory = `frontend`  
   متغيرات البيئة: `VITE_API_URL=https://<your-backend>.vercel.app` (اختيارياً: `VITE_ATLAS_PDF_URL`)

## ملاحظة أمنية مهمة
ملفات البيانات الخام والحساسة (`backup_raw/`, `data/*.gpkg`, `*.qgz`, `exports/*.pdf`, `seed_data/*.json`, `.env*`) مستثناة افتراضياً في `.gitignore` لحماية الخصوصية.
