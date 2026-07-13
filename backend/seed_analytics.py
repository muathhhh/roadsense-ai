# RoadSense AI — توليد بيانات تجريبية للتحليلات
# ⚠️ بيانات تركيبية (Synthetic Demo Data) — موثّقة في README
#    الغرض: عرض قدرات التحليل والـ BI بحجم بيانات واقعي
#
# تشغيل: python seed_analytics.py
# تحذير: يحذف بيانات roads/damageReports القديمة أولًا

import random
from datetime import datetime, timezone, timedelta
from app.firebase_admin_init import db

random.seed(42)  # قابلية إعادة الإنتاج

DISTRICTS = {
    "الروضة":       (21.5810, 39.1650),
    "السلامة":      (21.5720, 39.1890),
    "الشرفية":      (21.5230, 39.1780),
    "الأندلس":      (21.5650, 39.1420),
    "الزهراء":      (21.5480, 39.1560),
    "النزهة":       (21.6010, 39.1740),
    "المروة":       (21.6180, 39.2050),
    "البوادي":      (21.5930, 39.1520),
}

ROAD_PREFIXES = ["طريق", "شارع"]
ROAD_NAMES = [
    "الملك عبدالعزيز", "فلسطين", "المدينة المنورة", "التحلية", "الأمير سلطان",
    "الأمير ماجد", "حراء", "الأربعين", "الستين", "الأمير متعب",
    "صاري", "الروضة", "الأمير محمد بن عبدالعزيز", "المكرونة", "الأندلس",
    "الملك فهد", "التخصصي", "الحمراء", "قريش", "الملك خالد",
    "الرحاب", "النهضة", "المنتزهات", "الجامعة", "الكورنيش",
    "المطار", "الحرمين", "المشاعر", "السبعين", "المهندسين",
    "البترجي", "الجزائر", "الصفا", "المرجان", "الياسمين",
    "الشاطئ", "الفيصلية", "النسيم", "الربوة", "الخالدية",
]

TYPES = ["pothole", "crack"]
SEVERITIES = ["low", "medium", "high"]

# أوزان تُطابق WEIGHTS في health_score.py
WEIGHTS = {
    "pothole_high": 8, "pothole_medium": 4, "pothole_low": 1.5,
    "crack_high": 5, "crack_medium": 2.5, "crack_low": 1,
}

DAYS_BACK = 180  # 6 أشهر
TARGET_DETECTIONS = 800


def wipe(collection):
    """حذف على دفعات — Firestore يحدّ 500 عملية لكل batch"""
    docs = list(db.collection(collection).stream())
    for i in range(0, len(docs), 400):
        batch = db.batch()
        for doc in docs[i:i + 400]:
            batch.delete(doc.reference)
        batch.commit()
    print(f"🗑  حُذف {len(docs)} من {collection}")


def jitter(coord, spread=0.012):
    return coord + random.uniform(-spread, spread)


print("تنظيف البيانات القديمة...")
for c in ["damageReports", "roads", "roadHealthScores", "aiResults"]:
    wipe(c)

# ---------- الشوارع ----------
print("\nإنشاء الشوارع...")
roads = []
districts = list(DISTRICTS.keys())

for i, name in enumerate(ROAD_NAMES):
    district = districts[i % len(districts)]
    base_lat, base_lng = DISTRICTS[district]
    road_id = f"road_{i+1:03d}"

    roads.append({
        "id": road_id,
        "name": f"{random.choice(ROAD_PREFIXES)} {name}",
        "district": district,
        "location": {"lat": jitter(base_lat), "lng": jitter(base_lng)},
        # الطول يُستخدم في مقياس "أضرار لكل كيلومتر"
        "lengthKm": round(random.uniform(0.8, 7.5), 1),
        "healthScore": 100.0,
        "damageCount": 0,
    })

# ---------- الأضرار ----------
print("إنشاء الأضرار...")
now = datetime.now(timezone.utc)
reports = []

# بعض الشوارع "سيئة" عمدًا — يخلق تباينًا واقعيًا للتحليل
hot_roads = random.sample(roads, 10)

