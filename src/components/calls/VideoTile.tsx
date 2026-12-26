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
}: VideoTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hasLiveVideoTrack = Boolean(
    showVideo && stream && stream.getVideoTracks().some((t) => t.enabled && t.readyState === "live")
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
      className={`relative overflow-hidden bg-zinc-900 flex items-center justify-center ${className}`}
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
        <div className="flex flex-col items-center justify-center gap-3 p-4 text-center">
          <div className="relative">
            {!compact ? (
              <span className="absolute inset-0 rounded-full bg-indigo-500/25 animate-call-ring" />
            ) : null}
            <Avatar
              src={fallbackPhoto}
              name={fallbackName}
              size={compact ? "md" : "2xl"}
            />
          </div>
          {!compact ? (
            <p className="text-sm font-medium text-zinc-300">{fallbackName}</p>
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
        <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/55 backdrop-blur-sm text-[11px] font-medium text-white">
          {label}
        </span>
      ) : null}
    </div>
  );
}
