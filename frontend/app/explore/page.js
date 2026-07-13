"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import ProtectedLayout from "@/components/ProtectedLayout";
import { exploreDamages, getFilterOptions } from "@/lib/api";
import {
  Search, Filter, X, ChevronRight, ChevronLeft,
  ArrowUpDown, Loader2, Download, Table2,
} from "lucide-react";

const TYPE_AR = { pothole: "حفرة", crack: "تشقق" };
const SEVERITY_AR = { high: "عالية", medium: "متوسطة", low: "منخفضة" };
const STATUS_AR = { pending: "معلّق", confirmed: "مؤكّد", rejected: "مرفوض" };

const SEVERITY_STYLE = {
  high: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
  medium: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  low: "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
};

const STATUS_STYLE = {
  pending: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  confirmed: "bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300",
  rejected: "bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500",
};

const EMPTY = {
  search: "", district: "", type: "", severity: "", status: "",
  min_confidence: "", date_from: "", date_to: "",
};

export default function ExplorePage() {
  const router = useRouter();

  const [filters, setFilters] = useState(EMPTY);
  const [debounced, setDebounced] = useState(EMPTY);
  const [sortBy, setSortBy] = useState("detectedAt");
  const [sortDesc, setSortDesc] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [options, setOptions] = useState({ districts: [] });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getFilterOptions().then(setOptions).catch(() => {});
  }, []);

  // debounce البحث النصّي فقط — بقية الفلاتر فورية
  useEffect(() => {
    const t = setTimeout(() => setDebounced(filters), 350);
    return () => clearTimeout(t);
  }, [filters]);

  useEffect(() => {
    setPage(1);
  }, [debounced, pageSize]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await exploreDamages({
        ...debounced,
        sort_by: sortBy,
        sort_desc: sortDesc,
        page,
        page_size: pageSize,
      });
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [debounced, sortBy, sortDesc, page, pageSize]);

  useEffect(() => {
    load();
  }, [load]);

  function toggleSort(col) {
    if (sortBy === col) setSortDesc((d) => !d);
    else {
      setSortBy(col);
      setSortDesc(true);
    }
  }

  function exportCsv() {
    if (!data?.rows?.length) return;

    const headers = ["الشارع", "الحي", "النوع", "الخطورة", "الثقة", "الحالة", "التاريخ"];
    const rows = data.rows.map((r) => [
      r.roadName, r.district, TYPE_AR[r.type], SEVERITY_AR[r.severity],
      (r.confidence * 100).toFixed(1) + "%", STATUS_AR[r.status],
      new Date(r.detectedAt).toLocaleDateString("en-CA"),
    ]);

    // BOM ضروري ليقرأ Excel العربية بشكل صحيح
    const csv = "\uFEFF" + [headers, ...rows].map((r) => r.join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `roadsense-export-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const active = Object.entries(filters).filter(([, v]) => v).length;
  const stats = data?.stats || {};

  return (
    <ProtectedLayout>
      <div className="space-y-5 p-6 lg:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              <Table2 className="h-6 w-6" />
              استكشاف البيانات
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              بحث وفلترة متقدّمة عبر كل الاكتشافات
            </p>
          </div>

          <button
            onClick={exportCsv}
            disabled={!data?.rows?.length}
            className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            تصدير CSV
          </button>
        </div>

        {/* إحصاءات النتيجة — تتحدّث مع كل فلتر */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <Stat label="النتائج" value={stats.count ?? 0} />
          <Stat label="مؤكَّدة" value={stats.confirmed ?? 0} tone="green" />
          <Stat label="خطورة عالية" value={stats.highSeverity ?? 0} tone="red" />
          <Stat label="حفر" value={stats.potholes ?? 0} />
          <Stat label="تشققات" value={stats.cracks ?? 0} />
          <Stat label="متوسط الثقة" value={`${stats.avgConfidence ?? 0}%`} tone="blue" />
        </div>

        {/* الفلاتر */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              placeholder="ابحث باسم الشارع أو الحي..."
              className="w-full rounded-lg border border-slate-300 bg-transparent py-2.5 pr-10 pl-3 text-sm outline-none focus:border-slate-900 dark:border-slate-700 dark:focus:border-slate-400"
            />
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              value={filters.district}
              onChange={(v) => setFilters({ ...filters, district: v })}
              placeholder="كل الأحياء"
              options={options.districts?.map((d) => ({ value: d, label: d })) || []}
            />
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
                { value: "pending", label: "معلّق" },
                { value: "confirmed", label: "مؤكّد" },
                { value: "rejected", label: "مرفوض" },
              ]}
            />
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="من تاريخ">
              <input
                type="date"
                value={filters.date_from}
                onChange={(e) => setFilters({ ...filters, date_from: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-slate-900 dark:border-slate-700"
              />
            </Field>

            <Field label="إلى تاريخ">
              <input
                type="date"
                value={filters.date_to}
                onChange={(e) => setFilters({ ...filters, date_to: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-slate-900 dark:border-slate-700"
              />
            </Field>

            <Field label={`أدنى ثقة: ${Math.round((filters.min_confidence || 0) * 100)}%`}>
              <input
                type="range"
                min="0"
                max="0.95"
                step="0.05"
                value={filters.min_confidence || 0}
                onChange={(e) => setFilters({ ...filters, min_confidence: e.target.value })}
                className="w-full accent-slate-900 dark:accent-slate-300"
              />
            </Field>

            <Field label="عدد الصفوف">
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900"
              >
                {[10, 25, 50, 100].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </Field>
          </div>

          {active > 0 && (
            <button
              onClick={() => setFilters(EMPTY)}
              className="flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
              مسح الفلاتر ({active})
            </button>
          )}
        </div>

        {/* الجدول */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs dark:border-slate-800 dark:bg-slate-950">
                <tr>
                  <Th>الصورة</Th>
                  <Th sortable onClick={() => toggleSort("name")} active={sortBy === "name"} desc={sortDesc}>الشارع</Th>
                  <Th sortable onClick={() => toggleSort("district")} active={sortBy === "district"} desc={sortDesc}>الحي</Th>
                  <Th sortable onClick={() => toggleSort("type")} active={sortBy === "type"} desc={sortDesc}>النوع</Th>
                  <Th sortable onClick={() => toggleSort("severity")} active={sortBy === "severity"} desc={sortDesc}>الخطورة</Th>
                  <Th sortable onClick={() => toggleSort("confidence")} active={sortBy === "confidence"} desc={sortDesc}>الثقة</Th>
                  <Th sortable onClick={() => toggleSort("status")} active={sortBy === "status"} desc={sortDesc}>الحالة</Th>
                  <Th sortable onClick={() => toggleSort("detectedAt")} active={sortBy === "detectedAt"} desc={sortDesc}>التاريخ</Th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-16 text-center">
                      <Loader2 className="mx-auto h-6 w-6 animate-spin text-slate-400" />
                    </td>
                  </tr>
                ) : !data?.rows?.length ? (
                  <tr>
                    <td colSpan={8} className="py-16 text-center text-slate-400">
                      لا توجد نتائج مطابقة
                    </td>
                  </tr>
                ) : (
                  data.rows.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => router.push(`/damage/${r.id}`)}
                      className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <td className="px-4 py-2.5">
                        <img
                          src={r.imageUrl}
                          alt=""
                          className="h-9 w-9 rounded-md object-cover"
                        />
                      </td>
                      <td className="px-4 py-2.5 font-medium">{r.roadName}</td>
                      <td className="px-4 py-2.5 text-slate-500">{r.district}</td>
                      <td className="px-4 py-2.5">{TYPE_AR[r.type]}</td>
                      <td className="px-4 py-2.5">
                        <Badge className={SEVERITY_STYLE[r.severity]}>
                          {SEVERITY_AR[r.severity]}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">
                        {(r.confidence * 100).toFixed(0)}%
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge className={STATUS_STYLE[r.status]}>
                          {STATUS_AR[r.status]}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-slate-500 tabular-nums" dir="ltr">
                        {new Date(r.detectedAt).toLocaleDateString("en-CA")}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {data && data.total > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-sm dark:border-slate-800">
              <p className="text-slate-500">
                {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, data.total)} من{" "}
                <span className="font-semibold">{data.total}</span>
              </p>

              <div className="flex items-center gap-1">
                <PageBtn onClick={() => setPage((p) => p - 1)} disabled={page === 1}>
                  <ChevronRight className="h-4 w-4" />
                </PageBtn>

                <span className="px-3 text-xs text-slate-500">
                  صفحة {page} من {data.totalPages}
                </span>

                <PageBtn
                  onClick={() => setPage((p) => p + 1)}
                  disabled={page >= data.totalPages}
                >
                  <ChevronLeft className="h-4 w-4" />
                </PageBtn>
              </div>
            </div>
          )}
        </div>
      </div>
    </ProtectedLayout>
  );
}

function Stat({ label, value, tone = "slate" }) {
  const tones = {
    slate: "", green: "text-green-600 dark:text-green-400",
    red: "text-red-600 dark:text-red-400", blue: "text-blue-600 dark:text-blue-400",
  };
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
      <p className="truncate text-xs text-slate-400">{label}</p>
      <p className={`mt-0.5 text-lg font-bold tabular-nums ${tones[tone]}`}>{value}</p>
    </div>
  );
}

function Select({ value, onChange, placeholder, options }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900"
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <label className="mb-1 block text-xs text-slate-400">{label}</label>
      {children}
    </div>
  );
}

function Th({ children, sortable, onClick, active, desc }) {
  return (
    <th
      onClick={onClick}
      className={`px-4 py-2.5 text-right font-semibold text-slate-500 ${
        sortable ? "cursor-pointer select-none hover:text-slate-900 dark:hover:text-slate-200" : ""
      }`}
    >
      <span className="inline-flex items-center gap-1">
        {children}
        {sortable && (
          <ArrowUpDown
            className={`h-3 w-3 ${active ? "text-slate-900 dark:text-slate-200" : "text-slate-300"}`}
          />
        )}
      </span>
    </th>
  );
}

function Badge({ children, className }) {
  return (
    <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${className}`}>
      {children}
    </span>
  );
}

function PageBtn({ children, ...props }) {
  return (
    <button
      {...props}
      className="rounded-lg border border-slate-300 p-1.5 transition hover:bg-slate-50 disabled:opacity-30 dark:border-slate-700 dark:hover:bg-slate-800"
    >
      {children}
    </button>
  );
}