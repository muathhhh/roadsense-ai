# RoadSense AI — حساب Road Health Score (نطاق MVP)
# المسار: /app/services/health_score.py
#
# معادلة مبسّطة قابلة للمعايرة — الأوزان هنا متغيرات، مو أرقام ثابتة بمنطق الحساب،
# كما اتُّفق عليه بتحليل المتطلبات (تحتاج معايرة لاحقًا مع بيانات حقيقية من الميدان)

from datetime import datetime, timezone

# أوزان قابلة للتعديل من مكان واحد — لاحقًا تُنقل لإعدادات قابلة للتغيير من لوحة التحكم
WEIGHTS = {
    "pothole_high": 8,
    "pothole_medium": 4,
    "pothole_low": 1.5,
    "crack_high": 5,
    "crack_medium": 2.5,
    "crack_low": 1,
    "staleness_per_month": 2,  # نقطة تُخصم لكل شهر منذ آخر تحديث بدون صيانة
}

SEVERITY_KEY = {"high": "high", "medium": "medium", "low": "low"}


def calculate_health_score(damage_reports: list[dict], last_maintenance: datetime | None = None) -> dict:
    """
    damage_reports: قائمة من dict فيها {type, severity} لكل الأضرار المؤكدة (status == confirmed) على هذا الشارع فقط
    يرجع: {"score": float, "factors": dict} — factors تُحفظ في roadHealthScores للشفافية
    """
    score = 100.0
    pothole_count = 0
    crack_count = 0

    for report in damage_reports:
        damage_type = report.get("type")
        severity = report.get("severity")
        if damage_type == "pothole":
            pothole_count += 1
            score -= WEIGHTS.get(f"pothole_{severity}", 0)
        elif damage_type == "crack":
            crack_count += 1
            score -= WEIGHTS.get(f"crack_{severity}", 0)

    if last_maintenance:
        months_since = (datetime.now(timezone.utc) - last_maintenance).days / 30
        score -= months_since * WEIGHTS["staleness_per_month"]

    score = max(0, min(100, round(score, 1)))

    return {
        "score": score,
        "factors": {
            "potholeCount": pothole_count,
            "crackCount": crack_count,
        },
    }
