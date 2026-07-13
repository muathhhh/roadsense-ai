# RoadSense AI — Endpoints الشوارع و Road Health Score (نطاق MVP)
# المسار: /app/routers/roads.py

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from typing import Optional

from app.dependencies import get_current_user, require_admin
from app.firebase_admin_init import db
from app.services.health_score import calculate_health_score

router = APIRouter(prefix="/api/roads", tags=["roads"])


@router.get("/")
async def list_roads(
    district: Optional[str] = Query(None),
    min_score: Optional[float] = Query(None, description="لجلب الشوارع تحت درجة معينة (تحتاج صيانة)"),
    user: dict = Depends(get_current_user),
):
    query = db.collection("roads")
    if district:
        query = query.where("district", "==", district)

    docs = query.stream()
    results = [{"id": doc.id, **doc.to_dict()} for doc in docs]

    if min_score is not None:
        results = [r for r in results if r.get("healthScore", 100) <= min_score]

    # ترتيب: الأسوأ حالة أولًا — يطابق ترتيب الأولويات المطلوب بالمرحلة 1
    results.sort(key=lambda r: r.get("healthScore", 100))
    return results


@router.get("/{road_id}")
async def get_road(road_id: str, user: dict = Depends(get_current_user)):
    doc = db.collection("roads").document(road_id).get()
    if not doc.exists:
        raise HTTPException(status_code=404, detail="الشارع غير موجود")

    road_data = {"id": doc.id, **doc.to_dict()}

    # سجل تاريخي لدرجة الصحة لهذا الشارع (لميزة المقارنة الشهرية المستقبلية)
    history_docs = (
        db.collection("roadHealthScores")
        .where("roadId", "==", road_id)
        .order_by("calculatedAt", direction="DESCENDING")
        .limit(12)
        .stream()
    )
    road_data["scoreHistory"] = [h.to_dict() for h in history_docs]

    return road_data


@router.post("/{road_id}/recalculate-score")
async def recalculate_health_score(road_id: str, user: dict = Depends(require_admin)):
    """
    يُستدعى بعد أي تأكيد/رفض ضرر جديد على هذا الشارع (يدويًا من الـ Frontend الآن في MVP،
    بدون Cloud Functions تلقائية — حسب القرار المتفق عليه للبقاء على الخطة المجانية)
    """
    road_ref = db.collection("roads").document(road_id)
    if not road_ref.get().exists:
        raise HTTPException(status_code=404, detail="الشارع غير موجود")

    confirmed_reports = [
        doc.to_dict()
        for doc in db.collection("damageReports")
        .where("roadId", "==", road_id)
        .where("status", "==", "confirmed")
        .stream()
    ]

    result = calculate_health_score(confirmed_reports)
    now = datetime.now(timezone.utc)

    road_ref.update({
        "healthScore": result["score"],
        "damageCount": len(confirmed_reports),
        "lastUpdated": now,
    })

    db.collection("roadHealthScores").document().set({
        "roadId": road_id,
        "score": result["score"],
        "calculatedAt": now,
        "factors": result["factors"],
    })

    return {"roadId": road_id, "healthScore": result["score"], "factors": result["factors"]}
