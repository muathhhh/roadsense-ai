# RoadSense AI — تعبئة بيانات تجريبية (شوارع جدة)
# تشغيل: python seed.py

from datetime import datetime, timezone
from app.firebase_admin_init import db

ROADS = [
    {"id": "road_001", "name": "طريق الملك عبدالعزيز", "district": "الروضة",
     "location": {"lat": 21.5810, "lng": 39.1650}},
    {"id": "road_002", "name": "شارع فلسطين", "district": "السلامة",
     "location": {"lat": 21.5720, "lng": 39.1890}},
    {"id": "road_003", "name": "طريق المدينة المنورة", "district": "الشرفية",
     "location": {"lat": 21.5230, "lng": 39.1780}},
    {"id": "road_004", "name": "شارع التحلية", "district": "الأندلس",
     "location": {"lat": 21.5650, "lng": 39.1420}},
    {"id": "road_005", "name": "طريق الأمير سلطان", "district": "الزهراء",
     "location": {"lat": 21.5480, "lng": 39.1560}},
]

now = datetime.now(timezone.utc)

for road in ROADS:
    road_id = road.pop("id")
    db.collection("roads").document(road_id).set({
        **road,
        "healthScore": 100.0,
        "damageCount": 0,
        "lastUpdated": now,
    })
    print(f"✅ {road_id} — {road['name']}")

print(f"\nتم إنشاء {len(ROADS)} شوارع.")