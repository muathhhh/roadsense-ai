"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { Loader2, MapPin } from "lucide-react";

export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // لو مسجّل دخول أصلًا، حوّله للوحة التحكم
  useEffect(() => {
    if (!loading && user) router.replace("/dashboard");
  }, [user, loading, router]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(email, password);
      router.replace("/dashboard");
    } catch (err) {
      // رسائل Firebase تقنية — نترجمها للمستخدم
      const map = {
        "auth/invalid-credential": "البريد الإلكتروني أو كلمة المرور غير صحيحة",
        "auth/invalid-email": "صيغة البريد الإلكتروني غير صحيحة",
        "auth/user-not-found": "لا يوجد حساب بهذا البريد",
        "auth/wrong-password": "كلمة المرور غير صحيحة",
        "auth/too-many-requests": "محاولات كثيرة، حاول لاحقًا",
      };
      setError(map[err.code] || "تعذّر تسجيل الدخول، حاول مرة أخرى");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md">
        {/* الشعار */}
        <div className="mb-8 text-center">
          <div className="mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900">
            <MapPin className="h-7 w-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">RoadSense AI</h1>
          <p className="mt-1 text-sm text-slate-500">
            منصة اكتشاف أضرار الطرق بالذكاء الاصطناعي
          </p>
        </div>

        {/* البطاقة */}
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h2 className="mb-6 text-lg font-semibold">تسجيل الدخول</h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                البريد الإلكتروني
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                dir="ltr"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-left outline-none transition focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                placeholder="name@example.com"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                كلمة المرور
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                dir="ltr"
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-left outline-none transition focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                placeholder="••••••••"
              />
            </div>

            {error && (
              <div className="rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 py-2.5 font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "جارٍ الدخول..." : "دخول"}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          الحسابات تُنشأ من قِبل مسؤول النظام
        </p>
      </div>
    </div>
  );
}