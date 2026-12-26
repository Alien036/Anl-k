import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/context/AppContext";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Anlık — Gerçek Zamanlı Mesajlaşma ve Arama",
  description:
    "Mobil öncelikli, cache-first, şifreli mesajlaşma, grup sohbeti, fotoğraf paylaşımı ve sesli/görüntülü arama uygulaması.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Anlık",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#09090b",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="tr" className={`${jakarta.variable} dark`}>
      <body className="font-[family-name:var(--font-jakarta)] antialiased bg-zinc-950 text-zinc-100 selection:bg-indigo-500/30">
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
