# RoadSense AI — تهيئة Firebase Admin SDK (Auth + Firestore فقط)
# المسار: /app/firebase_admin_init.py
#
# قرار معدَّل: Firebase Storage صار يتطلب خطة Blaze مدفوعة.
# البديل المعتمد: Cloudinary — راجع app/services/storage.py

import os
import json
import firebase_admin
from firebase_admin import credentials, firestore, auth as firebase_auth


def init_firebase():
    if firebase_admin._apps:
        return firebase_admin.get_app()

    service_account_json = os.environ.get("FIREBASE_SERVICE_ACCOUNT_JSON")

    if service_account_json:
        cred = credentials.Certificate(json.loads(service_account_json))
    else:
        cred = credentials.Certificate("serviceAccountKey.json")

    return firebase_admin.initialize_app(cred)


init_firebase()
db = firestore.client()


def verify_token(id_token: str):
    """يتحقق من توكن المستخدم القادم من الـ Frontend، يُستخدم كـ Dependency في FastAPI"""
    try:
        return firebase_auth.verify_id_token(id_token)
    except Exception:
        return None


def set_user_role(uid: str, role: str):
    """يُستخدم فقط من الـ Backend — لا يتم من الـ Frontend مطلقًا"""
    assert role in ("admin", "viewer"), "دور غير مسموح في نطاق MVP"
    db.collection("users").document(uid).set({"role": role}, merge=True)