"use client";

import React from "react";
import { Phone, PhoneOff, Video, Clock } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import type { CallSession } from "@/types/chat";

interface IncomingCallModalProps {
  call: CallSession | null;
  onAccept: () => void;
  onReject: () => void;
  onBusy: () => void;
}

export function IncomingCallModal({
  call,
  onAccept,
  onReject,
  onBusy,
}: IncomingCallModalProps) {
  if (!call) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-fade-in">
      <div className="w-full max-w-sm rounded-3xl bg-gradient-to-b from-zinc-900 to-zinc-950 border border-zinc-800 shadow-2xl p-6 text-center space-y-6 animate-sheet-up">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs font-medium">
          {call.mode === "video" ? (
            <Video className="w-3.5 h-3.5" />
          ) : (
            <Phone className="w-3.5 h-3.5" />
          )}
          <span>
            Gelen {call.mode === "video" ? "Görüntülü" : "Sesli"} Arama
          </span>
        </div>

        <div className="flex flex-col items-center gap-3">
          <div className="relative">
            <span className="absolute inset-0 rounded-full bg-emerald-500/30 animate-call-ring" />
            <Avatar
              src={call.callerPhotoURL}
              name={call.callerName}
              size="2xl"
            />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">{call.callerName}</h2>
            <p className="text-sm text-zinc-400 mt-0.5">Anlık üzerinden arıyor...</p>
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
            <span className="text-xs text-zinc-400">Reddet</span>
          </button>

          <button
            type="button"
            onClick={onBusy}
            className="flex flex-col items-center gap-1.5 group"
          >
            <span className="w-12 h-12 rounded-full bg-zinc-800 group-hover:bg-zinc-700 text-amber-400 flex items-center justify-center border border-zinc-700 transition-transform active:scale-95">
              <Clock className="w-5 h-5" />
            </span>
            <span className="text-xs text-zinc-400">Meşgul</span>
          </button>

          <button
            type="button"
            onClick={onAccept}
            className="flex flex-col items-center gap-1.5 group"
          >
            <span className="w-14 h-14 rounded-full bg-emerald-500 group-hover:bg-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25 transition-transform active:scale-95">
              {call.mode === "video" ? (
                <Video className="w-6 h-6" />
              ) : (
                <Phone className="w-6 h-6" />
              )}
            </span>
            <span className="text-xs text-zinc-400">Kabul Et</span>
          </button>
        </div>
      </div>
    </div>
  );
}
