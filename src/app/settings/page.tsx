"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Database,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Wifi,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Header } from "@/components/layout/Header";
import { InstallPwaButton } from "@/components/pwa/InstallPwaButton";
import { useApp } from "@/context/AppContext";
import { signOut } from "@/services/authService";
import { clearChatCache } from "@/lib/chatCache";
import { resetDemoState } from "@/lib/demoStore";
import { isDemoMode } from "@/lib/firebase";

export default function SettingsPage() {
  const { pushSupported, pushEnabled, enablePushNotifications } = useApp();
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 2600);
  };

  const handleEnablePush = async () => {
    const ok = await enablePushNotifications();
    flash(
      ok
        ? "Web Push bildirimleri etkinleştirildi."
        : "Bildirim izni verilmedi veya desteklenmiyor."
    );
  };

  const handleClearCache = async () => {
    await clearChatCache();
    flash("Bellek içi ve IndexedDB önbelleği temizlendi.");
  };

  const handleResetDemo = async () => {
    await clearChatCache();
    await resetDemoState();
    flash("Demo verileri başlangıç durumuna sıfırlandı.");
  };

  const handleSignOut = async () => {
    await signOut();
    router.replace("/login");
  };

  return (
    <AppShell>
      <Header title="Ayarlar" subtitle="Bildirim, güvenlik ve yerel önbellek" />

      <div className="flex-1 overflow-y-auto pb-24 md:pb-8">
        <div className="max-w-xl mx-auto p-4 sm:p-6 space-y-4">
          {notice ? (
            <div className="px-4 py-3 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 text-xs font-medium text-indigo-200">
              {notice}
            </div>
          ) : null}

          {/* Install PWA */}
          <InstallPwaButton variant="card" />

          {/* Notifications */}
          <div className="p-4 rounded-3xl bg-zinc-900/70 border border-zinc-800/80 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center shrink-0">
                <Bell className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">
                  Web Push Bildirimleri
                </p>
                <p className="text-xs text-zinc-400">
                  {pushEnabled
                    ? "Etkin • Yeni mesaj ve aramalar anında iletilir"
                    : pushSupported
                      ? "Service Worker üzerinden anlık bildirim alın"
                      : "Bu tarayıcı Push API desteklemiyor"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleEnablePush()}
              disabled={!pushSupported || pushEnabled}
              className="px-3.5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:bg-zinc-800 disabled:text-zinc-500 text-xs font-semibold text-white shrink-0 transition-colors"
            >
              {pushEnabled ? "Açık" : "Etkinleştir"}
            </button>
          </div>

          {/* Security & Encryption Info */}
          <div className="p-4 rounded-3xl bg-zinc-900/70 border border-zinc-800/80 flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">
                AES-256-GCM Mesaj Şifreleme
              </p>
              <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                Her sohbet için PBKDF2-SHA256 ile türetilen 256-bit AES-GCM anahtarları tarayıcı içi Web Crypto API üzerinden mesajları şifreler ve çözer.
              </p>
            </div>
          </div>

          {/* Backend Status */}
          <div className="p-4 rounded-3xl bg-zinc-900/70 border border-zinc-800/80 flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
              <Wifi className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">
                Altyapı Modu:{" "}
                <span className="text-sky-300">
                  {isDemoMode ? "Yerel Demo (IndexedDB + BroadcastChannel)" : "Firebase Canlı Bağlantı"}
                </span>
              </p>
              <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                {isDemoMode
                  ? ".env.example dosyasını .env.local olarak kopyalayıp Firebase ve Cloudinary anahtarlarınızı girdiğinizde uygulama otomatik olarak Firebase Auth, Realtime Database ve Cloudinary ile çalışır."
                  : "Firebase Auth, Realtime Database ve Cloudinary medya depolama aktif."}
              </p>
            </div>
          </div>

          {/* Cache Management */}
          <div className="p-4 rounded-3xl bg-zinc-900/70 border border-zinc-800/80 space-y-3">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">
                  Cache-First Yerel Önbellek
                </p>
                <p className="text-xs text-zinc-400">
                  Bellek içi + IndexedDB sohbet ve profil önbelleği
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleClearCache()}
                className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Önbelleği Temizle</span>
              </button>

              {isDemoMode ? (
                <button
                  type="button"
                  onClick={() => void handleResetDemo()}
                  className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-amber-300 flex items-center gap-1.5 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Demo Verilerini Sıfırla</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Sign Out */}
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full py-3.5 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-400 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Çıkış Yap</span>
          </button>
        </div>
      </div>
    </AppShell>
  );
}
