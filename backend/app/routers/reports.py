# RoadSense AI — Endpoint إحصائيات التقارير (نطاق MVP)
# المسار: /app/routers/reports.py
#
# قرار من المرحلة 3: لا نولّد/نخزّن PDF من الـ Backend — نرجع بيانات JSON فقط،
# وتوليد الـ PDF فعليًا يتم من طرف الـ Frontend (client-side) لتفادي أي تكلفة تخزين إضافية

from fastapi import APIRouter, Depends
from app.dependencies import get_current_user
from app.firebase_admin_init import db
from app.schemas import ReportsSummary

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.get("/summary", response_model=ReportsSummary)
async def get_reports_summary(user: dict = Depends(get_current_user)):
    all_reports = [doc.to_dict() for doc in db.collection("damageReports").stream()]
    all_roads = [doc.to_dict() for doc in db.collection("roads").stream()]

    confirmed = [r for r in all_reports if r.get("status") == "confirmed"]

    damages_by_type = {}
    for report in confirmed:
        damage_type = report.get("type", "unknown")
        damages_by_type[damage_type] = damages_by_type.get(damage_type, 0) + 1

    high_severity_count = sum(1 for r in confirmed if r.get("severity") == "high")

    scores = [r.get("healthScore", 100) for r in all_roads]
    average_score = round(sum(scores) / len(scores), 1) if scores else 100.0

    roads_needing_maintenance = sum(1 for s in scores if s < 60)

    top_priority = sorted(all_roads, key=lambda r: r.get("healthScore", 100))[:10]
    top_priority_simplified = [
        {"name": r.get("name"), "district": r.get("district"), "healthScore": r.get("healthScore")}
        for r in top_priority
    ]

    return ReportsSummary(
        totalDamages=len(confirmed),
        highSeverityCount=high_severity_count,
        averageHealthScore=average_score,
        roadsNeedingMaintenance=roads_needing_maintenance,
        damagesByType=damages_by_type,
        topPriorityRoads=top_priority_simplified,
    )
