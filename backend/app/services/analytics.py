# RoadSense AI — محرّك التحليلات والذكاء التجاري (pandas)
# المسار: /app/services/analytics.py
#
# استراتيجية: نجلب البيانات مرة واحدة من Firestore، نحوّلها لـ DataFrame،
# ونشتق كل المقاييس منها. أرخص بكثير من استعلامات Firestore متعددة،
# ويبقينا داخل حصة Spark المجانية (50K قراءة/يوم).
#
# ملاحظة معمارية: هذي طبقة تحليلية (OLAP) فوق مخزن تشغيلي (Firestore/OLTP).
# مع نمو البيانات، تُستبدل بمستودع بيانات فعلي بلا تغيير الواجهة.

from datetime import datetime, timezone, timedelta
import pandas as pd
import numpy as np

from app.firebase_admin_init import db

# نفس أوزان health_score.py — مصدر واحد للحقيقة عند الحساب المقارن
SEVERITY_WEIGHT = {"low": 1, "medium": 2, "high": 3}

_CACHE = {"data": None, "at": None}
CACHE_TTL = timedelta(seconds=60)


# ──────────────────────────── تحميل البيانات ────────────────────────────

def _fetch_frames(force: bool = False) -> tuple[pd.DataFrame, pd.DataFrame]:
    """
    يجلب damageReports و roads ويرجعهما كـ DataFrames.
    مُخزَّن مؤقتًا 60 ثانية — الداشبورد يستدعي عدة endpoints بنفس اللحظة،
    فبدون كاش نستهلك حصة القراءة بسرعة.
    """
    now = datetime.now(timezone.utc)
    if not force and _CACHE["data"] and now - _CACHE["at"] < CACHE_TTL:
        return _CACHE["data"]

    reports = [{"id": d.id, **d.to_dict()} for d in db.collection("damageReports").stream()]
    roads = [{"id": d.id, **d.to_dict()} for d in db.collection("roads").stream()]

    df_r = pd.DataFrame(reports)
    df_rd = pd.DataFrame(roads)

    if not df_r.empty:
        df_r["detectedAt"] = pd.to_datetime(df_r["detectedAt"], utc=True)
        if "reviewedAt" in df_r:
            df_r["reviewedAt"] = pd.to_datetime(df_r["reviewedAt"], utc=True, errors="coerce")

        # إثراء: ننضم على roads لجلب الحي واسم الشارع (يعادل JOIN)
        if not df_rd.empty:
            lookup = df_rd.set_index("id")[["name", "district", "lengthKm", "healthScore"]]
            df_r = df_r.join(lookup, on="roadId", rsuffix="_road")

        # حقول مشتقة تُستخدم في أكثر من مقياس
        df_r["date"] = df_r["detectedAt"].dt.date
        df_r["month"] = df_r["detectedAt"].dt.to_period("M").astype(str)
        df_r["week"] = df_r["detectedAt"].dt.to_period("W").astype(str)
        df_r["hour"] = df_r["detectedAt"].dt.hour
        df_r["severityWeight"] = df_r["severity"].map(SEVERITY_WEIGHT)

    _CACHE["data"] = (df_r, df_rd)
    _CACHE["at"] = now
    return df_r, df_rd


def invalidate_cache():
    _CACHE["data"] = None


def _confirmed(df: pd.DataFrame) -> pd.DataFrame:
    """المؤكَّد فقط — كل مقاييس العمل تُبنى عليه، لا على الاكتشاف الخام"""
    if df.empty:
        return df
    return df[df["status"] == "confirmed"]


# ──────────────────────────── مؤشرات الأداء (KPIs) ────────────────────────────

