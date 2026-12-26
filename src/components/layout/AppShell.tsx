"use client";

import React, { Suspense, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BottomNav } from "@/components/layout/BottomNav";
import { IncomingCallModal } from "@/components/calls/IncomingCallModal";
import { CallOverlay } from "@/components/calls/CallOverlay";
import { useApp } from "@/context/AppContext";
import { isDemoMode } from "@/lib/firebase";
import { Sparkles } from "lucide-react";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, authLoading, webrtc } = useApp();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!user.onboardingComplete && pathname !== "/onboarding") {
      router.replace("/onboarding");
    }
  }, [authLoading, pathname, router, user]);

  if (authLoading) {
    return (
      <div className="h-[100dvh] flex flex-col items-center justify-center bg-[#0d1111] gap-3">
        <div className="w-12 h-12 rounded-2xl bg-[#25d366] flex items-center justify-center text-[#111b21] font-extrabold text-xl animate-pulse">
          A
        </div>
        <p className="text-xs text-[#8696a0]">Anlık yükleniyor...</p>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col md:flex-row bg-[#0d1111] overflow-hidden">
      <Suspense fallback={<div className="hidden md:block md:w-14 bg-[#161717] border-r border-[#262727]" />}>
        <BottomNav />
      </Suspense>

      <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-[#0d1111]">
        {isDemoMode ? (
          <div className="px-3 py-1 bg-[#161717] border-b border-[#262727] flex items-center justify-center gap-2 text-[11px] text-[#8696a0] shrink-0">
            <Sparkles className="w-3 h-3 text-[#25d366] shrink-0" />
            <span className="truncate">
              Yerel Demo Modu • <strong className="font-semibold text-[#e9edef]">@{user.username}</strong>
            </span>
          </div>
        ) : null}
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {children}
        </div>
      </main>

      <IncomingCallModal
        call={webrtc.incomingCall}
        onAccept={() => void webrtc.acceptCall()}
        onReject={() => void webrtc.rejectCall()}
        onBusy={() => void webrtc.busyCall()}
      />
      <CallOverlay webrtc={webrtc} currentUser={user} />
    </div>
  );
}