for _ in range(TARGET_DETECTIONS):
    # الشوارع الساخنة تحصل على أضرار أكثر (توزيع غير منتظم = واقعي)
    road = random.choice(hot_roads) if random.random() < 0.45 else random.choice(roads)

    # اتجاه زمني: التدهور يتزايد كلما اقتربنا من الحاضر
    weight = random.random() ** 0.65
    days_ago = int(DAYS_BACK * (1 - weight))
    detected_at = now - timedelta(
        days=days_ago,
        hours=random.choice([7, 8, 9, 10, 11, 14, 15, 16, 17]),  # ساعات عمل — لتحليل peak hours
        minutes=random.randint(0, 59),
    )

    dtype = random.choices(TYPES, weights=[0.42, 0.58])[0]
    severity = random.choices(SEVERITIES, weights=[0.35, 0.42, 0.23])[0]

    # الثقة ترتبط بالخطورة (اكتشافات قوية = أوضح)
    conf_base = {"low": 0.45, "medium": 0.58, "high": 0.72}[severity]
    confidence = round(min(0.97, max(0.40, random.gauss(conf_base, 0.09))), 3)

    # حالة المراجعة — الثقة العالية أرجح أن تُؤكَّد (يعطينا false-positive rate واقعي)
    if days_ago < 12:
        status = "pending"  # الحديث لم يُراجع بعد
    else:
        p_confirm = min(0.93, confidence + 0.15)
        status = "confirmed" if random.random() < p_confirm else "rejected"

    reviewed_at = None
    if status != "pending":
        reviewed_at = detected_at + timedelta(days=random.randint(1, 6))

    reports.append({
        "roadId": road["id"],
        "type": dtype,
        "severity": severity,
        "confidence": confidence,
        "location": {
            "lat": jitter(road["location"]["lat"], 0.004),
            "lng": jitter(road["location"]["lng"], 0.004),
        },
        "imageUrl": f"https://placehold.co/600x400/e2e8f0/64748b?text={dtype}",
        "status": status,
        "detectedAt": detected_at,
        "reviewedBy": "8VInENFx5vfCsZw2k3m7ZCbrOvt2" if status != "pending" else None,
        "reviewedAt": reviewed_at,
        # زمن المعالجة — لمقياس أداء النموذج
        "processingMs": random.randint(180, 950),
        "modelVersion": "roadsense_v2",
        "isSynthetic": True,  # ← علامة صريحة: بيانات تجريبية
    })

# ---------- حساب healthScore الحقيقي ----------
print("حساب درجات الصحة...")
for road in roads:
    confirmed = [
        r for r in reports
        if r["roadId"] == road["id"] and r["status"] == "confirmed"
    ]
    score = 100.0
    for r in confirmed:
        score -= WEIGHTS.get(f"{r['type']}_{r['severity']}", 0)

    road["healthScore"] = max(0, min(100, round(score, 1)))
    road["damageCount"] = len(confirmed)
    road["lastUpdated"] = now

# ---------- الكتابة ----------
print("\nالكتابة إلى Firestore...")

batch = db.batch()
for i, road in enumerate(roads):
    rid = road.pop("id")
    batch.set(db.collection("roads").document(rid), road)
    if (i + 1) % 400 == 0:
        batch.commit()
        batch = db.batch()
batch.commit()
print(f"✅ {len(roads)} شارع")

batch = db.batch()
for i, rep in enumerate(reports):
    batch.set(db.collection("damageReports").document(), rep)
    if (i + 1) % 400 == 0:
        batch.commit()
        batch = db.batch()
        print(f"   ... {i+1}")
batch.commit()
print(f"✅ {len(reports)} ضرر")

# ---------- ملخص ----------
confirmed = [r for r in reports if r["status"] == "confirmed"]
rejected = [r for r in reports if r["status"] == "rejected"]
pending = [r for r in reports if r["status"] == "pending"]

print("\n" + "=" * 45)
print("  ملخص البيانات التجريبية")
print("=" * 45)
print(f"  الشوارع          : {len(roads)}")
print(f"  الأحياء          : {len(DISTRICTS)}")
print(f"  إجمالي الاكتشافات: {len(reports)}")
print(f"    مؤكّدة         : {len(confirmed)}")
print(f"    مرفوضة        : {len(rejected)}")
print(f"    بانتظار المراجعة: {len(pending)}")
print(f"  الفترة           : {DAYS_BACK} يوم")
print(f"  متوسط صحة الطرق  : {sum(r['healthScore'] for r in roads)/len(roads):.1f}")
print("=" * 45)
print("\n⚠️  بيانات تركيبية للعرض — موثّقة في README")