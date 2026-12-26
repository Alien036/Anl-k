"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AlertCircle, X } from "lucide-react";
import { IncomingCallModal } from "@/components/calls/IncomingCallModal";
import { ActiveCallOverlay } from "@/components/calls/ActiveCallOverlay";
import { useWebRTC, type UseWebRTCReturn } from "@/lib/hooks/useWebRTC";
import type { UserProfile } from "@/types/chat";

export interface CallContextValue extends UseWebRTCReturn {
  isMinimized: boolean;
  setMinimized: (value: boolean) => void;
  toggleMinimized: () => void;
}

const CallContext = createContext<CallContextValue | null>(null);

export function CallProvider({
  user,
  children,
}: {
  user: UserProfile | null;
  children: React.ReactNode;
}) {
  const webrtc = useWebRTC(user);
  const [isMinimized, setMinimized] = useState(false);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const endCallRef = useRef(webrtc.endCall);
  const toggleMuteRef = useRef(webrtc.toggleMute);
  const remoteStreamRef = useRef(webrtc.remoteStream);

  endCallRef.current = webrtc.endCall;
  toggleMuteRef.current = webrtc.toggleMute;
  remoteStreamRef.current = webrtc.remoteStream;

  // Reset minimized state whenever a new call starts or when no call is active
  const activeCallId = webrtc.activeCall?.id ?? null;
  useEffect(() => {
    setMinimized(false);
  }, [activeCallId]);

  // Persistent remote audio binding at CallProvider root so audio never unmounts on minimize or route change
  useEffect(() => {
    const el = remoteAudioRef.current;
    if (!el) return;
    if (!webrtc.remoteStream) {
      el.srcObject = null;
      return;
    }
    if (el.srcObject !== webrtc.remoteStream) {
      el.srcObject = webrtc.remoteStream;
    }
    el.volume = Math.max(0, Math.min(1, webrtc.remoteVolume));
    if (
      webrtc.selectedAudioOutputId &&
      typeof el.setSinkId === "function"
    ) {
      void el.setSinkId(webrtc.selectedAudioOutputId).catch(() => {});
    }
    void el.play().catch(() => {});
  }, [
    webrtc.remoteStream,
    webrtc.remoteVolume,
    webrtc.selectedAudioOutputId,
  ]);

  const activeCall = webrtc.activeCall;
  const activePeerName = activeCall
    ? activeCall.callerId === user?.uid
      ? activeCall.calleeName
      : activeCall.callerName
    : null;

  // Media Session API: keeps background audio process alive on Android Chrome / PWA
  useEffect(() => {
    if (
      typeof navigator === "undefined" ||
      !("mediaSession" in navigator) ||
      !activeCallId
    ) {
      return;
    }

    const ms = navigator.mediaSession;
    const setActionSafe = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Some browsers do not support every MediaSessionAction (e.g. "hangup")
      }
    };

    try {
      if (typeof MediaMetadata !== "undefined") {
        ms.metadata = new MediaMetadata({
          title: activePeerName || "Anlık Arama",
          artist: "Anlık Arama",
          artwork: [
            {
              src: "/icons/icon-192.png",
              sizes: "192x192",
              type: "image/png",
            },
            {
              src: "/icons/icon-512.png",
              sizes: "512x512",
              type: "image/png",
            },
          ],
        });
      }
      ms.playbackState = "playing";
    } catch {
      // Ignore MediaMetadata errors in restricted contexts
    }

    setActionSafe("hangup" as MediaSessionAction, () => {
      void endCallRef.current();
    });
    setActionSafe("pause", () => {
      toggleMuteRef.current();
    });
    setActionSafe("play", () => {
      void remoteAudioRef.current?.play().catch(() => {});
    });

    return () => {
      try {
        ms.playbackState = "none";
        ms.metadata = null;
      } catch {
        // Ignore cleanup errors
      }
      setActionSafe("hangup" as MediaSessionAction, null);
      setActionSafe("pause", null);
      setActionSafe("play", null);
    };
  }, [activeCallId, activePeerName]);

  // Screen Wake Lock during active call + ensure audio resumes on visibilitychange (never end call on hide/blur)
  useEffect(() => {
    if (typeof document === "undefined" || !activeCallId) return;

    let cancelled = false;
    let wakeLock: WakeLockSentinel | null = null;

    const requestWakeLock = async () => {
      if (
        cancelled ||
        typeof navigator === "undefined" ||
        !("wakeLock" in navigator) ||
        document.visibilityState !== "visible"
      ) {
        return;
      }
      try {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => {
          wakeLock = null;
        });
      } catch {
        // Wake Lock may be rejected due to low battery or browser policy
      }
    };

    void requestWakeLock();

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        if (remoteStreamRef.current) {
          void remoteAudioRef.current?.play().catch(() => {});
        }
        if (!wakeLock) {
          void requestWakeLock();
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (wakeLock) {
        void wakeLock.release().catch(() => {});
        wakeLock = null;
      }
    };
  }, [activeCallId]);

  const toggleMinimized = useCallback(() => {
    setMinimized((prev) => !prev);
  }, []);

  const value = useMemo<CallContextValue>(
    () => ({
      ...webrtc,
      isMinimized,
      setMinimized,
      toggleMinimized,
    }),
    [isMinimized, toggleMinimized, webrtc]
  );

  return (
    <CallContext.Provider value={value}>
      {/* Persistent remote audio element mounted at CallProvider root */}
      <audio
        ref={remoteAudioRef}
        autoPlay
        playsInline
        className="hidden"
      />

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

      <ActiveCallOverlay
        webrtc={webrtc}
        currentUser={user}
        isMinimized={isMinimized}
        onMinimize={() => setMinimized(true)}
        onExpand={() => setMinimized(false)}
      />
    </CallContext.Provider>
  );
}

export function useCall(): CallContextValue {
  const ctx = useContext(CallContext);
  if (!ctx) {
    throw new Error("useCall must be used inside CallProvider");
  }
  return ctx;
}
