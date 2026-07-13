# RoadSense AI — Pydantic schemas (نطاق MVP)
# المسار: /app/schemas.py

from pydantic import BaseModel, Field
from typing import Optional, Literal
from datetime import datetime


class GeoPoint(BaseModel):
    lat: float
    lng: float


class DamageReportOut(BaseModel):
    id: str
    roadId: str
    type: Literal["pothole", "crack"]
    severity: Literal["low", "medium", "high"]
    confidence: float
    location: GeoPoint
    imageUrl: str
    status: Literal["pending", "confirmed", "rejected"]
    detectedAt: datetime
    reviewedBy: Optional[str] = None
    reviewedAt: Optional[datetime] = None


class DamageReportReview(BaseModel):
    # الفعل اللي يطابق زرَّي "تأكيد الضرر" / "رفض الاكتشاف" بشاشة تفاصيل الضرر
    action: Literal["confirm", "reject"]


class RoadOut(BaseModel):
    id: str
    name: str
    district: str
    location: GeoPoint
    healthScore: float
    damageCount: int
    lastUpdated: datetime


class ReportsSummary(BaseModel):
    totalDamages: int
    highSeverityCount: int
    averageHealthScore: float
    roadsNeedingMaintenance: int
    damagesByType: dict
    topPriorityRoads: list


class AnalyzeImageResponse(BaseModel):
    imageId: str
    detections: list[DamageReportOut]
