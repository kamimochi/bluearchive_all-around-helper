import type { Metadata, Viewport } from "next";
import "./globals.css";
import { GlobalBgmJukeboxProvider } from "@/components/GlobalBgmJukeboxProvider";
import { R2AutoMirrorHeal } from "@/components/R2AutoMirrorHeal";
import { SchaleFooter } from "@/components/SchaleFooter";

export const metadata: Metadata = {
  title: "Personal Workspace & Helper",
  description: "Private Archive Utility",
  applicationName: "BA Helper",
  manifest: "/manifest.webmanifest",
  // iOS Safari の「ホーム画面に追加」でアプリのようにスタンドアロン起動させる設定
  appleWebApp: {
    capable: true,
    title: "BA Helper",
    statusBarStyle: "default",
  },
  // 古い iOS Safari でも確実にスタンドアロン起動させるための互換メタタグ
  other: {
    "apple-mobile-web-app-capable": "yes",
  },
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#428bca",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("ba_theme");var d=document.documentElement;d.classList.remove("dark","theme-sepia");if(t==="dark"){d.classList.add("dark")}else if(t==="sepia"){d.classList.add("theme-sepia")}}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-screen flex flex-col antialiased transition-colors duration-200">
        <R2AutoMirrorHeal />
        <GlobalBgmJukeboxProvider>
          <div className="flex-1 flex flex-col min-w-0">{children}</div>
          <SchaleFooter />
        </GlobalBgmJukeboxProvider>
      </body>
    </html>
  );
}