def get_kpis() -> dict:
    df, df_rd = _fetch_frames()

    if df.empty:
        return {k: 0 for k in [
            "totalRoads", "totalImages", "totalDamages", "potholes", "cracks",
            "pendingReview", "detectionAccuracy", "avgConfidence", "avgProcessingMs",
            "urgentRoads", "avgHealthScore", "severityScore", "totalReports",
        ]}

    conf = _confirmed(df)
    reviewed = df[df["status"].isin(["confirmed", "rejected"])]

    # دقة الاكتشاف = نسبة ما أكّده البشر من إجمالي ما راجعوه.
    # هذا مقياس تشغيلي حقيقي (مو mAP من التدريب) — يقيس أداء النموذج في الميدان.
    accuracy = (
        round(len(conf) / len(reviewed) * 100, 1) if len(reviewed) else 0.0
    )

    # درجة الخطورة = متوسط مرجّح (low=1, medium=2, high=3) مُطبَّع إلى 100
    severity_score = (
        round(conf["severityWeight"].mean() / 3 * 100, 1) if not conf.empty else 0.0
    )

    urgent = int((df_rd["healthScore"] < 60).sum()) if not df_rd.empty else 0
    avg_health = round(df_rd["healthScore"].mean(), 1) if not df_rd.empty else 100.0

    return {
        "totalRoads": len(df_rd),
        "totalImages": int(df["imageUrl"].nunique()),
        "totalDamages": len(conf),
        "potholes": int((conf["type"] == "pothole").sum()),
        "cracks": int((conf["type"] == "crack").sum()),
        "pendingReview": int((df["status"] == "pending").sum()),
        "detectionAccuracy": accuracy,
        "avgConfidence": round(float(df["confidence"].mean()) * 100, 1),
        "avgProcessingMs": int(df["processingMs"].mean()) if "processingMs" in df else 0,
        "urgentRoads": urgent,
        "avgHealthScore": avg_health,
        "severityScore": severity_score,
        "totalReports": len(df),
    }


# ──────────────────────────── بيانات الرسوم ────────────────────────────

def get_charts() -> dict:
    df, df_rd = _fetch_frames()

    if df.empty:
        return {k: [] for k in [
            "trend", "byType", "bySeverity", "byDistrict",
            "daily", "monthly", "byHour", "confidenceDist", "topRoads",
        ]}

    conf = _confirmed(df)

    # 1. اتجاه زمني (خطي) — آخر 90 يومًا، مُجمَّع أسبوعيًا لتنعيم الضجيج
    cutoff = pd.Timestamp.now(tz="UTC") - pd.Timedelta(days=90)
    recent = conf[conf["detectedAt"] >= cutoff]
    trend = []
    if not recent.empty:
        grp = (
            recent.groupby([pd.Grouper(key="detectedAt", freq="W"), "type"])
            .size()
            .unstack(fill_value=0)
            .reset_index()
        )
        for _, row in grp.iterrows():
            trend.append({
                "date": row["detectedAt"].strftime("%Y-%m-%d"),
                "pothole": int(row.get("pothole", 0)),
                "crack": int(row.get("crack", 0)),
                "total": int(row.get("pothole", 0)) + int(row.get("crack", 0)),
            })

    # 2. حسب النوع (دائري/دونات)
    by_type = [
        {"name": "حفر" if k == "pothole" else "تشققات", "key": k, "value": int(v)}
        for k, v in conf["type"].value_counts().items()
    ]

    # 3. حسب الخطورة (دائري)
    sev_ar = {"high": "عالية", "medium": "متوسطة", "low": "منخفضة"}
    by_severity = [
        {"name": sev_ar[k], "key": k, "value": int(v)}
        for k, v in conf["severity"].value_counts().items()
    ]

    # 4. حسب الحي (أعمدة) — مع كثافة الضرر لكل كم
    by_district = []
    if "district" in conf and not df_rd.empty:
        km_per_district = df_rd.groupby("district")["lengthKm"].sum()
        for district, g in conf.groupby("district"):
            km = km_per_district.get(district, 1) or 1
            by_district.append({
                "district": district,
                "total": len(g),
                "potholes": int((g["type"] == "pothole").sum()),
                "cracks": int((g["type"] == "crack").sum()),
                "high": int((g["severity"] == "high").sum()),
                "perKm": round(len(g) / km, 2),
            })
        by_district.sort(key=lambda x: -x["total"])

    # 5. يومي (مساحي) — آخر 30 يومًا
    cutoff30 = pd.Timestamp.now(tz="UTC") - pd.Timedelta(days=30)
    d30 = conf[conf["detectedAt"] >= cutoff30]
    daily = [
        {"date": str(d), "count": int(c)}
        for d, c in d30.groupby("date").size().sort_index().items()
    ]

    # 6. شهري (مقارنة)
    monthly = []
    for m, g in conf.groupby("month"):
        monthly.append({
            "month": m,
            "total": len(g),
            "potholes": int((g["type"] == "pothole").sum()),
            "cracks": int((g["type"] == "crack").sum()),
            "avgConfidence": round(float(g["confidence"].mean()) * 100, 1),
        })
    monthly.sort(key=lambda x: x["month"])

    # 7. ساعات الذروة
    hour_counts = df.groupby("hour").size()
    by_hour = [
        {"hour": f"{h:02d}:00", "count": int(hour_counts.get(h, 0))}
        for h in range(24)
    ]

    # 8. توزيع الثقة (histogram) — يكشف سلوك النموذج
    bins = np.arange(0.4, 1.01, 0.05)
    hist, edges = np.histogram(df["confidence"], bins=bins)
    confidence_dist = [
        {"range": f"{edges[i]:.2f}", "count": int(hist[i])}
        for i in range(len(hist))
    ]

    # 9. أسوأ 10 شوارع
    top_roads = []
    if not df_rd.empty:
        worst = df_rd.nsmallest(10, "healthScore")
        for _, r in worst.iterrows():
            top_roads.append({
                "id": r["id"],
                "name": r["name"],
                "district": r["district"],
                "healthScore": float(r["healthScore"]),
                "damageCount": int(r.get("damageCount", 0)),
            })

    return {
        "trend": trend,
        "byType": by_type,
        "bySeverity": by_severity,
        "byDistrict": by_district,
        "daily": daily,
        "monthly": monthly,
        "byHour": by_hour,
        "confidenceDist": confidence_dist,
        "topRoads": top_roads,
    }


