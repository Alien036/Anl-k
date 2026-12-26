"use client";

import React, { useRef, useState } from "react";
import {
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  ShieldCheck,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from "lucide-react";
import { VideoTile } from "@/components/calls/VideoTile";
import { formatDuration } from "@/lib/formatTime";
import type { UseWebRTCReturn } from "@/lib/hooks/useWebRTC";
import type { UserProfile } from "@/types/chat";

interface ActiveCallOverlayProps {
  webrtc: UseWebRTCReturn;
  currentUser: UserProfile | null;
}

export function ActiveCallOverlay({
  webrtc,
  currentUser,
}: ActiveCallOverlayProps) {
  const {
    activeCall,
    localStream,
    remoteStream,
    isMuted,
    isCameraOff,
    isSpeakerOn,
    facingMode,
    durationSec,
    connectionLabel,
    mediaWarning,
    endCall,
    toggleMute,
    toggleCamera,
    switchCamera,
    toggleSpeaker,
  } = webrtc;

  const [pipPos, setPipPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    originX: number;
    originY: number;
  } | null>(null);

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
          muted={!isSpeakerOn}
          showVideo={isVideoMode}
          showAudioWave={isLiveConnected || activeCall.status === "ringing"}
          fallbackName={peerName}
          fallbackPhoto={peerPhoto}
          className="w-full h-full bg-[radial-gradient(ellipse_at_center,_rgba(37,211,102,0.12),_#0d1111_70%)]"
        />

        {/* Top Status Bar */}
        <div className="absolute top-0 inset-x-0 p-4 sm:p-6 safe-top bg-gradient-to-b from-black/75 to-transparent flex items-start justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-xs text-[#25d366] font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Şifreli WebRTC {isVideoMode ? "Görüntülü" : "Sesli"} Arama</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold mt-0.5 text-white">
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
              <span className="font-mono">
                {isLiveConnected ? formatDuration(durationSec) : connectionLabel}
              </span>
            </p>
          </div>
        </div>

        {/* Media warning pill */}
        {mediaWarning ? (
          <div className="absolute top-24 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-amber-500/20 border border-amber-500/35 text-amber-200 text-xs whitespace-nowrap backdrop-blur-md">
            {mediaWarning}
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
      <div className="px-4 py-5 pb-8 safe-bottom bg-[#161717] border-t border-[#262727]">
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
            onClick={toggleSpeaker}
            aria-label={isSpeakerOn ? "Hoparlörü Kapat" : "Hoparlörü Aç"}
            title={isSpeakerOn ? "Hoparlör Açık" : "Hoparlör Kapalı"}
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center transition-colors ${
              !isSpeakerOn
                ? "bg-white text-[#0d1111]"
                : "bg-[#222525] hover:bg-[#2a2c2c] text-[#e9edef]"
            }`}
          >
            {isSpeakerOn ? (
              <Volume2 className="w-5 h-5" />
            ) : (
              <VolumeX className="w-5 h-5" />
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
