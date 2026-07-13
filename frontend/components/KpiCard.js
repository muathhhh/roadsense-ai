"use client";

import { useEffect, useState, useRef } from "react";

// عدّاد متحرّك — easeOutQuad، 900ms
function useCountUp(target, duration = 900) {
  const [value, setValue] = useState(0);
  const ref = useRef();

  useEffect(() => {
    const num = Number(target) || 0;
    const start = performance.now();
    cancelAnimationFrame(ref.current);

    const tick = (now) => {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - (1 - p) * (1 - p);
      setValue(num * eased);
      if (p < 1) ref.current = requestAnimationFrame(tick);
    };

    ref.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(ref.current);
  }, [target, duration]);

  return value;
}

const TONES = {
  slate: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  blue: "bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-400",
  red: "bg-red-50 text-red-600 dark:bg-red-950 dark:text-red-400",
  amber: "bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400",
  green: "bg-green-50 text-green-600 dark:bg-green-950 dark:text-green-400",
  violet: "bg-violet-50 text-violet-600 dark:bg-violet-950 dark:text-violet-400",
};

export default function KpiCard({
  label,
  value,
  icon: Icon,
  tone = "slate",
  suffix = "",
  decimals = 0,
  hint,
  trend,
}) {
  const animated = useCountUp(value);
  const display = animated.toFixed(decimals);

  return (
    <div className="group rounded-xl border border-slate-200 bg-white p-5 transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="truncate text-sm text-slate-500 dark:text-slate-400">
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums">
            {display}
            {suffix && (
              <span className="mr-0.5 text-lg text-slate-400">{suffix}</span>
            )}
          </p>
          {hint && (
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              {hint}
            </p>
          )}
          {trend != null && trend !== 0 && (
            <p
              className={`mt-1 text-xs font-medium ${
                trend > 0 ? "text-red-500" : "text-green-500"
              }`}
            >
              {trend > 0 ? "▲" : "▼"} {Math.abs(trend)}% عن الشهر السابق
            </p>
          )}
        </div>

        {Icon && (
          <div className={`shrink-0 rounded-lg p-2.5 transition group-hover:scale-105 ${TONES[tone]}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </div>
  );
}