# RoadSense AI — خدمة تخزين الصور (Cloudinary)
# المسار: /app/services/storage.py

import os
from dotenv import load_dotenv
load_dotenv()
import cloudinary
import cloudinary.uploader

cloudinary.config(
    cloud_name=os.environ.get("CLOUDINARY_CLOUD_NAME"),
    api_key=os.environ.get("CLOUDINARY_API_KEY"),
    api_secret=os.environ.get("CLOUDINARY_API_SECRET"),
    secure=True,
)


def upload_image(local_path: str, public_id: str) -> str:
    """يرفع الصورة ويرجع رابطًا دائمًا (HTTPS)"""
    if not os.environ.get("CLOUDINARY_CLOUD_NAME"):
        raise RuntimeError("متغيّرات Cloudinary غير معرَّفة")

    result = cloudinary.uploader.upload(
        local_path,
        public_id=public_id,
        folder="roadsense/roadImages",
        resource_type="image",
        overwrite=False,
    )
    return result["secure_url"]