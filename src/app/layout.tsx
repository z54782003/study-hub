import type { Metadata, Viewport } from "next";
import { Noto_Sans_TC } from "next/font/google";
import "./globals.css";
import { BottomNav } from "@/components/BottomNav";
import { OfflineBanner } from "@/components/OfflineBanner";
import { ServiceWorker } from "@/components/ServiceWorker";
import { TxnSheetHost } from "@/components/finance/TxnSheet";
import { QuickAdd } from "@/components/QuickAdd";
import { AnswerResender } from "@/components/AnswerResender";

// 思源黑體（使用者 2026-11-29 選的）；build 時下載、跟 App 一起部署
const notoTC = Noto_Sans_TC({ weight: ["400", "500", "700"], subsets: ["latin"], display: "swap", preload: false, variable: "--font-noto-tc" });

export const metadata: Metadata = {
  title: "Study Hub",
  description: "每日學習清單：日文・英文・閱讀",
  manifest: "/manifest.webmanifest",
  // iOS 的主畫面圖示不吃 SVG，要 PNG
  icons: { icon: "/icon.svg", apple: "/apple-touch-icon.png" },
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Study", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f4ee" },
    { media: "(prefers-color-scheme: dark)", color: "#141210" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant" className={notoTC.variable}>
      <body className="min-h-dvh font-sans antialiased">
        <OfflineBanner />
        <main className="mx-auto max-w-xl px-4 pt-[max(env(safe-area-inset-top),1rem)] pb-[calc(10rem+env(safe-area-inset-bottom))] md:max-w-[760px]">
          {children}
        </main>
        <BottomNav />
        <TxnSheetHost />
        <QuickAdd />
        <ServiceWorker />
        <AnswerResender />
      </body>
    </html>
  );
}
