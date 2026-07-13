// RoadSense AI — طبقة الاتصال بالـ Backend
// كل طلب يرفق تلقائيًا Firebase ID Token في الهيدر

import { auth } from "./firebase-client";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

async function authHeaders() {
  const user = auth.currentUser;
  if (!user) throw new Error("غير مسجّل دخول");
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

async function handle(res) {
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `خطأ ${res.status}`);
  }
  return res.json();
}

export async function getDamageReports(filters = {}) {
  const params = new URLSearchParams(
    Object.entries(filters).filter(([, v]) => v)
  );
  const res = await fetch(`${API_URL}/api/damage-reports/?${params}`, {
    headers: await authHeaders(),
  });
  return handle(res);
}

export async function getDamageReport(id) {
  const res = await fetch(`${API_URL}/api/damage-reports/${id}`, {
    headers: await authHeaders(),
  });
  return handle(res);
}

export async function reviewDamageReport(id, action) {
  const res = await fetch(`${API_URL}/api/damage-reports/${id}/review`, {
    method: "PATCH",
    headers: { ...(await authHeaders()), "Content-Type": "application/json" },
    body: JSON.stringify({ action }),
  });
  return handle(res);
}

export async function analyzeImage(file, roadId, lat, lng) {
  const form = new FormData();
  form.append("image", file);
  form.append("road_id", roadId);
  form.append("lat", lat);
  form.append("lng", lng);

  const res = await fetch(`${API_URL}/api/damage-reports/analyze`, {
    method: "POST",
    headers: await authHeaders(),
    body: form,
  });
  return handle(res);
}

export async function getRoads(filters = {}) {
  const params = new URLSearchParams(
    Object.entries(filters).filter(([, v]) => v)
  );
  const res = await fetch(`${API_URL}/api/roads/?${params}`, {
    headers: await authHeaders(),
  });
  return handle(res);
}

export async function getRoad(id) {
  const res = await fetch(`${API_URL}/api/roads/${id}`, {
    headers: await authHeaders(),
  });
  return handle(res);
}

export async function recalculateScore(roadId) {
  const res = await fetch(`${API_URL}/api/roads/${roadId}/recalculate-score`, {
    method: "POST",
    headers: await authHeaders(),
  });
  return handle(res);
}

export async function getReportsSummary() {
  const res = await fetch(`${API_URL}/api/reports/summary`, {
    headers: await authHeaders(),
  });
  return handle(res);
}
// ─────────── Analytics ───────────

export async function getAnalyticsOverview() {
  const res = await fetch(`${API_URL}/api/analytics/overview`, {
    headers: await authHeaders(),
  });
  return handle(res);
}

export async function getModelPerformance() {
  const res = await fetch(`${API_URL}/api/analytics/model-performance`, {
    headers: await authHeaders(),
  });
  return handle(res);
}

export async function exploreDamages(params = {}) {
  const q = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== "" && v != null)
  );
  const res = await fetch(`${API_URL}/api/analytics/explore?${q}`, {
    headers: await authHeaders(),
  });
  return handle(res);
}

export async function getFilterOptions() {
  const res = await fetch(`${API_URL}/api/analytics/filters`, {
    headers: await authHeaders(),
  });
  return handle(res);
}

export async function refreshAnalytics() {
  const res = await fetch(`${API_URL}/api/analytics/refresh`, {
    method: "POST",
    headers: await authHeaders(),
  });
  return handle(res);
}