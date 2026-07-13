"use client";

import { useEffect, useState, useRef } from "react";
import ProtectedLayout from "@/components/ProtectedLayout";
import ChartCard from "@/components/ChartCard";
import { getAnalyticsOverview, exploreDamages } from "@/lib/api";
import { useTheme } from "@/lib/theme-context";
import {
  BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import {
  FileText, FileSpreadsheet, FileDown, Loader2,
  Calendar, CheckCircle2,
} from "lucide-react";

const SEVERITY_COLORS = ["#f59e0b", "#3b82f6", "#dc2626"];
const TYPE_AR = { pothole: "حفرة", crack: "تشقق" };
const SEVERITY_AR = { high: "عالية", medium: "متوسطة", low: "منخفضة" };
const STATUS_AR = { pending: "معلّق", confirmed: "مؤكّد", rejected: "مرفوض" };

export default function ReportsPage() {
  const { dark } = useTheme();
  const reportRef = useRef(null);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState("");
  const [toast, setToast] = useState("");

  const grid = dark ? "#1e293b" : "#e2e8f0";
  const axis = dark ? "#64748b" : "#94a3b8";

  useEffect(() => {
    getAnalyticsOverview()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  function flash(msg) {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  }

  // ─────────── PDF ───────────
  // يُولَّد من طرف العميل (client-side) — قرار معماري: لا تخزين ملفات على السيرفر
  async function exportPdf() {
    setExporting("pdf");
    try {
      const { default: jsPDF } = await import("jspdf");
      const html2canvas = (await import("html2canvas")).default;

      const node = reportRef.current;
      // نلتقط العنصر كصورة — يتجاوز مشكلة عدم دعم jsPDF للخطوط العربية
      const canvas = await html2canvas(node, {
        scale: 2,
        backgroundColor: dark ? "#0f172a" : "#ffffff",
        useCORS: true,
      });

      const img = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");

      const pageW = 210;
      const pageH = 297;
      const imgW = pageW - 16;
      const imgH = (canvas.height * imgW) / canvas.width;

      let left = imgH;
      let y = 8;

      pdf.addImage(img, "PNG", 8, y, imgW, imgH);
      left -= pageH - 16;

      // تقسيم على صفحات لو طال المحتوى
      while (left > 0) {
        pdf.addPage();
        y = left - imgH + 8;
        pdf.addImage(img, "PNG", 8, y, imgW, imgH);
        left -= pageH - 16;
      }

      pdf.save(`RoadSense-Report-${new Date().toISOString().slice(0, 10)}.pdf`);
      flash("تم تصدير تقرير PDF");
    } catch (e) {
      flash("تعذّر التصدير: " + e.message);
    } finally {
      setExporting("");
    }
  }

  // ─────────── Excel ───────────
  async function exportExcel() {
    setExporting("excel");
    try {
      const XLSX = await import("xlsx");
      const all = await exploreDamages({ page: 1, page_size: 100 });

      const wb = XLSX.utils.book_new();

      // ورقة 1: مؤشرات الأداء
      const kpiRows = Object.entries({
        "إجمالي الشوارع": data.kpis.totalRoads,
        "أضرار مؤكَّدة": data.kpis.totalDamages,
        "حفر": data.kpis.potholes,
        "تشققات": data.kpis.cracks,
        "بانتظار المراجعة": data.kpis.pendingReview,
        "دقة الاكتشاف %": data.kpis.detectionAccuracy,
        "متوسط ثقة النموذج %": data.kpis.avgConfidence,
        "متوسط زمن المعالجة (ms)": data.kpis.avgProcessingMs,
        "شوارع حرجة": data.kpis.urgentRoads,
        "متوسط صحة الشبكة": data.kpis.avgHealthScore,
        "درجة الخطورة %": data.kpis.severityScore,
        "معدّل الإيجابيات الكاذبة %": data.bi.falsePositiveRate,
        "أضرار لكل كم": data.bi.avgDamagesPerKm,
        "النمو الشهري %": data.bi.monthlyGrowth,
      }).map(([المؤشر, القيمة]) => ({ المؤشر, القيمة }));

      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(kpiRows),
        "مؤشرات الأداء"
      );

      // ورقة 2: حسب الحي
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          data.charts.byDistrict.map((d) => ({
            الحي: d.district,
            الإجمالي: d.total,
            حفر: d.potholes,
            تشققات: d.cracks,
            "خطورة عالية": d.high,
            "ضرر/كم": d.perKm,
          }))
        ),
        "حسب الحي"
      );

      // ورقة 3: أولويات الصيانة
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          data.bi.maintenancePriority.map((r, i) => ({
            الأولوية: i + 1,
            الشارع: r.name,
            الحي: r.district,
            "درجة الصحة": r.healthScore,
            "عدد الأضرار": r.damageCount,
            "درجة الأولوية": r.priorityScore,
          }))
        ),
        "أولويات الصيانة"
      );

      // ورقة 4: عيّنة البيانات
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          all.rows.map((r) => ({
            الشارع: r.roadName,
            الحي: r.district,
            النوع: TYPE_AR[r.type],
            الخطورة: SEVERITY_AR[r.severity],
            "الثقة %": (r.confidence * 100).toFixed(1),
            الحالة: STATUS_AR[r.status],
            التاريخ: new Date(r.detectedAt).toLocaleDateString("en-CA"),
          }))
        ),
        "عيّنة البيانات"
      );

      // ورقة 5: المقارنة الشهرية
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(
          data.charts.monthly.map((m) => ({
            الشهر: m.month,
            الإجمالي: m.total,
            حفر: m.potholes,
            تشققات: m.cracks,
            "متوسط الثقة %": m.avgConfidence,
          }))
        ),
        "المقارنة الشهرية"
      );

      XLSX.writeFile(
        wb,
        `RoadSense-Report-${new Date().toISOString().slice(0, 10)}.xlsx`
      );
      flash("تم تصدير تقرير Excel (5 أوراق)");
    } catch (e) {
      flash("تعذّر التصدير: " + e.message);
    } finally {
      setExporting("");
    }
  }

  // ─────────── CSV ───────────
  async function exportCsv() {
    setExporting("csv");
    try {
      const all = await exploreDamages({ page: 1, page_size: 100 });

      const headers = ["الشارع", "الحي", "النوع", "الخطورة", "الثقة", "الحالة", "التاريخ"];
      const rows = all.rows.map((r) => [
        r.roadName, r.district, TYPE_AR[r.type], SEVERITY_AR[r.severity],
        (r.confidence * 100).toFixed(1) + "%", STATUS_AR[r.status],
        new Date(r.detectedAt).toLocaleDateString("en-CA"),
      ]);

      // BOM — ضروري لقراءة Excel للعربية
      const csv = "\uFEFF" + [headers, ...rows].map((r) => r.join(",")).join("\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `RoadSense-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      flash("تم تصدير CSV");
    } finally {
      setExporting("");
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

  const { kpis, charts, bi, insights } = data;

  return (
    <ProtectedLayout>
      <div className="space-y-6 p-6 lg:p-8">
        {/* الرأس + أزرار التصدير */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              <FileText className="h-6 w-6" />
              التقارير
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
              <Calendar className="h-3.5 w-3.5" />
              {new Date().toLocaleDateString("ar-SA", {
                year: "numeric", month: "long", day: "numeric",
              })}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <ExportBtn onClick={exportPdf} loading={exporting === "pdf"} icon={FileDown} label="PDF" primary />
            <ExportBtn onClick={exportExcel} loading={exporting === "excel"} icon={FileSpreadsheet} label="Excel" />
            <ExportBtn onClick={exportCsv} loading={exporting === "csv"} icon={FileDown} label="CSV" />
          </div>
        </div>

        {toast && (
          <div className="flex items-center gap-2 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-700 dark:bg-green-950 dark:text-green-300">
            <CheckCircle2 className="h-4 w-4" />
            {toast}
          </div>
        )}

        {/* ═══ محتوى التقرير (يُلتقط في PDF) ═══ */}
        <div
          ref={reportRef}
          className="space-y-6 rounded-xl bg-white p-6 dark:bg-slate-950"
        >
          {/* ترويسة التقرير */}
          <div className="border-b-2 border-slate-900 pb-4 dark:border-slate-100">
            <h2 className="text-xl font-bold">RoadSense AI — تقرير حالة شبكة الطرق</h2>
            <p className="mt-1 text-sm text-slate-500">
              تقرير آلي مُولَّد في {new Date().toLocaleDateString("en-CA")} · جدة، المملكة العربية السعودية
            </p>
          </div>

          {/* الملخص التنفيذي */}
          <section>
            <SectionTitle>١. الملخّص التنفيذي</SectionTitle>
            <p className="rounded-lg bg-slate-50 p-4 text-sm leading-loose dark:bg-slate-900">
              {insights.executiveSummary}
            </p>
          </section>

          {/* مؤشرات الأداء */}
          <section>
            <SectionTitle>٢. مؤشرات الأداء الرئيسية</SectionTitle>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Metric label="الشوارع" value={kpis.totalRoads} />
              <Metric label="أضرار مؤكَّدة" value={kpis.totalDamages} />
              <Metric label="حفر" value={kpis.potholes} />
              <Metric label="تشققات" value={kpis.cracks} />
              <Metric label="دقة الاكتشاف" value={`${kpis.detectionAccuracy}%`} />
              <Metric label="متوسط صحة الشبكة" value={kpis.avgHealthScore} />
              <Metric label="شوارع حرجة" value={kpis.urgentRoads} tone="red" />
              <Metric label="إيجابيات كاذبة" value={`${bi.falsePositiveRate}%`} />
            </div>
          </section>

          {/* الرسوم */}
          <section>
            <SectionTitle>٣. التحليل البياني</SectionTitle>
            <div className="grid gap-4 lg:grid-cols-2">
              <ChartCard title="الأضرار حسب الحي">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={charts.byDistrict}>
                    <CartesianGrid strokeDasharray="3 3" stroke={grid} />
                    <XAxis dataKey="district" stroke={axis} fontSize={10} />
                    <YAxis stroke={axis} fontSize={11} />
                    <Tooltip contentStyle={{ direction: "rtl", fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="potholes" name="حفر" stackId="a" fill="#ef4444" />
                    <Bar dataKey="cracks" name="تشققات" stackId="a" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard title="توزيع الخطورة">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={charts.bySeverity}
                      dataKey="value"
                      nameKey="name"
                      outerRadius={85}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      labelLine={false}
                      fontSize={11}
                    >
                      {charts.bySeverity.map((_, i) => (
                        <Cell key={i} fill={SEVERITY_COLORS[i % 3]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ direction: "rtl", fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>
          </section>

          {/* الرؤى */}
          <section>
            <SectionTitle>٤. الرؤى التحليلية</SectionTitle>
            <div className="space-y-2">
              {insights.insights.map((ins, i) => (
                <div
                  key={i}
                  className="rounded-lg border-r-4 bg-slate-50 p-3 dark:bg-slate-900"
                  style={{
                    borderRightColor: {
                      critical: "#dc2626",
                      warning: "#f59e0b",
                      success: "#10b981",
                      info: "#64748b",
                    }[ins.severity],
                  }}
                >
                  <p className="text-sm font-semibold">{ins.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {ins.body}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* توصيات الصيانة */}
          <section>
            <SectionTitle>٥. توصيات الصيانة (حسب الأولوية)</SectionTitle>
            <table className="w-full overflow-hidden rounded-lg text-sm">
              <thead className="bg-slate-900 text-xs text-white dark:bg-slate-100 dark:text-slate-900">
                <tr>
                  <th className="px-3 py-2 text-right">#</th>
                  <th className="px-3 py-2 text-right">الشارع</th>
                  <th className="px-3 py-2 text-right">الحي</th>
                  <th className="px-3 py-2 text-right">درجة الصحة</th>
                  <th className="px-3 py-2 text-right">الأضرار</th>
                  <th className="px-3 py-2 text-right">الأولوية</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {bi.maintenancePriority?.slice(0, 10).map((r, i) => (
                  <tr key={r.id} className="bg-slate-50 dark:bg-slate-900">
                    <td className="px-3 py-2 font-bold text-slate-400">{i + 1}</td>
                    <td className="px-3 py-2 font-medium">{r.name}</td>
                    <td className="px-3 py-2 text-slate-500">{r.district}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
                          r.healthScore < 40
                            ? "bg-red-100 text-red-700"
                            : r.healthScore < 60
                            ? "bg-amber-100 text-amber-700"
                            : "bg-green-100 text-green-700"
                        }`}
                      >
                        {r.healthScore}
                      </span>
                    </td>
                    <td className="px-3 py-2 tabular-nums">{r.damageCount}</td>
                    <td className="px-3 py-2 font-bold tabular-nums">{r.priorityScore}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <p className="border-t border-slate-200 pt-4 text-center text-xs text-slate-400 dark:border-slate-800">
            RoadSense AI · تقرير آلي · البيانات المعروضة تجريبية (Synthetic) لأغراض العرض التقني
          </p>
        </div>
      </div>
    </ProtectedLayout>
  );
}

function SectionTitle({ children }) {
  return <h3 className="mb-3 border-r-4 border-slate-900 pr-2 font-bold dark:border-slate-100">{children}</h3>;
}

function Metric({ label, value, tone }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
      <p className="text-xs text-slate-400">{label}</p>
      <p className={`mt-1 text-xl font-bold tabular-nums ${tone === "red" ? "text-red-600" : ""}`}>
        {value}
      </p>
    </div>
  );
}

function ExportBtn({ onClick, loading, icon: Icon, label, primary }) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition disabled:opacity-50 ${
        primary
          ? "bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
          : "border border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
      }`}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />}
      {label}
    </button>
  );
}