import type { Metadata } from "next";
import localFont from "next/font/local";
import Header from "./_components/Header";
import HelpButton from "./_components/HelpButton";
import Splash from "./_components/Splash";
import { appUrl } from "../server/env.ts";
import "./globals.css";

const sarabun = localFont({
  src: [
    { path: "./fonts/THSarabunNew.woff2", weight: "400" },
    { path: "./fonts/THSarabunNew-Bold.woff2", weight: "700" },
  ],
  variable: "--font-sarabun",
});

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: { default: "ตู้ล็อกเกอร์อัจฉริยะ", template: "%s | ตู้ล็อกเกอร์อัจฉริยะ" },
  description: "ฝากของสำคัญอย่างมั่นใจ เปิดได้เฉพาะคุณ ด้วยรหัส PIN และการจดจำใบหน้า",
  openGraph: { type: "website", siteName: "Smart Locker", locale: "th_TH", title: "ตู้ล็อกเกอร์อัจฉริยะ", description: "ฝากของสำคัญอย่างมั่นใจ เปิดได้เฉพาะคุณ ด้วยรหัส PIN และการจดจำใบหน้า" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={sarabun.variable} suppressHydrationWarning>
      <head>
        {/* รันก่อนวาดหน้า: จำโหมดมืด และไม่เปิดหน้าต้อนรับซ้ำ */}
        <script
          dangerouslySetInnerHTML={{
            __html: 'try{if(sessionStorage.getItem("splash-seen"))document.documentElement.dataset.splash="seen";if(localStorage.getItem("theme")==="dark")document.documentElement.classList.add("dark")}catch(e){}',
          }}
        />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <Splash />
        <Header />
        <main className="mx-auto max-w-5xl px-4 pt-6 pb-28 lg:pb-12">{children}</main>
        <HelpButton />
      </body>
    </html>
  );
}