# ──────────────────────────── مقاييس BI ────────────────────────────

def get_bi_metrics() -> dict:
    df, df_rd = _fetch_frames()

    if df.empty or df_rd.empty:
        return {}

    conf = _confirmed(df)
    reviewed = df[df["status"].isin(["confirmed", "rejected"])]

    # معدل الإيجابيات الكاذبة: ما رفضه المراجع البشري من إجمالي المُراجَع
    fpr = (
        round((reviewed["status"] == "rejected").sum() / len(reviewed) * 100, 1)
        if len(reviewed) else 0.0
    )

    # النمو الشهري: مقارنة آخر شهرين كاملين
    monthly = conf.groupby("month").size().sort_index()
    growth_m = 0.0
    if len(monthly) >= 2:
        prev, curr = monthly.iloc[-2], monthly.iloc[-1]
        growth_m = round((curr - prev) / prev * 100, 1) if prev else 0.0

    # النمو الأسبوعي
    weekly = conf.groupby("week").size().sort_index()
    growth_w = 0.0
    if len(weekly) >= 2:
        prev, curr = weekly.iloc[-2], weekly.iloc[-1]
        growth_w = round((curr - prev) / prev * 100, 1) if prev else 0.0

    total_km = df_rd["lengthKm"].sum() if "lengthKm" in df_rd else 0

    worst_district = (
        conf["district"].value_counts().idxmax()
        if "district" in conf and not conf.empty else "—"
    )
    worst_road_row = df_rd.nsmallest(1, "healthScore").iloc[0] if not df_rd.empty else None
    peak_hour = int(df.groupby("hour").size().idxmax())

    # درجة أولوية الصيانة: مركّب من سوء الحالة + عدد الأضرار + شدّتها
    priority = []
    for _, road in df_rd.iterrows():
        rd_dmg = conf[conf["roadId"] == road["id"]]
        if rd_dmg.empty:
            continue
        sev = rd_dmg["severityWeight"].sum()
        score = (100 - road["healthScore"]) * 0.5 + len(rd_dmg) * 1.5 + sev * 0.8
        priority.append({
            "id": road["id"],
            "name": road["name"],
            "district": road["district"],
            "healthScore": float(road["healthScore"]),
            "damageCount": len(rd_dmg),
            "priorityScore": round(score, 1),
        })
    priority.sort(key=lambda x: -x["priorityScore"])

    return {
        "detectionRate": round(len(conf) / len(df) * 100, 1),
        "falsePositiveRate": fpr,
        "avgDamagesPerRoad": round(len(conf) / len(df_rd), 1),
        "avgDamagesPerKm": round(len(conf) / total_km, 2) if total_km else 0,
        "mostDamagedDistrict": worst_district,
        "mostDamagedRoad": worst_road_row["name"] if worst_road_row is not None else "—",
        "mostCommonType": (
            "حفر" if conf["type"].value_counts().idxmax() == "pothole" else "تشققات"
        ) if not conf.empty else "—",
        "peakHour": f"{peak_hour:02d}:00",
        "monthlyGrowth": growth_m,
        "weeklyGrowth": growth_w,
        "maintenancePriority": priority[:10],
        "totalRoadKm": round(float(total_km), 1),
    }


