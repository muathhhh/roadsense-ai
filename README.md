# RoadSense AI

> منصة اكتشاف أضرار الطرق بالرؤية الحاسوبية، مع طبقة تحليلات وذكاء تجاري لدعم قرارات الصيانة.

An end-to-end computer vision and analytics platform that detects road damage (potholes, cracks) from images, scores road health, and surfaces maintenance priorities through a BI dashboard.

---

## نظرة عامة | Overview

يعالج RoadSense مشكلة عملية: **كيف تعرف بلدية أي الشوارع تصلح أولًا؟**

النظام يستقبل صور الطرق، يكتشف الأضرار بنموذج YOLOv8 مدرَّب، يمرّرها على **مراجعة بشرية إلزامية**، ثم يحسب درجة صحة لكل شارع ويولّد أولويات صيانة مدعومة بالبيانات.

---

## المعمارية | Architecture
┌─────────────┐     ┌──────────────┐     ┌──────────────┐
│  Next.js 14 │────▶│   FastAPI    │────▶│  Firestore   │
│  (Frontend) │     │  (Backend)   │     │  (NoSQL/OLTP)│
└─────────────┘     └──────┬───────┘     └──────────────┘
│
┌──────────┼──────────┐
▼          ▼          ▼
┌──────────┐ ┌─────────┐ ┌──────────┐
│  YOLOv8  │ │ pandas  │ │Cloudinary│
│(Detection)│ │(Analytics)│ │ (Images) │
└──────────┘ └─────────┘ └──────────┘

**تدفّق البيانات:**
صورة → YOLOv8 → اكتشاف (pending) → مراجعة بشرية → Health Score → BI Dashboard
│
rejected ──▶ يُحفظ لإعادة التدريب

---

## التقنيات | Tech Stack

| الطبقة | التقنية |
|---|---|
| **Frontend** | Next.js 14 (App Router), React 18, Tailwind CSS, Recharts, Leaflet |
| **Backend** | FastAPI, Python 3.12, Pydantic |
| **AI/CV** | YOLOv8 (Ultralytics), PyTorch, OpenCV |
| **Analytics** | pandas, NumPy |
| **Database** | Cloud Firestore |
| **Auth** | Firebase Authentication (RBAC: admin / viewer) |
| **Storage** | Cloudinary |
| **Maps** | Leaflet + OpenStreetMap |
| **Export** | jsPDF, html2canvas, SheetJS |

---

## الميزات | Features

### التشغيل
- رفع صور وتحليلها آنيًا بـ YOLOv8
- **مراجعة بشرية إلزامية** — كل اكتشاف يبدأ `pending`
- خريطة تفاعلية بمواقع الأضرار
- Road Health Score قابل للمعايرة (0–100)

### التحليلات والذكاء التجاري
- **12 مؤشر أداء** بعدّادات متحرّكة
- **8 رسوم تفاعلية**: اتجاهات زمنية، توزيعات، مقارنات شهرية، ساعات الذروة، كثافة/كم
- **مقاييس BI**: معدّل الإيجابيات الكاذبة، النمو الشهري/الأسبوعي، الأضرار لكل كم
- **رؤى تلقائية**: كشف التركّز الجغرافي، تسارع التدهور، تراكم المراجعات
- **ملخّص تنفيذي** مُولَّد آليًا
- **مستكشف بيانات**: 7 فلاتر + بحث + ترتيب + pagination
- **تصدير**: PDF, Excel (5 أوراق), CSV

### تحليلات النموذج
- توزيع درجات الثقة
- Precision / Recall / F1 لكل فئة
- مصفوفة نتائج المراجعة
- بطاقة نموذج موثّقة

---

## القرارات التقنية | Engineering Decisions

قيدٌ محوري في المشروع: **صفر تكلفة تشغيلية**. صاغ هذا القيد عدة قرارات:

