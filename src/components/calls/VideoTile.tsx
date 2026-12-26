"use client";

import React, { useEffect, useRef } from "react";
import { Avatar } from "@/components/ui/Avatar";

interface VideoTileProps {
  stream: MediaStream | null;
  muted?: boolean;
  mirrored?: boolean;
  showVideo: boolean;
  fallbackName: string;
  fallbackPhoto?: string;
  label?: string;
  className?: string;
  compact?: boolean;
  showAudioWave?: boolean;
}

export function VideoTile({
  stream,
  muted = false,
  mirrored = false,
  showVideo,
  fallbackName,
  fallbackPhoto,
  label,
  className = "",
  compact = false,
  showAudioWave = false,
}: VideoTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hasLiveVideoTrack = Boolean(
    showVideo &&
      stream &&
      stream
        .getVideoTracks()
        .some((t) => t.enabled && t.readyState === "live")
  );

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (stream) {
      el.srcObject = stream;
      void el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [stream, hasLiveVideoTrack]);

  return (
    <div
      className={`relative overflow-hidden bg-[#161717] flex items-center justify-center ${className}`}
    >
      {hasLiveVideoTrack ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={muted}
          className={`w-full h-full object-cover ${mirrored ? "-scale-x-100" : ""}`}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-4 p-4 text-center">
          <div className="relative">
            {!compact ? (
              <span className="absolute inset-0 rounded-full bg-[#25d366]/25 animate-call-ring" />
            ) : null}
            <Avatar
              src={fallbackPhoto}
              name={fallbackName}
              size={compact ? "md" : "2xl"}
            />
          </div>

          {!compact ? (
            <div className="space-y-2.5">
              <p className="text-base font-semibold text-[#e9edef]">
                {fallbackName}
              </p>
              {showAudioWave ? (
                <div
                  aria-label="Ses dalgası"
                  className="flex items-end justify-center gap-1 h-6"
                >
                  <span className="w-1 rounded-full bg-[#25d366] animate-pulse h-2.5 [animation-delay:0ms]" />
                  <span className="w-1 rounded-full bg-[#25d366] animate-pulse h-5 [animation-delay:140ms]" />
                  <span className="w-1 rounded-full bg-[#25d366] animate-pulse h-6 [animation-delay:280ms]" />
                  <span className="w-1 rounded-full bg-[#25d366] animate-pulse h-4 [animation-delay:420ms]" />
                  <span className="w-1 rounded-full bg-[#25d366] animate-pulse h-2.5 [animation-delay:560ms]" />
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      )}

      {/* Hidden audio element when audio-only remote stream arrives */}
      {!hasLiveVideoTrack && stream && !muted ? (
        <audio
          autoPlay
          ref={(el) => {
            if (el && el.srcObject !== stream) {
              el.srcObject = stream;
              void el.play().catch(() => {});
            }
          }}
        />
      ) : null}

      {label ? (
        <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-sm text-[11px] font-medium text-white">
          {label}
        </span>
      ) : null}
    </div>
  );
}