# ──────────────────────────── أداء النموذج ────────────────────────────

def get_model_performance() -> dict:
    """
    Precision / Recall / F1 مشتقّة من المراجعة البشرية (ground truth تشغيلي).

    ⚠️ حدّ منهجي مهم: نعرف الإيجابيات الحقيقية (confirmed) والكاذبة (rejected)،
    لكن **لا نعرف السلبيات الكاذبة** — الأضرار التي فوّتها النموذج ولم يرها أحد.
    لذلك الـ Recall هنا تقدير تقريبي مبني على recall التدريب (0.426/0.631)، لا قياس مباشر.
    قياسه الحقيقي يتطلب مسحًا يدويًا لعيّنة صور مرجعية.
    """
    df, _ = _fetch_frames()
    if df.empty:
        return {}

    reviewed = df[df["status"].isin(["confirmed", "rejected"])]
    if reviewed.empty:
        return {}

    out = {"perClass": [], "overall": {}}

    # recall من نتائج التدريب — موثّق بوضوح كتقدير
    TRAIN_RECALL = {"pothole": 0.426, "crack": 0.631}

    tp_all = fp_all = 0
    for dtype in ["pothole", "crack"]:
        sub = reviewed[reviewed["type"] == dtype]
        if sub.empty:
            continue

        tp = int((sub["status"] == "confirmed").sum())
        fp = int((sub["status"] == "rejected").sum())
        tp_all += tp
        fp_all += fp

        precision = tp / (tp + fp) if (tp + fp) else 0
        recall = TRAIN_RECALL[dtype]
        f1 = 2 * precision * recall / (precision + recall) if (precision + recall) else 0

        out["perClass"].append({
            "type": "حفر" if dtype == "pothole" else "تشققات",
            "key": dtype,
            "truePositives": tp,
            "falsePositives": fp,
            "precision": round(precision * 100, 1),
            "recall": round(recall * 100, 1),
            "f1": round(f1 * 100, 1),
            "avgConfidence": round(float(sub["confidence"].mean()) * 100, 1),
            "support": len(sub),
        })

    p = tp_all / (tp_all + fp_all) if (tp_all + fp_all) else 0
    r = float(np.mean(list(TRAIN_RECALL.values())))
    out["overall"] = {
        "precision": round(p * 100, 1),
        "recall": round(r * 100, 1),
        "f1": round(2 * p * r / (p + r) * 100, 1) if (p + r) else 0,
        "truePositives": tp_all,
        "falsePositives": fp_all,
        "totalReviewed": len(reviewed),
        "note": "Recall تقدير من بيانات التدريب — السلبيات الكاذبة غير مرصودة تشغيليًا",
    }

    # مصفوفة الالتباس المبسّطة (اكتشاف مقبول/مرفوض لكل فئة)
    out["confusionMatrix"] = [
        {
            "type": "حفر" if t == "pothole" else "تشققات",
            "confirmed": int(((reviewed["type"] == t) & (reviewed["status"] == "confirmed")).sum()),
            "rejected": int(((reviewed["type"] == t) & (reviewed["status"] == "rejected")).sum()),
        }
        for t in ["pothole", "crack"]
    ]

    return out


