# RoadSense AI — Endpoints تحليل ومراجعة الأضرار (نطاق MVP)
# المسار: /app/routers/damage_reports.py

import os
import uuid
import tempfile
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, UploadFile, File, Form, HTTPException, Query
from typing import Optional

from app.dependencies import get_current_user, require_admin
from app.firebase_admin_init import db
from app.services.storage import upload_image
from app.services.yolo_inference import analyze_image, MODEL_VERSION
from app.schemas import DamageReportReview

router = APIRouter(prefix="/api/damage-reports", tags=["damage-reports"])

# متوافق مع Windows و Linux (Render) — لا تستخدم "/tmp" مباشرة
UPLOAD_TMP_DIR = os.path.join(tempfile.gettempdir(), "roadsense_uploads")
os.makedirs(UPLOAD_TMP_DIR, exist_ok=True)


@router.post("/analyze")
async def upload_and_analyze(
    image: UploadFile = File(...),
    road_id: str = Form(...),
    lat: float = Form(...),
    lng: float = Form(...),
    user: dict = Depends(require_admin),
):
    """
    يستقبل صورة، يحلّلها بـ YOLO، وينشئ سجل ضرر لكل اكتشاف بحالة "pending"
    بانتظار مراجعة الفاحص (تأكيد/رفض)
    """
    road_ref = db.collection("roads").document(road_id)
    if not road_ref.get().exists:
        raise HTTPException(status_code=404, detail="الشارع غير موجود")

    temp_filename = f"{uuid.uuid4()}_{image.filename}"
    temp_path = os.path.join(UPLOAD_TMP_DIR, temp_filename)
    with open(temp_path, "wb") as f:
        f.write(await image.read())

    try:
        detections = analyze_image(temp_path)

        if not detections:
            return {"message": "لم يتم اكتشاف أي ضرر بهذي الصورة", "detections": []}

        # الرفع فقط لو فيه اكتشاف فعلي — توفير من حصة Cloudinary المجانية
        image_url = upload_image(temp_path, public_id=temp_filename)
    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)

    now = datetime.now(timezone.utc)
    created_reports = []

    for detection in detections:
        report_ref = db.collection("damageReports").document()
        report_data = {
            "roadId": road_id,
            "type": detection["type"],
            "severity": detection["severity"],
            "confidence": detection["confidence"],
            "location": {"lat": lat, "lng": lng},
            "imageUrl": image_url,
            "status": "pending",
            "detectedAt": now,
            "reviewedBy": None,
            "reviewedAt": None,
        }
        report_ref.set(report_data)

        db.collection("aiResults").document().set({
            "imageId": temp_filename,
            "detections": [detection],
            "modelVersion": MODEL_VERSION,
            "processedAt": now,
        })

        created_reports.append({"id": report_ref.id, **report_data})

    return {"message": f"تم اكتشاف {len(detections)} ضرر", "detections": created_reports}


@router.get("/")
async def list_damage_reports(
    damage_type: Optional[str] = Query(None, alias="type"),
    severity: Optional[str] = Query(None),
    district: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    user: dict = Depends(get_current_user),
):
    """قائمة الأضرار مع فلاتر — تطابق فلاتر شاشة Dashboard"""
    query = db.collection("damageReports")

    if damage_type:
        query = query.where("type", "==", damage_type)
    if severity:
        query = query.where("severity", "==", severity)
    if status:
        query = query.where("status", "==", status)

    docs = query.stream()
    results = [{"id": doc.id, **doc.to_dict()} for doc in docs]

    # فلترة الحي بعد الجلب (district على roads لا damageReports)
    if district:
        road_ids_in_district = {
            r.id for r in db.collection("roads").where("district", "==", district).stream()
        }
        results = [r for r in results if r["roadId"] in road_ids_in_district]

    return results


@router.get("/{report_id}")
async def get_damage_report(report_id: str, user: dict = Depends(get_current_user)):
    doc = db.collection("damageReports").document(report_id).get()
    if not doc.exists:
        raise HTTPException(status_code=404, detail="السجل غير موجود")
    return {"id": doc.id, **doc.to_dict()}


@router.patch("/{report_id}/review")
async def review_damage_report(
    report_id: str,
    review: DamageReportReview,
    user: dict = Depends(require_admin),
):
    """
    زرَّي "تأكيد الضرر" / "رفض الاكتشاف"
    السجل لا يُحذف أبدًا حتى لو "rejected" — بيانات ثمينة لإعادة التدريب
    """
    report_ref = db.collection("damageReports").document(report_id)
    if not report_ref.get().exists:
        raise HTTPException(status_code=404, detail="السجل غير موجود")

    new_status = "confirmed" if review.action == "confirm" else "rejected"
    report_ref.update({
        "status": new_status,
        "reviewedBy": user["uid"],
        "reviewedAt": datetime.now(timezone.utc),
    })

    return {"id": report_id, "status": new_status}