| القرار | البديل المرفوض | السبب |
|---|---|---|
| **Cloudinary** للصور | Firebase Storage | Storage صار يتطلب خطة Blaze مدفوعة. Cloudinary يعطي 25GB مجانًا + رابط دائم بدل Signed URL مؤقت |
| **حساب Health Score في الباك-إند** | Cloud Functions | Functions تتطلب Blaze. الحساب عبر Admin SDK يبقينا على Spark المجانية |
| **Leaflet + OSM** | Google Maps | Google Maps يتطلب بطاقة ائتمان |
| **pandas للتحليلات** | استعلامات Firestore متعددة | Firestore يفتقر لـ aggregations. جلب مرة واحدة + معالجة في الذاكرة = أرخص وأسرع، ويبقينا داخل حصة 50K قراءة/يوم |
| **كاش 60 ثانية** | استعلام مباشر لكل طلب | الداشبورد يستدعي عدة endpoints معًا — الكاش يمنع استنزاف الحصة |
| **لا حذف للسجلات المرفوضة** | حذف نهائي | الرفض بيانات تدريب ثمينة — تُحفظ بـ `status="rejected"` |

### ملاحظة معمارية

الطبقة التحليلية (pandas) تعمل كـ **OLAP فوق مخزن OLTP** (Firestore). مع نمو البيانات، تُستبدل بمستودع بيانات فعلي (PostgreSQL/BigQuery) **بلا تغيير في واجهة الـ API** — الفصل مقصود.

---

## نموذج الرؤية الحاسوبية | The CV Model

**roadsense_v2** — YOLOv8n مدرَّب على 4,254 صورة مدمجة (Pothole-1 + Road-Crack-Kaggle).

| الفئة | mAP50 | Precision | Recall |
|---|---|---|---|
| pothole | 0.369 | 0.498 | 0.426 |
| crack | 0.592 | 0.525 | 0.631 |

### لماذا نموذج بدقّة متوسطة؟

**هذا قرار تصميمي، لا قصور.** النظام مبني على أن **النموذج ليس المرجع النهائي**:

- كل اكتشاف يدخل بحالة `pending`
- مراجع بشري يؤكّد أو يرفض
- **المراجعة البشرية هي خط الدفاع**، لا دقة النموذج وحدها
- السجلات المرفوضة تُغذّي إعادة التدريب

هذا النمط (**human-in-the-loop**) مناسب حين تكون كلفة الخطأ عالية (إرسال فرق صيانة لموقع سليم) وبيانات التدريب محدودة.

**أولوية التحسين القادمة:** recall الحفر (0.426) هو الأضعف — يحتاج صورًا محلية إضافية.

### حدّ منهجي مهم

الـ **Precision** في لوحة أداء النموذج **مقيس فعليًا** من المراجعة البشرية.

الـ **Recall تقديري** من بيانات التدريب، لأن النظام **لا يرصد السلبيات الكاذبة** — الأضرار التي فوّتها النموذج ولم يرها أحد. قياسه تشغيليًا يتطلب مسحًا يدويًا لعيّنة مرجعية.

*هذا موثّق صراحة في الواجهة نفسها.*

---

## ⚠️ البيانات المعروضة | Demo Data

**البيانات في هذا العرض تركيبية (synthetic)**، مولّدة عبر `seed_analytics.py`:

- 40 شارعًا، 8 أحياء (جدة)
- ~800 اكتشاف على 6 أشهر
- توزيعات مصمَّمة لتحاكي الواقع (اتجاه تدهور تصاعدي، تركّز جغرافي، ارتباط الثقة بالخطورة)

**السبب:** التحليلات الزمنية والمقاييس الإحصائية تتطلب حجم بيانات لا يمكن جمعه إلا عبر أشهر من التشغيل الفعلي.

**المنطق التحليلي كامل ويعمل على بيانات حقيقية دون أي تغيير** — البيانات فقط هي المولّدة.

---

## التشغيل محليًا | Running Locally

### المتطلبات
- Python 3.12 (⚠️ 3.13+ غير متوافقة مع torch/numpy وقت الكتابة)
- Node.js 18+
- مشروع Firebase (خطة Spark المجانية)
- حساب Cloudinary (مجاني)