# ──────────────────────────── الرؤى التلقائية ────────────────────────────

def get_insights() -> dict:
    df, df_rd = _fetch_frames()
    if df.empty or df_rd.empty:
        return {"insights": [], "executiveSummary": "لا توجد بيانات كافية للتحليل"}

    conf = _confirmed(df)
    bi = get_bi_metrics()
    kpis = get_kpis()
    insights = []

    # 1. شوارع حرجة
    critical = df_rd[df_rd["healthScore"] < 40]
    if not critical.empty:
        names = ", ".join(critical.nsmallest(3, "healthScore")["name"].tolist())
        insights.append({
            "severity": "critical",
            "title": "شوارع تحتاج تدخّلًا فوريًا",
            "body": f"{len(critical)} شارع بدرجة صحة أقل من 40، أسوأها: {names}. "
                    f"يُنصح بجدولة صيانة عاجلة خلال أسبوعين.",
        })

    # 2. اتجاه التدهور
    growth = bi.get("monthlyGrowth", 0)
    if growth > 15:
        insights.append({
            "severity": "warning",
            "title": "تسارع في معدّل التدهور",
            "body": f"ارتفعت الأضرار المؤكَّدة بنسبة {growth}% مقارنة بالشهر السابق. "
                    f"قد يشير إلى تدهور موسمي أو تأخّر في الصيانة الوقائية.",
        })
    elif growth < -10:
        insights.append({
            "severity": "success",
            "title": "تحسّن في معدّل الأضرار",
            "body": f"انخفضت الأضرار بنسبة {abs(growth)}% عن الشهر السابق — "
                    f"مؤشّر إيجابي على فعالية أعمال الصيانة الأخيرة.",
        })

    # 3. تركّز جغرافي
    if not conf.empty and "district" in conf:
        dist = conf["district"].value_counts()
        share = dist.iloc[0] / len(conf) * 100
        if share > 20:
            insights.append({
                "severity": "warning",
                "title": "تركّز جغرافي للأضرار",
                "body": f"حي {dist.index[0]} وحده يستحوذ على {share:.0f}% من إجمالي الأضرار "
                        f"({int(dist.iloc[0])} ضرر). يستدعي تحليلًا لأسباب التركّز.",
            })

    # 4. أداء النموذج
    fpr = bi.get("falsePositiveRate", 0)
    if fpr > 25:
        insights.append({
            "severity": "warning",
            "title": "معدّل إيجابيات كاذبة مرتفع",
            "body": f"{fpr}% من اكتشافات النموذج رُفضت في المراجعة البشرية. "
                    f"يُقترح رفع عتبة الثقة أو إعادة تدريب بصور محلية إضافية.",
        })

    # 5. تراكم المراجعات
    pending = kpis["pendingReview"]
    if pending > 30:
        insights.append({
            "severity": "info",
            "title": "تراكم في قائمة المراجعة",
            "body": f"{pending} اكتشافًا بانتظار مراجعة بشرية. "
                    f"التأخير يؤثّر على دقة درجات صحة الطرق.",
        })

    # 6. النوع الغالب
    if not conf.empty:
        top_type = conf["type"].value_counts()
        pct = top_type.iloc[0] / len(conf) * 100
        label = "الحفر" if top_type.index[0] == "pothole" else "التشققات"
        insights.append({
            "severity": "info",
            "title": f"{label} هي النمط الغالب",
            "body": f"تمثّل {pct:.0f}% من الأضرار المؤكَّدة. "
                    f"يوجّه هذا نوعية معدّات وموادّ الصيانة المطلوبة.",
        })

    # الملخص التنفيذي
    summary = (
        f"تم تحليل {kpis['totalReports']} اكتشافًا عبر {kpis['totalRoads']} شارعًا، "
        f"أُكِّد منها {kpis['totalDamages']} ضررًا بدقّة تشغيلية {kpis['detectionAccuracy']}%. "
        f"متوسط درجة صحة الشبكة {kpis['avgHealthScore']}، مع {kpis['urgentRoads']} شارعًا "
        f"دون العتبة الحرجة (60). النمط الغالب: {bi.get('mostCommonType', '—')}، "
        f"وأكثر الأحياء تضرّرًا: {bi.get('mostDamagedDistrict', '—')}. "
        f"معدّل النمو الشهري: {bi.get('monthlyGrowth', 0)}%."
    )

    return {
        "insights": insights,
        "executiveSummary": summary,
        "recommendations": bi.get("maintenancePriority", [])[:5],
    }


