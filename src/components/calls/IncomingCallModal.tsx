"use client";

import React, { useEffect } from "react";
import { Clock, Phone, PhoneOff, Video } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import type { IncomingCallPayload } from "@/types/chat";

interface IncomingCallModalProps {
  call: IncomingCallPayload | null;
  onAccept: () => void;
  onReject: () => void;
  onBusy: () => void;
}

function playGentleRingPulse(ctx: AudioContext): void {
  try {
    const now = ctx.currentTime;
    const notes = [523.25, 659.25]; // soft C5 + E5 chime

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.14);

      gain.gain.setValueAtTime(0.0001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.055, now + i * 0.14 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.42);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.45);
    });
  } catch {
    // ignore autoplay restriction
  }
}

export function IncomingCallModal({
  call,
  onAccept,
  onReject,
  onBusy,
}: IncomingCallModalProps) {
  // Subtle Web Audio API ringtone while incoming modal is open
  useEffect(() => {
    if (!call || typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      playGentleRingPulse(ctx);
    } catch {
      return;
    }

    const intervalId = window.setInterval(() => {
      if (ctx && ctx.state === "running") {
        playGentleRingPulse(ctx);
      }
    }, 2200);

    return () => {
      window.clearInterval(intervalId);
      if (ctx) {
        void ctx.close().catch(() => {});
      }
    };
  }, [call]);

  if (!call) return null;

  const isVideo = call.type === "video";

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm rounded-3xl bg-[#161717] border border-[#262727] shadow-2xl p-6 text-center space-y-6 animate-sheet-up">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#103529] border border-[#1f5c47] text-[#25d366] text-xs font-semibold">
          {isVideo ? (
            <Video className="w-3.5 h-3.5" />
          ) : (
            <Phone className="w-3.5 h-3.5" />
          )}
          <span>
            {isVideo ? "Gelen Görüntülü Arama" : "Gelen Sesli Arama"}
          </span>
        </div>

        <div className="flex flex-col items-center gap-3">
          <div className="relative">
            <span className="absolute inset-0 rounded-full bg-[#25d366]/30 animate-call-ring" />
            <Avatar
              src={call.callerAvatar}
              name={call.callerName}
              size="2xl"
            />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#e9edef]">
              {call.callerName}
            </h2>
            <p className="text-sm text-[#8696a0] mt-0.5">
              Anlık üzerinden arıyor...
            </p>
          </div>
        </div>

        <div className="flex items-center justify-center gap-5 pt-2">
          <button
            type="button"
            onClick={onReject}
            className="flex flex-col items-center gap-1.5 group"
          >
            <span className="w-14 h-14 rounded-full bg-rose-500 group-hover:bg-rose-600 text-white flex items-center justify-center shadow-lg shadow-rose-500/25 transition-transform active:scale-95">
              <PhoneOff className="w-6 h-6" />
            </span>
            <span className="text-xs text-[#aebac1]">Reddet</span>
          </button>

          <button
            type="button"
            onClick={onBusy}
            className="flex flex-col items-center gap-1.5 group"
          >
            <span className="w-12 h-12 rounded-full bg-[#222525] group-hover:bg-[#2a2c2c] text-amber-400 flex items-center justify-center border border-[#323535] transition-transform active:scale-95">
              <Clock className="w-5 h-5" />
            </span>
            <span className="text-xs text-[#aebac1]">Meşgul</span>
          </button>

          <button
            type="button"
            onClick={onAccept}
            className="flex flex-col items-center gap-1.5 group"
          >
            <span className="w-14 h-14 rounded-full bg-[#25d366] group-hover:bg-[#20bd5a] text-[#111b21] flex items-center justify-center shadow-lg shadow-[#25d366]/30 transition-transform active:scale-95">
              {isVideo ? (
                <Video className="w-6 h-6" />
              ) : (
                <Phone className="w-6 h-6" />
              )}
            </span>
            <span className="text-xs text-[#aebac1]">Kabul Et</span>
          </button>
        </div>
      </div>
    </div>
  );
}