### الباك-إند

```bash
cd backend
py -3.12 -m venv venv
.\venv\Scripts\Activate.ps1     # Windows
pip install -r requirements.txt

# ضع serviceAccountKey.json في هذا المجلد
# أنشئ .env:
#   CLOUDINARY_CLOUD_NAME=...
#   CLOUDINARY_API_KEY=...
#   CLOUDINARY_API_SECRET=...

# ضع أوزان النموذج في app/models/roadsense_v2.pt

python seed_analytics.py         # بيانات تجريبية (اختياري)
uvicorn app.main:app --reload
```

→ `http://127.0.0.1:8000/docs`

### الفرونت-إند

```bash
cd frontend
npm install

# أنشئ .env.local بمفاتيح Firebase Web:
#   NEXT_PUBLIC_FIREBASE_API_KEY=...
#   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
#   NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
#   NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
#   NEXT_PUBLIC_FIREBASE_APP_ID=...
#   NEXT_PUBLIC_API_URL=http://127.0.0.1:8000

npm run dev
```

→ `http://localhost:3000`

### أول مستخدم admin

1. Firebase Console → Authentication → Add user
2. انسخ الـ UID
3. Firestore → collection `users` → وثيقة بنفس الـ UID → حقل `role: "admin"`

---

## بنية المشروع | Project Structure
roadsense/
├── backend/
│   ├── app/
│   │   ├── routers/          # damage_reports, roads, reports, analytics
│   │   ├── services/         # yolo_inference, health_score, analytics, storage
│   │   ├── models/           # roadsense_v2.pt (غير مُتتبَّع)
│   │   ├── dependencies.py   # مصادقة Firebase + RBAC
│   │   ├── schemas.py        # نماذج Pydantic
│   │   └── main.py
│   ├── seed_analytics.py     # مولّد البيانات التجريبية
│   └── requirements.txt
│
└── frontend/
├── app/
│   ├── dashboard/        # عرض تشغيلي + خريطة
│   ├── analytics/        # لوحة BI (12 KPI + 8 رسوم)
│   ├── explore/          # مستكشف البيانات
│   ├── ml/               # أداء النموذج
│   ├── reports/          # التقارير والتصدير
│   ├── upload/           # رفع وتحليل
│   └── damage/[id]/      # تفاصيل ومراجعة
├── components/
└── lib/                  # api, auth-context, theme-context

---

## API

| Endpoint | الوصف |
|---|---|
| `POST /api/damage-reports/analyze` | رفع صورة → YOLO → إنشاء سجلات `pending` |
| `PATCH /api/damage-reports/{id}/review` | تأكيد / رفض اكتشاف |
| `POST /api/roads/{id}/recalculate-score` | إعادة حساب Health Score |
| `GET /api/analytics/overview` | KPIs + رسوم + BI + رؤى (طلب واحد) |
| `GET /api/analytics/explore` | بحث وفلترة مع pagination |
| `GET /api/analytics/model-performance` | Precision / Recall / F1 |

توثيق تفاعلي كامل: `/docs`

---

## قيود معروفة | Known Limitations

- **Recall غير مقيس تشغيليًا** (لا رصد للسلبيات الكاذبة)
- **الموقع الجغرافي** يُؤخذ من نقطة الشارع التمثيلية، لا من EXIF الصورة
- **معايرة Health Score**: الأوزان مبدئية، تحتاج ضبطًا مع بيانات ميدانية حقيقية
- **فئتان فقط**: pothole, crack (لا علامات طريق ولا هبوط)
- **إعادة حساب الدرجة يدوية** (لا Cloud Functions — قيد الخطة المجانية)

---

## الرخصة | License

الكود: MIT
النموذج: يستخدم Ultralytics YOLOv8 (**AGPL-3.0**) — أي استخدام تجاري مغلق المصدر يتطلب رخصة تجارية من Ultralytics.