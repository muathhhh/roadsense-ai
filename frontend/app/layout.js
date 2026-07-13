import { Cairo } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";
import { ThemeProvider } from "@/lib/theme-context";

const cairo = Cairo({ subsets: ["arabic", "latin"] });

export const metadata = {
  title: "RoadSense AI — منصة تحليل أضرار الطرق",
  description: "اكتشاف أضرار الطرق بالذكاء الاصطناعي وتحليلها",
};

export default function RootLayout({ children }) {
  return (
    <html lang="ar" dir="rtl">
      <body className={`${cairo.className} bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100`}>
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}