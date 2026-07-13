"use client";

import { useEffect, useState } from "react";
import ProtectedLayout from "@/components/ProtectedLayout";
import ChartCard from "@/components/ChartCard";
import KpiCard from "@/components/KpiCard";
import { getModelPerformance, getAnalyticsOverview } from "@/lib/api";
import { useTheme } from "@/lib/theme-context";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis,
  PolarRadiusAxis, Radar, Legend,
} from "recharts";
import {
  Brain, Target, Crosshair, Zap, CheckCircle2,
  XCircle, Loader2, Info, Cpu,
} from "lucide-react";

export default function MlPage() {
  const { dark } = useTheme();
  const [perf, setPerf] = useState(null);
  const [charts, setCharts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const grid = dark ? "#1e293b" : "#e2e8f0";
  const axis = dark ? "#64748b" : "#94a3b8";

  const tooltipStyle = {
    contentStyle: {
      background: dark ? "#0f172a" : "#fff",
      border: `1px solid ${grid}`,
      borderRadius: 8,
      fontSize: 12,
      direction: "rtl",
    },
  };

  useEffect(() => {
    Promise.all([getModelPerformance(), getAnalyticsOverview()])
      .then(([p, o]) => {
        setPerf(p);
        setCharts(o.charts);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <ProtectedLayout>
        <div className="flex h-screen items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
        </div>
      </ProtectedLayout>
    );
  }

  if (error || !perf?.overall) {
    return (
      <ProtectedLayout>
        <div className="p-8">
          <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
            {error || "لا توجد مراجعات كافية لحساب أداء النموذج"}
          </div>
        </div>
      </ProtectedLayout>
    );
  }

  const { overall, perClass, confusionMatrix } = perf;

  const radarData = perClass.map((c) => ({
    metric: c.type,
    precision: c.precision,
    recall: c.recall,
    f1: c.f1,
  }));

  return (
    <ProtectedLayout>
      <div className="space-y-6 p-6 lg:p-8">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Brain className="h-6 w-6" />
            أداء النموذج
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            مقاييس مشتقّة من المراجعة البشرية — roadsense_v2 (YOLOv8)
          </p>
        </div>

        {/* تحذير منهجي — مهم جدًا للمصداقية */}
        <div className="flex gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950/40">
          <Info className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
          <div className="text-sm">
            <p className="font-semibold text-blue-900 dark:text-blue-200">
              حدّ منهجي في القياس
            </p>
            <p className="mt-1 leading-relaxed text-blue-800 dark:text-blue-300">
              الـ <strong>Precision</strong> مقيس فعليًا: نعرف ما أكّده المراجع البشري
              (TP) وما رفضه (FP). لكن الـ <strong>Recall</strong> تقدير من بيانات التدريب،
              لأننا <strong>لا نرصد السلبيات الكاذبة</strong> — الأضرار التي فوّتها النموذج
              ولم يرها أحد. قياسه الحقيقي يتطلب مسحًا يدويًا لعيّنة مرجعية.
            </p>
          </div>
        </div>

        {/* المقاييس الكلية */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard label="Precision (مقيس)" value={overall.precision} suffix="%" decimals={1} icon={Target} tone="green" hint="TP ÷ (TP + FP)" />
          <KpiCard label="Recall (تقديري)" value={overall.recall} suffix="%" decimals={1} icon={Crosshair} tone="amber" hint="من بيانات التدريب" />
          <KpiCard label="F1 Score" value={overall.f1} suffix="%" decimals={1} icon={Zap} tone="blue" hint="المتوسط التوافقي" />
          <KpiCard label="إجمالي المراجَع" value={overall.totalReviewed} icon={Cpu} tone="slate" hint={`${overall.truePositives} مؤكّد / ${overall.falsePositives} مرفوض`} />
        </div>

        {/* الرسوم */}
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="توزيع درجات الثقة" subtitle="سلوك النموذج على كل الاكتشافات">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts?.confidenceDist || []}>
                <CartesianGrid strokeDasharray="3 3" stroke={grid} />
                <XAxis dataKey="range" stroke={axis} fontSize={10} />
                <YAxis stroke={axis} fontSize={11} />
                <Tooltip {...tooltipStyle} />
                <Bar dataKey="count" name="عدد الاكتشافات" fill="#6366f1" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="مقارنة المقاييس حسب الفئة" subtitle="Precision / Recall / F1">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke={grid} />
                <PolarAngleAxis dataKey="metric" fontSize={12} stroke={axis} />
                <PolarRadiusAxis domain={[0, 100]} fontSize={10} stroke={axis} />
                <Tooltip {...tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Radar name="Precision" dataKey="precision" stroke="#10b981" fill="#10b981" fillOpacity={0.25} />
                <Radar name="Recall" dataKey="recall" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.25} />
                <Radar name="F1" dataKey="f1" stroke="#6366f1" fill="#6366f1" fillOpacity={0.25} />
              </RadarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* جدول الفئات */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <h3 className="font-semibold">تقرير التصنيف</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Classification Report — لكل فئة على حدة
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-950">
                <tr>
                  <th className="px-5 py-2.5 text-right font-semibold">الفئة</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Precision</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Recall*</th>
                  <th className="px-5 py-2.5 text-right font-semibold">F1</th>
                  <th className="px-5 py-2.5 text-right font-semibold">TP</th>
                  <th className="px-5 py-2.5 text-right font-semibold">FP</th>
                  <th className="px-5 py-2.5 text-right font-semibold">متوسط الثقة</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Support</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {perClass.map((c) => (
                  <tr key={c.key}>
                    <td className="px-5 py-3 font-medium">{c.type}</td>
                    <td className="px-5 py-3">
                      <MetricBar value={c.precision} color="#10b981" />
                    </td>
                    <td className="px-5 py-3">
                      <MetricBar value={c.recall} color="#f59e0b" />
                    </td>
                    <td className="px-5 py-3">
                      <MetricBar value={c.f1} color="#6366f1" />
                    </td>
                    <td className="px-5 py-3 tabular-nums text-green-600 dark:text-green-400">
                      {c.truePositives}
                    </td>
                    <td className="px-5 py-3 tabular-nums text-red-600 dark:text-red-400">
                      {c.falsePositives}
                    </td>
                    <td className="px-5 py-3 tabular-nums">{c.avgConfidence}%</td>
                    <td className="px-5 py-3 tabular-nums text-slate-500">{c.support}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="border-t border-slate-200 px-5 py-3 text-xs text-slate-400 dark:border-slate-800">
            * Recall تقديري من بيانات التدريب — راجع التنبيه أعلاه
          </p>
        </div>

        {/* مصفوفة الالتباس */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-semibold">مصفوفة نتائج المراجعة</h3>
          <p className="mb-5 mt-0.5 text-xs text-slate-400">
            نسخة تشغيلية من Confusion Matrix — الأعمدة المتاحة فقط (لا FN مرصودة)
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            {confusionMatrix.map((c) => {
              const total = c.confirmed + c.rejected;
              const pct = total ? (c.confirmed / total) * 100 : 0;

              return (
                <div
                  key={c.type}
                  className="rounded-lg border border-slate-200 p-4 dark:border-slate-800"
                >
                  <p className="mb-3 font-medium">{c.type}</p>

                  <div className="mb-3 flex h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className="bg-green-500" style={{ width: `${pct}%` }} />
                    <div className="bg-red-400" style={{ width: `${100 - pct}%` }} />
                  </div>

                  <div className="flex justify-between text-sm">
                    <span className="flex items-center gap-1.5 text-green-600 dark:text-green-400">
                      <CheckCircle2 className="h-4 w-4" />
                      {c.confirmed} مؤكّد
                    </span>
                    <span className="flex items-center gap-1.5 text-red-500 dark:text-red-400">
                      <XCircle className="h-4 w-4" />
                      {c.rejected} مرفوض
                    </span>
                  </div>

                  <p className="mt-2 text-xs text-slate-400">
                    دقة الفئة: {pct.toFixed(1)}%
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* بطاقة النموذج */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-4 font-semibold">بطاقة النموذج</h3>
          <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            <Row label="المعمارية" value="YOLOv8n (Ultralytics)" />
            <Row label="الإصدار" value="roadsense_v2" />
            <Row label="الفئات" value="pothole, crack" />
            <Row label="بيانات التدريب" value="4,254 صورة (مدمجة)" />
            <Row label="mAP50 — pothole" value="0.369" />
            <Row label="mAP50 — crack" value="0.592" />
            <Row label="عتبة الثقة" value="0.40" />
            <Row label="الرخصة" value="AGPL-3.0" />
          </dl>

          <p className="mt-5 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-500 dark:bg-slate-950 dark:text-slate-400">
            <strong>استراتيجية التصميم:</strong> النموذج ليس المرجع النهائي. كل اكتشاف
            يدخل بحالة <code className="rounded bg-slate-200 px-1 dark:bg-slate-800">pending</code> وينتظر
            تأكيد/رفض بشري. المراجعة البشرية هي خط الدفاع الأساسي ضد الأخطاء — وليست دقة النموذج وحدها.
            السجلات المرفوضة تُحفظ لإعادة التدريب المستقبلي.
          </p>
        </div>
      </div>
    </ProtectedLayout>
  );
}

function MetricBar({ value, color }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${value}%`, background: color }}
        />
      </div>
      <span className="tabular-nums text-xs font-medium">{value}%</span>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium" dir="ltr">{value}</dd>
    </div>
  );
}