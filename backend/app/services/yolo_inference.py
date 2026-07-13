# RoadSense AI — خدمة تحليل الصور بنموذج YOLO (نطاق MVP)
# المسار: /app/services/yolo_inference.py
#
# النموذج المعتمد حاليًا: roadsense_v2 (مدرَّب على مجموعة مدمجة حفر+تشقق)
# mAP50: pothole=0.41, crack=0.595 — دقة متوسطة، مغطّاة بمراجعة بشرية إلزامية
# (كل اكتشاف status="pending" لحد ما فاحص admin يأكّد/يرفض — راجع damage_reports.py)
# ضع ملف الوزن roadsense_v2.pt في /app/models/ قبل التشغيل

import os
from ultralytics import YOLO

MODEL_PATH = os.environ.get("MODEL_PATH", "app/models/roadsense_v2.pt")
MODEL_VERSION = os.environ.get("MODEL_VERSION", "roadsense_v2")

_model = None


def get_model():
    global _model
    if _model is None:
        _model = YOLO(MODEL_PATH)
    return _model


def calculate_severity(confidence: float, box_area_ratio: float) -> str:
    """
    تصنيف مبسّط للخطورة بناءً على نسبة الثقة ومساحة الصندوق نسبة لمساحة الصورة
    قابل للمعايرة لاحقًا مع بيانات ميدانية حقيقية — هذي نقطة بداية معقولة فقط
    """
    if box_area_ratio > 0.08 or confidence > 0.85:
        return "high"
    elif box_area_ratio > 0.03 or confidence > 0.6:
        return "medium"
    return "low"


def analyze_image(image_path: str, conf_threshold: float = 0.4) -> list[dict]:
    """
    يرجع قائمة اكتشافات: [{type, confidence, severity, bbox: [x,y,w,h]}]
    type يُطابق أسماء الفئات المدرَّبة (pothole / crack) — تأكد إن أسماء الفئات
    بالنموذج المستخدم مطابقة لهذي القيم بالضبط، وإلا أضف تطبيع أسماء هنا
    """
    model = get_model()
    results = model.predict(image_path, conf=conf_threshold, verbose=False)

    detections = []
    for result in results:
        img_h, img_w = result.orig_shape
        img_area = img_h * img_w

        for box in result.boxes:
            class_id = int(box.cls[0])
            class_name = model.names[class_id].lower()
            # تطبيع أسماء الفئات المحتملة من مجموعات بيانات مختلفة
            if "pothole" in class_name:
                damage_type = "pothole"
            elif "crack" in class_name:
                damage_type = "crack"
            else:
                continue  # تجاهل أي فئة خارج نطاق MVP

            confidence = float(box.conf[0])
            x1, y1, x2, y2 = box.xyxy[0].tolist()
            box_area = (x2 - x1) * (y2 - y1)
            area_ratio = box_area / img_area

            detections.append({
                "type": damage_type,
                "confidence": round(confidence, 3),
                "severity": calculate_severity(confidence, area_ratio),
                "bbox": [round(x1), round(y1), round(x2 - x1), round(y2 - y1)],
            })

    return detections