# ──────────────────────────── مستكشف البيانات ────────────────────────────

def query_damages(
    search: str = "",
    district: str = "",
    road_id: str = "",
    damage_type: str = "",
    severity: str = "",
    status: str = "",
    min_confidence: float = 0,
    date_from: str = "",
    date_to: str = "",
    sort_by: str = "detectedAt",
    sort_desc: bool = True,
    page: int = 1,
    page_size: int = 25,
) -> dict:
    """محرّك الفلترة والبحث لصفحة استكشاف البيانات"""
    df, _ = _fetch_frames()
    if df.empty:
        return {"rows": [], "total": 0, "page": page, "pageSize": page_size, "stats": {}}

    m = df.copy()

    if district:
        m = m[m["district"] == district]
    if road_id:
        m = m[m["roadId"] == road_id]
    if damage_type:
        m = m[m["type"] == damage_type]
    if severity:
        m = m[m["severity"] == severity]
    if status:
        m = m[m["status"] == status]
    if min_confidence:
        m = m[m["confidence"] >= float(min_confidence)]
    if date_from:
        m = m[m["detectedAt"] >= pd.Timestamp(date_from, tz="UTC")]
    if date_to:
        m = m[m["detectedAt"] <= pd.Timestamp(date_to, tz="UTC") + pd.Timedelta(days=1)]
    if search:
        s = search.strip()
        mask = (
            m["name"].astype(str).str.contains(s, case=False, na=False)
            | m["district"].astype(str).str.contains(s, case=False, na=False)
        )
        m = m[mask]

    # إحصاءات على النتيجة المفلترة — تتحدّث مع كل فلتر
    stats = {
        "count": len(m),
        "confirmed": int((m["status"] == "confirmed").sum()),
        "avgConfidence": round(float(m["confidence"].mean()) * 100, 1) if not m.empty else 0,
        "highSeverity": int((m["severity"] == "high").sum()),
        "potholes": int((m["type"] == "pothole").sum()),
        "cracks": int((m["type"] == "crack").sum()),
    }

    if sort_by in m.columns:
        m = m.sort_values(sort_by, ascending=not sort_desc)

    total = len(m)
    start = (page - 1) * page_size
    page_df = m.iloc[start:start + page_size]

    rows = []
    for _, r in page_df.iterrows():
        rows.append({
            "id": r["id"],
            "roadId": r["roadId"],
            "roadName": r.get("name", "—"),
            "district": r.get("district", "—"),
            "type": r["type"],
            "severity": r["severity"],
            "confidence": float(r["confidence"]),
            "status": r["status"],
            "detectedAt": r["detectedAt"].isoformat(),
            "imageUrl": r.get("imageUrl", ""),
        })

    return {
        "rows": rows,
        "total": total,
        "page": page,
        "pageSize": page_size,
        "totalPages": max(1, -(-total // page_size)),
        "stats": stats,
    }


def get_filter_options() -> dict:
    """قيم الفلاتر المتاحة — تُبنى من البيانات نفسها لا من ثوابت"""
    df, df_rd = _fetch_frames()
    return {
        "districts": sorted(df_rd["district"].unique().tolist()) if not df_rd.empty else [],
        "roads": (
            df_rd[["id", "name", "district"]].to_dict("records")
            if not df_rd.empty else []
        ),
        "types": ["pothole", "crack"],
        "severities": ["low", "medium", "high"],
        "statuses": ["pending", "confirmed", "rejected"],
    }