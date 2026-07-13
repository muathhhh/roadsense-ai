# RoadSense AI — التحقق من هوية المستخدم عبر Firebase (نطاق MVP)
# المسار: /app/dependencies.py

from fastapi import HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.firebase_admin_init import verify_token, db

# HTTPBearer يفعّل زر "Authorize" في /docs ويتولى استخراج التوكن من الهيدر
bearer_scheme = HTTPBearer()


async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme)):
    """يتوقع الهيدر: Authorization: Bearer <firebase_id_token>"""
    id_token = credentials.credentials

    decoded = verify_token(id_token)
    if decoded is None:
        raise HTTPException(status_code=401, detail="توكن غير صالح أو منتهي")

    uid = decoded["uid"]
    user_doc = db.collection("users").document(uid).get()
    if not user_doc.exists:
        raise HTTPException(status_code=403, detail="المستخدم غير مسجّل في النظام")

    user_data = user_doc.to_dict()
    return {"uid": uid, "role": user_data.get("role", "viewer"), "email": decoded.get("email")}


async def require_admin(user: dict = Depends(get_current_user)):
    """يُستخدم على أي endpoint يحتاج صلاحية admin فقط"""
    if user["role"] != "admin":
        raise HTTPException(status_code=403, detail="هذا الإجراء يتطلب صلاحية admin")
    return user