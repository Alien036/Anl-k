"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Headphones,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  RefreshCw,
  ShieldCheck,
  Video,
  VideoOff,
  Volume2,
} from "lucide-react";
import { VideoTile } from "@/components/calls/VideoTile";
import { formatDuration } from "@/lib/formatTime";
import type { UseWebRTCReturn } from "@/lib/hooks/useWebRTC";
import type { UserProfile } from "@/types/chat";

interface ActiveCallOverlayProps {
  webrtc: UseWebRTCReturn;
  currentUser: UserProfile | null;
  isMinimized: boolean;
  onMinimize: () => void;
  onExpand: () => void;
}

export function ActiveCallOverlay({
  webrtc,
  currentUser,
  isMinimized,
  onMinimize,
  onExpand,
}: ActiveCallOverlayProps) {
  const {
    activeCall,
    localStream,
    remoteStream,
    isMuted,
    isCameraOff,
    isSpeakerOn,
    audioOutputs,
    selectedAudioOutputId,
    sinkIdSupported,
    audioOutputHint,
    facingMode,
    durationSec,
    connectionLabel,
    mediaWarning,
    endCall,
    toggleMute,
    toggleCamera,
    switchCamera,
    toggleSpeaker,
    setAudioOutput,
  } = webrtc;

  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const [pipPos, setPipPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [miniPos, setMiniPos] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const miniDragRef = useRef<{
    pointerId: number;
    pointerX: number;
    pointerY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const miniCardRef = useRef<HTMLDivElement | null>(null);
  const suppressMiniClickRef = useRef(false);

  // Reset floating mini card position when a new call starts or when toggling minimized
  useEffect(() => {
    setMiniPos({ x: 0, y: 0 });
  }, [activeCall?.id, isMinimized]);

  if (!activeCall) return null;

  const isCaller = activeCall.callerId === currentUser?.uid;
  const peerName = isCaller ? activeCall.calleeName : activeCall.callerName;
  const peerPhoto = isCaller
    ? activeCall.calleeAvatar || activeCall.calleePhotoURL
    : activeCall.callerAvatar || activeCall.callerPhotoURL;
  const isVideoMode = (activeCall.type || activeCall.mode) === "video";
  const isLiveConnected =
    activeCall.status === "connected" ||
    (activeCall.status === "accepted" && connectionLabel === "Bağlandı");
  const statusDisplay = isLiveConnected
    ? formatDuration(durationSec)
    : connectionLabel;

  const selectedOutput = audioOutputs.find(
    (o) => o.deviceId === selectedAudioOutputId
  );
  const isHeadphoneSelected = Boolean(
    selectedOutput &&
      /headphone|headset|bluetooth|airpod|buds|kulakl/i.test(
        selectedOutput.label
      )
  );

  const handleSpeakerClick = () => {
    if (sinkIdSupported && audioOutputs.length > 2) {
      setAudioMenuOpen((v) => !v);
      return;
    }
    toggleSpeaker();
  };

  // ==================== MINIMIZED MODE ====================
  const handleMiniPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest("[data-mini-control='true']")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    miniDragRef.current = {
      pointerId: e.pointerId,
      pointerX: e.clientX,
      pointerY: e.clientY,
      originX: miniPos.x,
      originY: miniPos.y,
      moved: false,
    };
  };

  const handleMiniPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = miniDragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.pointerX;
    const dy = e.clientY - drag.pointerY;
    if (!drag.moved && Math.hypot(dx, dy) > 6) {
      drag.moved = true;
    }
    if (!drag.moved) return;

    const cardRect = miniCardRef.current?.getBoundingClientRect();
    const cardW = cardRect?.width ?? 220;
    const cardH = cardRect?.height ?? 56;
    const vw = typeof window !== "undefined" ? window.innerWidth : 390;
    const vh = typeof window !== "undefined" ? window.innerHeight : 844;

    const minX = Math.min(0, -(vw - cardW - 24));
    const maxX = 4;
    // Keep below the 60px top chat header so header/profile/back button stay unobstructed
    const minY = Math.min(0, -(vh - cardH - 150));
    const maxY = 56;

    setMiniPos({
      x: Math.max(minX, Math.min(maxX, drag.originX + dx)),
      y: Math.max(minY, Math.min(maxY, drag.originY + dy)),
    });
  };

  const handleMiniPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = miniDragRef.current;
    if (!drag) return;
    if (drag.moved) {
      suppressMiniClickRef.current = true;
      window.setTimeout(() => {
        suppressMiniClickRef.current = false;
      }, 60);
    }
    if (e.currentTarget.hasPointerCapture(drag.pointerId)) {
      e.currentTarget.releasePointerCapture(drag.pointerId);
    }
    miniDragRef.current = null;
  };

  const handleMiniExpandClick = () => {
    if (suppressMiniClickRef.current) return;
    onExpand();
  };

  if (isMinimized) {
    if (isVideoMode) {
      // Draggable Floating Corner PiP Video Card (bottom-right above composer, never blocks top header)
      return (
        <div
          ref={miniCardRef}
          onPointerDown={handleMiniPointerDown}
          onPointerMove={handleMiniPointerMove}
          onPointerUp={handleMiniPointerUp}
          onPointerCancel={handleMiniPointerUp}
          style={{
            transform: `translate3d(${miniPos.x}px, ${miniPos.y}px, 0)`,
          }}
          className="fixed bottom-20 right-3 z-40 w-32 sm:w-40 aspect-[3/4] rounded-2xl overflow-hidden shadow-2xl ring-2 ring-[#25d366]/70 bg-[#161717] touch-none select-none cursor-grab active:cursor-grabbing animate-fade-in"
        >
          <button
            type="button"
            onClick={handleMiniExpandClick}
            aria-label="Aramayı büyüt"
            className="block w-full h-full text-left focus:outline-none"
          >
            <VideoTile
              stream={remoteStream}
              muted
              showVideo
              fallbackName={peerName}
              fallbackPhoto={peerPhoto}
              compact
              className="w-full h-full"
            />
          </button>

          {/* Top name + timer pill */}
          <div className="pointer-events-none absolute top-0 inset-x-0 p-2 bg-gradient-to-b from-black/80 to-transparent">
            <p className="text-[11px] font-semibold text-white truncate">
              {peerName}
            </p>
            <p className="text-[10px] font-mono text-[#25d366]">
              {statusDisplay}
            </p>
          </div>

          {/* Mini Bottom Action Strip */}
          <div className="absolute bottom-2 inset-x-2 flex items-center justify-between gap-1">
            <button
              type="button"
              data-mini-control="true"
              onClick={toggleMute}
              aria-label={isMuted ? "Mikrofonu aç" : "Mikrofonu kapat"}
              className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center backdrop-blur-md transition-colors ${
                isMuted
                  ? "bg-white text-[#0d1111]"
                  : "bg-black/60 text-white hover:bg-black/80"
              }`}
            >
              {isMuted ? (
                <MicOff className="w-3.5 h-3.5" />
              ) : (
                <Mic className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              data-mini-control="true"
              onClick={onExpand}
              aria-label="Tam ekrana dön"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-md"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              data-mini-control="true"
              onClick={() => void endCall()}
              aria-label="Aramayı sonlandır"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-md"
            >
              <PhoneOff className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      );
    }

    // Draggable Compact Floating Emerald Audio Pill (bottom-right above composer, never blocks top header)
    return (
      <div
        ref={miniCardRef}
        onPointerDown={handleMiniPointerDown}
        onPointerMove={handleMiniPointerMove}
        onPointerUp={handleMiniPointerUp}
        onPointerCancel={handleMiniPointerUp}
        style={{
          transform: `translate3d(${miniPos.x}px, ${miniPos.y}px, 0)`,
        }}
        className="fixed bottom-20 right-3 z-40 max-w-[calc(100vw-1.5rem)] rounded-full bg-[#103529]/95 border border-[#1f5c47] backdrop-blur-xl shadow-2xl px-3 py-1.5 flex items-center gap-2 touch-none select-none cursor-grab active:cursor-grabbing animate-fade-in"
      >
        <button
          type="button"
          onClick={handleMiniExpandClick}
          className="flex items-center gap-2 min-w-0 text-left focus:outline-none"
        >
          <span className="w-2 h-2 rounded-full bg-[#25d366] animate-pulse shrink-0" />
          <div className="min-w-0 max-w-[110px] sm:max-w-[140px]">
            <p className="text-xs font-semibold text-[#e9edef] truncate leading-tight">
              {peerName}
            </p>
            <p className="text-[10px] font-mono text-[#25d366] truncate leading-tight">
              {statusDisplay}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-mini-control="true"
            onClick={toggleMute}
            aria-label={isMuted ? "Mikrofonu aç" : "Mikrofonu kapat"}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
              isMuted
                ? "bg-white text-[#0d1111]"
                : "bg-[#144d37] hover:bg-[#195f44] text-[#e9edef]"
            }`}
          >
            {isMuted ? (
              <MicOff className="w-3.5 h-3.5" />
            ) : (
              <Mic className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            data-mini-control="true"
            onClick={onExpand}
            aria-label="Aramayı büyüt"
            title="Arama ekranını aç"
            className="w-7 h-7 rounded-full bg-[#144d37] hover:bg-[#195f44] text-[#e9edef] flex items-center justify-center transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-mini-control="true"
            onClick={() => void endCall()}
            aria-label="Aramayı sonlandır"
            title="Aramayı sonlandır"
            className="w-7 h-7 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center transition-colors"
          >
            <PhoneOff className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // ==================== FULL-SCREEN MODE ====================
  const handlePipPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      originX: pipPos.x,
      originY: pipPos.y,
    };
  };

  const handlePipPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    setPipPos({
      x: Math.max(-240, Math.min(20, dragStartRef.current.originX + dx)),
      y: Math.max(-20, Math.min(360, dragStartRef.current.originY + dy)),
    });
  };

  const handlePipPointerUp = () => {
    dragStartRef.current = null;
  };

  return (
    <div className="fixed inset-0 z-[75] flex flex-col bg-[#0d1111] text-[#e9edef] animate-fade-in">
      {/* Main Remote Stage */}
      <div className="relative flex-1 overflow-hidden">
        <VideoTile
          stream={remoteStream}
          muted
          showVideo={isVideoMode}
          showAudioWave={isLiveConnected || activeCall.status === "ringing"}
          fallbackName={peerName}
          fallbackPhoto={peerPhoto}
          className="w-full h-full bg-[radial-gradient(ellipse_at_center,_rgba(37,211,102,0.12),_#0d1111_70%)]"
        />

        {/* Top Status Bar + Minimize Button */}
        <div className="absolute top-0 inset-x-0 p-4 sm:p-6 safe-top bg-gradient-to-b from-black/75 to-transparent flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-[#25d366] font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                Şifreli WebRTC {isVideoMode ? "Görüntülü" : "Sesli"} Arama
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold mt-0.5 text-white truncate">
              {peerName}
            </h2>
            <p className="text-xs sm:text-sm text-[#aebac1] flex items-center gap-2 mt-0.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  isLiveConnected
                    ? "bg-[#25d366]"
                    : activeCall.status === "reconnecting"
                      ? "bg-amber-400 animate-pulse"
                      : "bg-[#53bdeb] animate-pulse"
                }`}
              />
              <span className="font-mono">{statusDisplay}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onMinimize}
            aria-label="Küçült"
            title="Aramayı küçült ve sohbete dön"
            className="px-3 py-2 rounded-full bg-black/50 hover:bg-black/75 border border-white/15 backdrop-blur-md text-xs font-medium text-[#e9edef] flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <Minimize2 className="w-4 h-4" />
            <span>Küçült</span>
          </button>
        </div>

        {/* Media warning or Audio Output info toast */}
        {audioOutputHint || mediaWarning ? (
          <div className="absolute top-24 left-1/2 -translate-x-1/2 max-w-[90vw] px-3.5 py-1.5 rounded-full bg-[#161717]/90 border border-[#2f3232] text-[#e9edef] text-xs text-center backdrop-blur-md shadow-lg">
            {audioOutputHint || mediaWarning}
          </div>
        ) : null}

        {/* Draggable Local Self Preview (PiP) */}
        {isVideoMode ? (
          <div
            onPointerDown={handlePipPointerDown}
            onPointerMove={handlePipPointerMove}
            onPointerUp={handlePipPointerUp}
            style={{
              transform: `translate3d(${pipPos.x}px, ${pipPos.y}px, 0)`,
            }}
            className="absolute top-20 right-4 w-28 sm:w-36 aspect-[3/4] rounded-2xl overflow-hidden shadow-2xl ring-2 ring-white/20 cursor-grab active:cursor-grabbing touch-none"
          >
            <VideoTile
              stream={localStream}
              muted
              mirrored={facingMode === "user"}
              showVideo={!isCameraOff}
              fallbackName={currentUser?.displayName ?? "Sen"}
              fallbackPhoto={currentUser?.photoURL}
              label="Sen"
              compact
              className="w-full h-full"
            />
          </div>
        ) : null}
      </div>

      {/* Bottom Controls Dock */}
      <div className="relative px-4 py-5 pb-8 safe-bottom bg-[#161717] border-t border-[#262727]">
        {/* Audio Output Selector Popover (when > 2 devices & setSinkId supported) */}
        {audioMenuOpen && audioOutputs.length > 0 ? (
          <>
            <div
              className="fixed inset-0 z-10"
              onClick={() => setAudioMenuOpen(false)}
            />
            <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-20 w-72 py-2 rounded-2xl bg-[#222525] border border-[#323636] shadow-2xl animate-fade-in">
              <p className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8696a0]">
                Ses Çıkışı Seç
              </p>
              <div className="max-h-56 overflow-y-auto">
                {audioOutputs.map((device) => {
                  const active = device.deviceId === selectedAudioOutputId;
                  return (
                    <button
                      key={device.deviceId}
                      type="button"
                      onClick={() => {
                        setAudioOutput(device.deviceId);
                        setAudioMenuOpen(false);
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs text-[#e9edef] hover:bg-[#2a2c2c] flex items-center justify-between gap-2"
                    >
                      <span className="truncate">{device.label}</span>
                      {active ? (
                        <Check className="w-4 h-4 text-[#25d366] shrink-0" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        ) : null}

        <div className="max-w-md mx-auto flex items-center justify-around gap-2">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? "Mikrofonu Aç" : "Mikrofonu Kapat"}
            title={isMuted ? "Mikrofonu Aç" : "Mikrofonu Kapat"}
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center transition-colors ${
              isMuted
                ? "bg-white text-[#0d1111]"
                : "bg-[#222525] hover:bg-[#2a2c2c] text-[#e9edef]"
            }`}
          >
            {isMuted ? (
              <MicOff className="w-5 h-5" />
            ) : (
              <Mic className="w-5 h-5" />
            )}
          </button>

          {isVideoMode ? (
            <>
              <button
                type="button"
                onClick={toggleCamera}
                aria-label={isCameraOff ? "Kamerayı Aç" : "Kamerayı Kapat"}
                title={isCameraOff ? "Kamerayı Aç" : "Kamerayı Kapat"}
                className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center transition-colors ${
                  isCameraOff
                    ? "bg-white text-[#0d1111]"
                    : "bg-[#222525] hover:bg-[#2a2c2c] text-[#e9edef]"
                }`}
              >
                {isCameraOff ? (
                  <VideoOff className="w-5 h-5" />
                ) : (
                  <Video className="w-5 h-5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => void switchCamera()}
                aria-label="Kamerayı Değiştir"
                title="Ön / Arka Kamera"
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#222525] hover:bg-[#2a2c2c] text-[#e9edef] flex items-center justify-center transition-colors"
              >
                <RefreshCw className="w-5 h-5" />
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={handleSpeakerClick}
            aria-label="Hoparlör veya ahize seç"
            title={
              selectedOutput
                ? `Ses Çıkışı: ${selectedOutput.label}`
                : isSpeakerOn
                  ? "Hoparlör"
                  : "Ahize (Düşük Ses)"
            }
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center transition-colors ${
              audioMenuOpen || !isSpeakerOn
                ? "bg-white text-[#0d1111]"
                : "bg-[#222525] hover:bg-[#2a2c2c] text-[#e9edef]"
            }`}
          >
            {isHeadphoneSelected ? (
              <Headphones className="w-5 h-5" />
            ) : isSpeakerOn ? (
              <Volume2 className="w-5 h-5" />
            ) : (
              <Phone className="w-5 h-5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void endCall()}
            aria-label="Aramayı Sonlandır"
            title="Aramayı Sonlandır"
            className="w-14 h-14 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-lg shadow-rose-500/30 transition-transform active:scale-95"
          >
            <PhoneOff className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  );
}
