"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import ProtectedLayout from "@/components/ProtectedLayout";
import StatCard from "@/components/StatCard";
import { getDamageReports, getRoads } from "@/lib/api";
import {
  AlertTriangle,
  Activity,
  Clock,
  TrendingDown,
  Loader2,
} from "lucide-react";

// Leaflet يحتاج window — لذلك نحمّله ديناميكيًا بلا SSR
const DamageMap = dynamic(() => import("@/components/DamageMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center rounded-xl bg-slate-100">
      <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
    </div>
  ),
});

const TYPE_AR = { pothole: "حفرة", crack: "تشقق" };
const SEVERITY_AR = { high: "عالية", medium: "متوسطة", low: "منخفضة" };
const STATUS_AR = { pending: "بانتظار المراجعة", confirmed: "مؤكّد", rejected: "مرفوض" };

const SEVERITY_STYLE = {
  high: "bg-red-50 text-red-700",
  medium: "bg-amber-50 text-amber-700",
  low: "bg-blue-50 text-blue-700",
};

const STATUS_STYLE = {
  pending: "bg-slate-100 text-slate-700",
  confirmed: "bg-green-50 text-green-700",
  rejected: "bg-slate-100 text-slate-400",
};

export default function DashboardPage() {
  const router = useRouter();
  const [reports, setReports] = useState([]);
  const [roads, setRoads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [filters, setFilters] = useState({
    type: "",
    severity: "",
    status: "",
    district: "",
  });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const [r, rd] = await Promise.all([
          getDamageReports(filters),
          getRoads(),
        ]);
        if (!cancelled) {
          setReports(r);
          setRoads(rd);
        }
      } catch (e) {
        if (!cancelled) setError(e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [filters]);

  const roadName = (id) => roads.find((r) => r.id === id)?.name || id;

  // الإحصائيات تُحسب من المؤكّد فقط — يطابق منطق الـ Backend
  const confirmed = reports.filter((r) => r.status === "confirmed");
  const pending = reports.filter((r) => r.status === "pending");
  const highSeverity = confirmed.filter((r) => r.severity === "high");
  const avgScore = roads.length
    ? (roads.reduce((s, r) => s + (r.healthScore ?? 100), 0) / roads.length).toFixed(1)
    : "—";

  const districts = [...new Set(roads.map((r) => r.district))];

  return (
    <ProtectedLayout>
      <div className="space-y-6 p-8">
        <div>
          <h1 className="text-2xl font-bold">لوحة التحكم</h1>
          <p className="mt-1 text-sm text-slate-500">
            نظرة عامة على حالة الطرق والأضرار المكتشفة
          </p>
        </div>

        {/* البطاقات الإحصائية */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="أضرار مؤكّدة"
            value={confirmed.length}
            icon={AlertTriangle}
            tone="red"
          />
          <StatCard
            label="بانتظار المراجعة"
            value={pending.length}
            icon={Clock}
            tone="amber"
          />
          <StatCard
            label="خطورة عالية"
            value={highSeverity.length}
            icon={TrendingDown}
            tone="red"
          />
          <StatCard
            label="متوسط صحة الطرق"
            value={avgScore}
            icon={Activity}
            tone="green"
          />
        </div>

        {/* الفلاتر */}
        <div className="flex flex-wrap gap-3 rounded-xl border border-slate-200 bg-white p-4">
          <Select
            value={filters.type}
            onChange={(v) => setFilters({ ...filters, type: v })}
            placeholder="كل الأنواع"
            options={[
              { value: "pothole", label: "حفرة" },
              { value: "crack", label: "تشقق" },
            ]}
          />
          <Select
            value={filters.severity}
            onChange={(v) => setFilters({ ...filters, severity: v })}
            placeholder="كل الخطورات"
            options={[
              { value: "high", label: "عالية" },
              { value: "medium", label: "متوسطة" },
              { value: "low", label: "منخفضة" },
            ]}
          />
          <Select
            value={filters.status}
            onChange={(v) => setFilters({ ...filters, status: v })}
            placeholder="كل الحالات"
            options={[
              { value: "pending", label: "بانتظار المراجعة" },
              { value: "confirmed", label: "مؤكّد" },
              { value: "rejected", label: "مرفوض" },
            ]}
          />
          <Select
            value={filters.district}
            onChange={(v) => setFilters({ ...filters, district: v })}
            placeholder="كل الأحياء"
            options={districts.map((d) => ({ value: d, label: d }))}
          />

          {Object.values(filters).some(Boolean) && (
            <button
              onClick={() =>
                setFilters({ type: "", severity: "", status: "", district: "" })
              }
              className="rounded-lg px-3 py-2 text-sm text-slate-500 hover:bg-slate-100"
            >
              مسح الفلاتر
            </button>
          )}
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* الخريطة */}
        <div className="h-[420px] overflow-hidden rounded-xl border border-slate-200">
          <DamageMap
            reports={reports}
            onSelect={(id) => router.push(`/damage/${id}`)}
          />
        </div>

        {/* قائمة الأضرار */}
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="font-semibold">
              الأضرار المكتشفة{" "}
              <span className="text-slate-400">({reports.length})</span>
            </h2>
          </div>

          {loading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
            </div>
          ) : reports.length === 0 ? (
            <p className="py-16 text-center text-sm text-slate-400">
              لا توجد أضرار مطابقة
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {reports.map((r) => (
                <button
                  key={r.id}
                  onClick={() => router.push(`/damage/${r.id}`)}
                  className="flex w-full items-center justify-between px-5 py-4 text-right transition hover:bg-slate-50"
                >
                  <div className="flex items-center gap-4">
                    <img
                      src={r.imageUrl}
                      alt=""
                      className="h-12 w-12 rounded-lg object-cover"
                    />
                    <div>
                      <p className="font-medium">{TYPE_AR[r.type]}</p>
                      <p className="text-sm text-slate-500">
                        {roadName(r.roadId)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Badge className={SEVERITY_STYLE[r.severity]}>
                      {SEVERITY_AR[r.severity]}
                    </Badge>
                    <Badge className={STATUS_STYLE[r.status]}>
                      {STATUS_AR[r.status]}
                    </Badge>
                    <span className="w-12 text-sm text-slate-400">
                      {Math.round(r.confidence * 100)}%
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </ProtectedLayout>
  );
}

function Select({ value, onChange, placeholder, options }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-slate-900"
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function Badge({ children, className }) {
  return (
    <span className={`rounded-md px-2 py-1 text-xs font-medium ${className}`}>
      {children}
    </span>
  );
}