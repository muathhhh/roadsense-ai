# RoadSense AI — نقطة الدخول الرئيسية (نطاق MVP)
# المسار: /app/main.py
# تشغيل محلي: uvicorn app.main:app --reload
from dotenv import load_dotenv
load_dotenv()
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routers import damage_reports, roads, reports, analytics

from app.routers import damage_reports, roads, reports

app = FastAPI(title="RoadSense AI API", version="0.1.0-mvp")

# CORS: بالتطوير يسمح بكل شي، بالإنتاج استبدل "*" بدومين Vercel الفعلي فقط
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # TODO: قصّرها على دومين الـ Frontend عند النشر
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(damage_reports.router)
app.include_router(roads.router)
app.include_router(reports.router)
app.include_router(analytics.router)


@app.get("/")
async def health_check():
    return {"status": "ok", "service": "RoadSense AI API"}
