"use client";

import React, { useEffect, useState } from "react";
import {
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Video,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Header } from "@/components/layout/Header";
import { Avatar } from "@/components/ui/Avatar";
import { useApp } from "@/context/AppContext";
import { useCall } from "@/context/CallProvider";
import {
  simulateIncomingDemoCall,
  subscribeCallHistory,
} from "@/services/callService";
import { formatDuration, formatRelativeTime } from "@/lib/formatTime";
import { isDemoMode } from "@/lib/firebase";
import type { CallHistoryItem } from "@/types/chat";

export default function CallsPage() {
  const { user } = useApp();
  const webrtc = useCall();
  const [history, setHistory] = useState<CallHistoryItem[]>([]);

  useEffect(() => {
    if (!user?.uid) return;
    return subscribeCallHistory(user.uid, setHistory);
  }, [user?.uid]);

  return (
    <AppShell>
      <Header
        title="Aramalar"
        subtitle="Sesli ve görüntülü arama geçmişi"
        right={
          isDemoMode && user ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void simulateIncomingDemoCall(user.uid, user.displayName, "audio")
                }
                className="px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-medium text-indigo-300 flex items-center gap-1"
              >
                <Sparkles className="w-3 h-3" />
                <span>Gelen Sesli</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void simulateIncomingDemoCall(user.uid, user.displayName, "video")
                }
                className="px-2.5 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-[11px] font-medium text-indigo-300 flex items-center gap-1"
              >
                <Video className="w-3 h-3" />
                <span>Gelen Görüntülü</span>
              </button>
            </div>
          ) : undefined
        }
      />

      <div className="flex-1 overflow-y-auto pb-24 md:pb-8">
        <div className="max-w-2xl mx-auto p-4 space-y-2">
          {history.length === 0 ? (
            <div className="py-20 text-center space-y-3">
              <div className="mx-auto w-14 h-14 rounded-3xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-500">
                <Phone className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-zinc-300">
                Henüz arama kaydı yok
              </p>
              <p className="text-xs text-zinc-500 max-w-xs mx-auto">
                Herhangi bir birebir sohbet ekranının üst barından sesli veya görüntülü WebRTC araması başlatabilirsiniz.
              </p>
            </div>
          ) : (
            history.map((item) => {
              const isMissed =
                item.status === "missed" ||
                item.status === "rejected" ||
                item.status === "busy";

              return (
                <div
                  key={item.id}
                  className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-zinc-900/60 border border-zinc-800/70 hover:bg-zinc-900 transition-colors"
                >
                  <Avatar
                    src={item.peerPhotoURL}
                    name={item.peerName}
                    size="md"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-semibold truncate ${
                        isMissed ? "text-rose-400" : "text-zinc-100"
                      }`}
                    >
                      {item.peerName}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-zinc-400 mt-0.5">
                      {isMissed ? (
                        <PhoneMissed className="w-3.5 h-3.5 text-rose-400" />
                      ) : item.direction === "outgoing" ? (
                        <PhoneOutgoing className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <PhoneIncoming className="w-3.5 h-3.5 text-sky-400" />
                      )}
                      <span>
                        {item.mode === "video" ? "Görüntülü" : "Sesli"}
                        {item.status === "completed"
                          ? ` • ${formatDuration(item.durationSec)}`
                          : item.status === "missed"
                            ? " • Cevapsız"
                            : item.status === "rejected"
                              ? " • Reddedildi"
                              : " • Meşgul"}
                      </span>
                      <span>•</span>
                      <span>{formatRelativeTime(item.createdAt)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void webrtc.startCall({
                          chatId: item.chatId,
                          peer: {
                            uid: item.peerId,
                            displayName: item.peerName,
                            photoURL: item.peerPhotoURL ?? "",
                          },
                          mode: "audio",
                        })
                      }
                      aria-label="Sesli Ara"
                      className="p-2.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-200 transition-colors"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void webrtc.startCall({
                          chatId: item.chatId,
                          peer: {
                            uid: item.peerId,
                            displayName: item.peerName,
                            photoURL: item.peerPhotoURL ?? "",
                          },
                          mode: "video",
                        })
                      }
                      aria-label="Görüntülü Ara"
                      className="p-2.5 rounded-full bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 transition-colors"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </AppShell>
  );
}
