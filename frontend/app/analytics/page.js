"use client";

import { useEffect, useState } from "react";
import ProtectedLayout from "@/components/ProtectedLayout";
import KpiCard from "@/components/KpiCard";
import ChartCard from "@/components/ChartCard";
import { getAnalyticsOverview, refreshAnalytics } from "@/lib/api";
import { useTheme } from "@/lib/theme-context";
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer, ComposedChart,
} from "recharts";
import {
  Route, Image as ImageIcon, AlertTriangle, CircleDot, Waves,
  Target, Gauge, Timer, Siren, Activity, Layers, FileText,
  Clock, RefreshCw, Loader2, TrendingUp, TrendingDown,
  MapPinned, Percent, Ruler,
} from "lucide-react";

const PALETTE = {
  pothole: "#ef4444",
  crack: "#f59e0b",
  high: "#dc2626",
  medium: "#f59e0b",
  low: "#3b82f6",
  primary: "#0f172a",
  accent: "#6366f1",
};

const SEVERITY_COLORS = ["#f59e0b", "#3b82f6", "#dc2626"];
const TYPE_COLORS = ["#f59e0b", "#ef4444"];

export default function AnalyticsPage() {
  const { dark } = useTheme();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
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

  async function load() {
    try {
      setData(await getAnalyticsOverview());
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await refreshAnalytics();
      await load();
    } finally {
      setRefreshing(false);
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

  if (error) {
    return (
      <ProtectedLayout>
        <div className="p-8">
          <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
            {error}
          </div>
        </div>
      </ProtectedLayout>
    );
  }

  const { kpis, charts, bi, insights } = data;

  const INSIGHT_STYLE = {
    critical: "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40",
    warning: "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40",
    success: "border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-950/40",
    info: "border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900",
  };

  const INSIGHT_DOT = {
    critical: "bg-red-500",
    warning: "bg-amber-500",
    success: "bg-green-500",
    info: "bg-slate-400",
  };

  return (
    <ProtectedLayout>
      <div className="space-y-6 p-6 lg:p-8">
        {/* الرأس */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">لوحة التحليلات</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              مؤشرات الأداء والذكاء التجاري لشبكة الطرق
            </p>
          </div>

          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            تحديث
          </button>
        </div>

        {/* الملخص التنفيذي */}
        <div className="rounded-xl border border-slate-200 bg-gradient-to-l from-slate-900 to-slate-800 p-6 text-white dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <FileText className="h-3.5 w-3.5" />
            الملخّص التنفيذي
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-200">
            {insights.executiveSummary}
          </p>
        </div>

        {/* KPIs — الصف الأول */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <KpiCard label="إجمالي الشوارع" value={kpis.totalRoads} icon={Route} tone="slate" hint={`${bi.totalRoadKm} كم شبكة`} />
          <KpiCard label="أضرار مؤكَّدة" value={kpis.totalDamages} icon={AlertTriangle} tone="red" trend={bi.monthlyGrowth} />
          <KpiCard label="حفر" value={kpis.potholes} icon={CircleDot} tone="red" />
          <KpiCard label="تشققات" value={kpis.cracks} icon={Waves} tone="amber" />

          <KpiCard label="دقة الاكتشاف" value={kpis.detectionAccuracy} suffix="%" decimals={1} icon={Target} tone="green" hint="مؤكَّد ÷ مُراجَع" />
          <KpiCard label="متوسط ثقة النموذج" value={kpis.avgConfidence} suffix="%" decimals={1} icon={Gauge} tone="blue" />
          <KpiCard label="متوسط زمن المعالجة" value={kpis.avgProcessingMs} suffix="ms" icon={Timer} tone="violet" />
          <KpiCard label="بانتظار المراجعة" value={kpis.pendingReview} icon={Clock} tone="amber" />

          <KpiCard label="شوارع حرجة" value={kpis.urgentRoads} icon={Siren} tone="red" hint="درجة صحة < 60" />
          <KpiCard label="متوسط صحة الشبكة" value={kpis.avgHealthScore} decimals={1} icon={Activity} tone="green" />
          <KpiCard label="درجة الخطورة" value={kpis.severityScore} suffix="%" decimals={1} icon={Layers} tone="amber" hint="متوسط مرجّح" />
          <KpiCard label="إجمالي الاكتشافات" value={kpis.totalReports} icon={ImageIcon} tone="slate" hint="شامل المرفوض والمعلّق" />
        </div>

        {/* مقاييس BI */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <MiniStat icon={Percent} label="معدّل الإيجابيات الكاذبة" value={`${bi.falsePositiveRate}%`} tone="red" />
          <MiniStat icon={Ruler} label="أضرار لكل كم" value={bi.avgDamagesPerKm} />
          <MiniStat icon={Route} label="أضرار لكل شارع" value={bi.avgDamagesPerRoad} />
          <MiniStat icon={MapPinned} label="أكثر الأحياء تضرّرًا" value={bi.mostDamagedDistrict} />
          <MiniStat icon={Clock} label="ساعة الذروة" value={bi.peakHour} />
          <MiniStat
            icon={bi.weeklyGrowth >= 0 ? TrendingUp : TrendingDown}
            label="النمو الأسبوعي"
            value={`${bi.weeklyGrowth}%`}
            tone={bi.weeklyGrowth >= 0 ? "red" : "green"}
          />
        </div>

        {/* الرسوم — الصف 1 */}
        <div className="grid gap-4 lg:grid-cols-3">
          <ChartCard title="اتجاه الأضرار" subtitle="آخر 90 يومًا، مُجمَّع أسبوعيًا" className="lg:col-span-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.trend}>
                <CartesianGrid strokeDasharray="3 3" stroke={grid} />
                <XAxis dataKey="date" stroke={axis} fontSize={11} />
                <YAxis stroke={axis} fontSize={11} />
                <Tooltip {...tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="pothole" name="حفر" stroke={PALETTE.pothole} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="crack" name="تشققات" stroke={PALETTE.crack} strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="توزيع الخطورة" subtitle="الأضرار المؤكَّدة">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.bySeverity}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={0}
                  outerRadius={85}
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  labelLine={false}
                  fontSize={11}
                >
                  {charts.bySeverity.map((_, i) => (
                    <Cell key={i} fill={SEVERITY_COLORS[i % 3]} />
                  ))}
                </Pie>
                <Tooltip {...tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* الرسوم — الصف 2 */}
        <div className="grid gap-4 lg:grid-cols-3">
          <ChartCard title="الأضرار حسب الحي" subtitle="مصنّفة حسب النوع" className="lg:col-span-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.byDistrict}>
                <CartesianGrid strokeDasharray="3 3" stroke={grid} />
                <XAxis dataKey="district" stroke={axis} fontSize={11} />
                <YAxis stroke={axis} fontSize={11} />
                <Tooltip {...tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="potholes" name="حفر" stackId="a" fill={PALETTE.pothole} radius={[0, 0, 0, 0]} />
                <Bar dataKey="cracks" name="تشققات" stackId="a" fill={PALETTE.crack} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="نسبة أنواع الأضرار">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.byType}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={3}
                  label={({ percent }) => `${(percent * 100).toFixed(0)}%`}
                  labelLine={false}
                  fontSize={11}
                >
                  {charts.byType.map((_, i) => (
                    <Cell key={i} fill={TYPE_COLORS[i % 2]} />
                  ))}
                </Pie>
                <Tooltip {...tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* الرسوم — الصف 3 */}
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="الاكتشافات اليومية" subtitle="آخر 30 يومًا">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.daily}>
                <defs>
                  <linearGradient id="gDaily" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={PALETTE.accent} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={PALETTE.accent} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={grid} />
                <XAxis dataKey="date" stroke={axis} fontSize={10} />
                <YAxis stroke={axis} fontSize={11} />
                <Tooltip {...tooltipStyle} />
                <Area type="monotone" dataKey="count" name="اكتشافات" stroke={PALETTE.accent} strokeWidth={2} fill="url(#gDaily)" />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="المقارنة الشهرية" subtitle="الحجم مقابل متوسط الثقة">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={charts.monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke={grid} />
                <XAxis dataKey="month" stroke={axis} fontSize={11} />
                <YAxis yAxisId="l" stroke={axis} fontSize={11} />
                <YAxis yAxisId="r" orientation="right" stroke={axis} fontSize={11} domain={[0, 100]} />
                <Tooltip {...tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar yAxisId="l" dataKey="total" name="إجمالي" fill={PALETTE.accent} radius={[4, 4, 0, 0]} />
                <Line yAxisId="r" type="monotone" dataKey="avgConfidence" name="متوسط الثقة %" stroke="#10b981" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* الرسوم — الصف 4 */}
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="ساعات الذروة" subtitle="توزيع الاكتشافات على مدار اليوم">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.byHour}>
                <CartesianGrid strokeDasharray="3 3" stroke={grid} />
                <XAxis dataKey="hour" stroke={axis} fontSize={9} interval={1} />
                <YAxis stroke={axis} fontSize={11} />
                <Tooltip {...tooltipStyle} />
                <Bar dataKey="count" name="اكتشافات" fill={PALETTE.accent} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="كثافة الأضرار لكل كيلومتر" subtitle="مؤشر أدق من العدد المطلق">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.byDistrict} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke={grid} />
                <XAxis type="number" stroke={axis} fontSize={11} />
                <YAxis type="category" dataKey="district" stroke={axis} fontSize={11} width={70} />
                <Tooltip {...tooltipStyle} />
                <Bar dataKey="perKm" name="ضرر/كم" fill="#8b5cf6" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        {/* الرؤى + أولويات الصيانة */}
        <div className="grid gap-4 lg:grid-cols-2">
          {/* الرؤى */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-4 font-semibold">رؤى تلقائية</h3>
            <div className="space-y-3">
              {insights.insights.map((ins, i) => (
                <div key={i} className={`rounded-lg border p-4 ${INSIGHT_STYLE[ins.severity]}`}>
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${INSIGHT_DOT[ins.severity]}`} />
                    <p className="text-sm font-semibold">{ins.title}</p>
                  </div>
                  <p className="mt-2 pr-4 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {ins.body}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* أولويات الصيانة */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-semibold">أولويات الصيانة</h3>
            <p className="mb-4 mt-0.5 text-xs text-slate-400">
              مركّب من سوء الحالة + عدد الأضرار + شدّتها
            </p>

            <div className="space-y-1">
              {bi.maintenancePriority?.slice(0, 8).map((r, i) => (
                <div
                  key={r.id}
                  className="flex items-center gap-3 rounded-lg px-2 py-2.5 transition hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-500 dark:bg-slate-800">
                    {i + 1}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{r.name}</p>
                    <p className="text-xs text-slate-400">
                      {r.district} · {r.damageCount} ضرر
                    </p>
                  </div>

                  <div className="text-left">
                    <p className="text-sm font-bold tabular-nums">{r.priorityScore}</p>
                    <p className="text-xs text-slate-400">
                      صحة {r.healthScore}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <p className="pt-2 text-center text-xs text-slate-400">
          ⚠️ البيانات المعروضة تجريبية (Synthetic) لأغراض العرض التقني
        </p>
      </div>
    </ProtectedLayout>
  );
}

function MiniStat({ icon: Icon, label, value, tone = "slate" }) {
  const tones = {
    slate: "text-slate-500",
    red: "text-red-500",
    green: "text-green-500",
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <Icon className={`h-3.5 w-3.5 ${tones[tone]}`} />
        <span className="truncate">{label}</span>
      </div>
      <p className={`mt-1.5 truncate text-lg font-bold ${tones[tone]} dark:brightness-125`}>
        {value}
      </p>
    </div>
  );
}