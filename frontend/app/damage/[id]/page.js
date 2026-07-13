"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import ProtectedLayout from "@/components/ProtectedLayout";
import {
  getDamageReport,
  reviewDamageReport,
  recalculateScore,
  getRoad,
} from "@/lib/api";
import {
  ArrowRight,
  Check,
  X,
  Loader2,
  MapPin,
  Calendar,
  Gauge,
} from "lucide-react";

const TYPE_AR = { pothole: "حفرة", crack: "تشقق" };
const SEVERITY_AR = { high: "عالية", medium: "متوسطة", low: "منخفضة" };
const STATUS_AR = {
  pending: "بانتظار المراجعة",
  confirmed: "مؤكّد",
  rejected: "مرفوض",
};

const SEVERITY_STYLE = {
  high: "bg-red-50 text-red-700 border-red-200",
  medium: "bg-amber-50 text-amber-700 border-amber-200",
  low: "bg-blue-50 text-blue-700 border-blue-200",
};

const STATUS_STYLE = {
  pending: "bg-slate-100 text-slate-700 border-slate-200",
  confirmed: "bg-green-50 text-green-700 border-green-200",
  rejected: "bg-slate-100 text-slate-400 border-slate-200",
};

export default function DamageDetailPage() {
  const { id } = useParams();
  const router = useRouter();

  const [report, setReport] = useState(null);
  const [road, setRoad] = useState(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const r = await getDamageReport(id);
        setReport(r);
        const rd = await getRoad(r.roadId).catch(() => null);
        setRoad(rd);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  async function handleReview(action) {
    setActing(true);
    setError("");
    try {
      await reviewDamageReport(id, action);

      // إعادة حساب درجة الصحة يدويًا — لا Cloud Functions (قرار الخطة المجانية)
      await recalculateScore(report.roadId).catch(() => {});

      const updated = await getDamageReport(id);
      setReport(updated);
      setToast(
        action === "confirm"
          ? "تم تأكيد الضرر وتحديث درجة صحة الشارع"
          : "تم رفض الاكتشاف — السجل محفوظ لإعادة التدريب"
      );
      setTimeout(() => setToast(""), 4000);
    } catch (e) {
      setError(e.message);
    } finally {
      setActing(false);
    }
  }

  if (loading) {
    return (
      <ProtectedLayout>
        <div className="flex h-screen items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
        </div>
      </ProtectedLayout>
    );
  }

  if (error && !report) {
    return (
      <ProtectedLayout>
        <div className="p-8">
          <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        </div>
      </ProtectedLayout>
    );
  }

  return (
    <ProtectedLayout>
      <div className="p-8">
        <button
          onClick={() => router.push("/dashboard")}
          className="mb-6 flex items-center gap-2 text-sm text-slate-500 transition hover:text-slate-900"
        >
          <ArrowRight className="h-4 w-4" />
          رجوع للوحة التحكم
        </button>

        <div className="grid gap-6 lg:grid-cols-5">
          {/* الصورة */}
          <div className="lg:col-span-3">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <img
                src={report.imageUrl}
                alt="صورة الضرر"
                className="w-full object-contain"
              />
            </div>
          </div>

          {/* التفاصيل */}
          <div className="space-y-4 lg:col-span-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="mb-4 flex items-start justify-between">
                <h1 className="text-xl font-bold">{TYPE_AR[report.type]}</h1>
                <span
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                    STATUS_STYLE[report.status]
                  }`}
                >
                  {STATUS_AR[report.status]}
                </span>
              </div>

              <div className="space-y-3 text-sm">
                <Row
                  icon={Gauge}
                  label="درجة الخطورة"
                  value={
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
                        SEVERITY_STYLE[report.severity]
                      }`}
                    >
                      {SEVERITY_AR[report.severity]}
                    </span>
                  }
                />
                <Row
                  icon={Gauge}
                  label="ثقة النموذج"
                  value={`${Math.round(report.confidence * 100)}%`}
                />
                <Row
                  icon={MapPin}
                  label="الشارع"
                  value={road?.name || report.roadId}
                />
                {road && (
                  <Row icon={MapPin} label="الحي" value={road.district} />
                )}
                <Row
                  icon={Calendar}
                  label="تاريخ الاكتشاف"
                  value={new Date(report.detectedAt).toLocaleString("ar-SA")}
                />
                {road && (
                  <Row
                    icon={Gauge}
                    label="درجة صحة الشارع"
                    value={
                      <span className="font-semibold">{road.healthScore}</span>
                    }
                  />
                )}
              </div>
            </div>

            {/* أزرار المراجعة */}
            {report.status === "pending" ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <p className="mb-4 text-sm text-slate-600">
                  هذا الاكتشاف بانتظار مراجعتك. تأكيده يُحدّث درجة صحة الشارع.
                </p>

                <div className="flex gap-3">
                  <button
                    onClick={() => handleReview("confirm")}
                    disabled={acting}
                    className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-green-600 py-2.5 font-medium text-white transition hover:bg-green-700 disabled:opacity-50"
                  >
                    {acting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                    تأكيد الضرر
                  </button>

                  <button
                    onClick={() => handleReview("reject")}
                    disabled={acting}
                    className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 py-2.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    <X className="h-4 w-4" />
                    رفض الاكتشاف
                  </button>
                </div>

                <p className="mt-3 text-xs text-slate-400">
                  السجلات المرفوضة لا تُحذف — تُحفظ لتحسين النموذج لاحقًا
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-600">
                تمت مراجعة هذا السجل
                {report.reviewedAt &&
                  ` بتاريخ ${new Date(report.reviewedAt).toLocaleString("ar-SA")}`}
              </div>
            )}

            {toast && (
              <div className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-700">
                {toast}
              </div>
            )}

            {error && (
              <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}
          </div>
        </div>
      </div>
    </ProtectedLayout>
  );
}

function Row({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center justify-between border-b border-slate-100 pb-3 last:border-0">
      <span className="flex items-center gap-2 text-slate-500">
        <Icon className="h-4 w-4" />
        {label}
      </span>
      <span>{value}</span>
    </div>
  );
}