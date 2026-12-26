"use client";

import React, { createContext, useContext } from "react";
import { AlertCircle, X } from "lucide-react";
import { IncomingCallModal } from "@/components/calls/IncomingCallModal";
import { ActiveCallOverlay } from "@/components/calls/ActiveCallOverlay";
import { useWebRTC, type UseWebRTCReturn } from "@/lib/hooks/useWebRTC";
import type { UserProfile } from "@/types/chat";

const CallContext = createContext<UseWebRTCReturn | null>(null);

export function CallProvider({
  user,
  children,
}: {
  user: UserProfile | null;
  children: React.ReactNode;
}) {
  const webrtc = useWebRTC(user);

  return (
    <CallContext.Provider value={webrtc}>
      {children}

      {/* Global Call Error Toast (e.g., mic/camera permission or HTTPS error) */}
      {webrtc.callError ? (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[95] max-w-md w-[calc(100%-2rem)] px-4 py-3 rounded-2xl bg-[#222525] border border-rose-500/40 shadow-2xl flex items-start gap-2.5 animate-fade-in">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <p className="text-xs text-[#e9edef] flex-1 leading-relaxed">
            {webrtc.callError}
          </p>
          <button
            type="button"
            onClick={webrtc.clearCallError}
            aria-label="Kapat"
            className="p-0.5 rounded-full text-[#8696a0] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      <IncomingCallModal
        call={webrtc.incomingCall}
        onAccept={() => void webrtc.acceptCall()}
        onReject={() => void webrtc.rejectCall()}
        onBusy={() => void webrtc.busyCall()}
      />

      <ActiveCallOverlay webrtc={webrtc} currentUser={user} />
    </CallContext.Provider>
  );
}

export function useCall(): UseWebRTCReturn {
  const ctx = useContext(CallContext);
  if (!ctx) {
    throw new Error("useCall must be used inside CallProvider");
  }
  return ctx;
}
