"use client";

import React, { useEffect, useState } from "react";
import { Download, Share, Smartphone, X } from "lucide-react";
import {
  clearDeferredInstallPrompt,
  getDeferredInstallPrompt,
  subscribeInstallPrompt,
  type BeforeInstallPromptEvent,
} from "@/components/pwa/PwaRegister";

interface InstallPwaButtonProps {
  variant?: "card" | "icon";
}

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const mq = window.matchMedia?.("(display-mode: standalone)").matches;
  const iosStandalone =
    "standalone" in window.navigator &&
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return Boolean(mq || iosStandalone);
}

function detectIosSafari(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isSafari;
}

export function InstallPwaButton({ variant = "card" }: InstallPwaButtonProps) {
  const [standalone, setStandalone] = useState(true);
  const [iosSafari, setIosSafari] = useState(false);
  const [promptEvent, setPromptEvent] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    setStandalone(detectStandalone());
    setIosSafari(detectIosSafari());
    setPromptEvent(getDeferredInstallPrompt());

    const unsub = subscribeInstallPrompt(() => {
      setPromptEvent(getDeferredInstallPrompt());
      setStandalone(detectStandalone());
    });

    return unsub;
  }, []);

  if (standalone) return null;
  if (!promptEvent && !iosSafari) return null;

  const handleInstall = async () => {
    if (promptEvent) {
      setInstalling(true);
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice.outcome === "accepted") {
          clearDeferredInstallPrompt();
          setStandalone(true);
        }
      } finally {
        setInstalling(false);
      }
      return;
    }

    if (iosSafari) {
      setShowIosGuide((v) => !v);
    }
  };

  if (variant === "icon") {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => void handleInstall()}
          disabled={installing}
          title="Uygulamayı Yükle"
          aria-label="Uygulamayı Yükle"
          className="w-10 h-10 rounded-full text-[#25d366] hover:bg-[#103529] flex items-center justify-center transition-colors"
        >
          <Download className="w-5 h-5" />
        </button>

        {showIosGuide ? (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setShowIosGuide(false)}
            />
            <div className="fixed left-16 bottom-16 z-50 w-64 p-3.5 rounded-2xl bg-[#222525] border border-[#323636] shadow-2xl text-xs text-[#e9edef] space-y-2 animate-fade-in">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#25d366]">
                  iOS Ana Ekrana Ekle
                </span>
                <button
                  type="button"
                  onClick={() => setShowIosGuide(false)}
                  className="text-[#8696a0] hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[#aebac1] leading-relaxed">
                Safari alt çubuğundaki{" "}
                <strong className="text-white inline-flex items-center gap-0.5">
                  <Share className="w-3 h-3 inline" /> Paylaş
                </strong>{" "}
                düğmesine dokunun, ardından{" "}
                <strong className="text-white">Ana Ekrana Ekle</strong>{" "}
                seçeneğini seçin.
              </p>
            </div>
          </>
        ) : null}
      </div>
    );
  }

  return (
    <div className="p-4 rounded-3xl bg-[#161717] border border-[#262727] space-y-3">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#103529] text-[#25d366] flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#e9edef]">
              Uygulamayı Yükle (PWA)
            </p>
            <p className="text-xs text-[#8696a0]">
              {iosSafari && !promptEvent
                ? "Safari'de Paylaş → Ana Ekrana Ekle ile tam ekran kullanın"
                : "Anlık'ı cihazınıza uygulama olarak yükleyip tam ekran açın"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleInstall()}
          disabled={installing}
          className="px-3.5 py-2 rounded-full bg-[#25d366] hover:bg-[#20bd5a] disabled:opacity-50 text-xs font-semibold text-[#111b21] flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{installing ? "Yükleniyor..." : "Uygulamayı Yükle"}</span>
        </button>
      </div>

      {showIosGuide ? (
        <div className="p-3 rounded-2xl bg-[#222525] border border-[#2f3232] text-xs text-[#aebac1] leading-relaxed">
          Safari araç çubuğundaki{" "}
          <strong className="text-white inline-flex items-center gap-0.5">
            <Share className="w-3 h-3 inline" /> Paylaş
          </strong>{" "}
          simgesine dokunun ve açılan menüden{" "}
          <strong className="text-[#25d366]">Ana Ekrana Ekle</strong>{" "}
          seçeneğine basın.
        </div>
      ) : null}
    </div>
  );
}
