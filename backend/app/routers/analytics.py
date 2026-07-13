# RoadSense AI — Endpoints التحليلات والذكاء التجاري
# المسار: /app/routers/analytics.py

from fastapi import APIRouter, Depends, Query
from typing import Optional

from app.dependencies import get_current_user
from app.services import analytics

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("/kpis")
async def kpis(user: dict = Depends(get_current_user)):
    return analytics.get_kpis()


@router.get("/charts")
async def charts(user: dict = Depends(get_current_user)):
    return analytics.get_charts()


@router.get("/bi")
async def bi_metrics(user: dict = Depends(get_current_user)):
    return analytics.get_bi_metrics()


@router.get("/model-performance")
async def model_performance(user: dict = Depends(get_current_user)):
    return analytics.get_model_performance()


@router.get("/insights")
async def insights(user: dict = Depends(get_current_user)):
    return analytics.get_insights()


@router.get("/overview")
async def overview(user: dict = Depends(get_current_user)):
    """كل شي في طلب واحد — يقلّل رحلات الشبكة عند تحميل الداشبورد"""
    return {
        "kpis": analytics.get_kpis(),
        "charts": analytics.get_charts(),
        "bi": analytics.get_bi_metrics(),
        "insights": analytics.get_insights(),
    }


@router.get("/explore")
async def explore(
    search: str = Query(""),
    district: str = Query(""),
    road_id: str = Query(""),
    type: str = Query(""),
    severity: str = Query(""),
    status: str = Query(""),
    min_confidence: float = Query(0),
    date_from: str = Query(""),
    date_to: str = Query(""),
    sort_by: str = Query("detectedAt"),
    sort_desc: bool = Query(True),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=5, le=100),
    user: dict = Depends(get_current_user),
):
    return analytics.query_damages(
        search=search, district=district, road_id=road_id,
        damage_type=type, severity=severity, status=status,
        min_confidence=min_confidence, date_from=date_from, date_to=date_to,
        sort_by=sort_by, sort_desc=sort_desc, page=page, page_size=page_size,
    )


@router.get("/filters")
async def filter_options(user: dict = Depends(get_current_user)):
    return analytics.get_filter_options()


@router.post("/refresh")
async def refresh(user: dict = Depends(get_current_user)):
    """تفريغ الكاش — يدعم زر التحديث في الداشبورد"""
    analytics.invalidate_cache()
    return {"status": "refreshed"}