import os
from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import damage_reports, roads, reports, analytics

app = FastAPI(title="RoadSense AI API", version="1.0.0")

# الإنتاج: دومين Vercel فقط | التطوير: localhost
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.environ.get("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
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