"use client";

import React from "react";
import { Copy, Eye, Reply, Trash2 } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Avatar } from "@/components/ui/Avatar";
import { formatMessageTime } from "@/lib/formatTime";
import type { ChatMessage, UserProfile } from "@/types/chat";

const QUICK_EMOJIS = ["❤️", "😂", "🔥", "👍", "😮", "👏", "😢"];

interface ChatMessageMenuProps {
  message: ChatMessage | null;
  currentUid: string;
  isGroup: boolean;
  usersMap: Record<string, UserProfile>;
  onClose: () => void;
  onReact: (emoji: string) => void;
  onReply: (message: ChatMessage) => void;
  onCopy: (text: string) => void;
  onDeleteForMe: (messageId: string) => void;
  onDeleteForEveryone: (messageId: string) => void;
}

export function ChatMessageMenu({
  message,
  currentUid,
  isGroup,
  usersMap,
  onClose,
  onReact,
  onReply,
  onCopy,
  onDeleteForMe,
  onDeleteForEveryone,
}: ChatMessageMenuProps) {
  if (!message) return null;

  const isOwn = message.senderId === currentUid;
  const readers = Object.entries(message.readBy ?? {}).filter(
    ([uid]) => uid !== message.senderId
  );

  return (
    <BottomSheet open={Boolean(message)} onClose={onClose} title="Mesaj Seçenekleri">
      <div className="p-4 space-y-4">
        {/* Quick Emoji Bar */}
        {!message.deletedForEveryone ? (
          <div className="flex items-center justify-between gap-1 p-2 rounded-2xl bg-zinc-950 border border-zinc-800">
            {QUICK_EMOJIS.map((emoji) => {
              const active = message.reactions?.[emoji]?.includes(currentUid);
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onReact(emoji);
                    onClose();
                  }}
                  className={`w-10 h-10 rounded-xl text-xl flex items-center justify-center transition-transform active:scale-90 ${
                    active ? "bg-indigo-500/25 ring-1 ring-indigo-500/60" : "hover:bg-zinc-800"
                  }`}
                >
                  {emoji}
                </button>
              );
            })}
          </div>
        ) : null}

        {/* Action List */}
        <div className="space-y-1">
          {!message.deletedForEveryone ? (
            <button
              type="button"
              onClick={() => {
                onReply(message);
                onClose();
              }}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl hover:bg-zinc-800 text-sm text-zinc-100 transition-colors"
            >
              <Reply className="w-4 h-4 text-indigo-400" />
              <span>Yanıtla</span>
            </button>
          ) : null}

          {message.text && !message.deletedForEveryone ? (
            <button
              type="button"
              onClick={() => {
                onCopy(message.text!);
                onClose();
              }}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl hover:bg-zinc-800 text-sm text-zinc-100 transition-colors"
            >
              <Copy className="w-4 h-4 text-sky-400" />
              <span>Metni Kopyala</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => {
              onDeleteForMe(message.id);
              onClose();
            }}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl hover:bg-zinc-800 text-sm text-amber-300 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>Benden Sil</span>
          </button>

          {isOwn && !message.deletedForEveryone ? (
            <button
              type="button"
              onClick={() => {
                onDeleteForEveryone(message.id);
                onClose();
              }}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl hover:bg-rose-500/15 text-sm text-rose-400 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>Herkesten Sil</span>
            </button>
          ) : null}
        </div>

        {/* Read receipts list (especially helpful in group chats) */}
        {isGroup || readers.length > 0 ? (
          <div className="pt-2 border-t border-zinc-800 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400 px-1">
              <Eye className="w-3.5 h-3.5" />
              <span>Okuyanlar ({readers.length})</span>
            </div>
            {readers.length === 0 ? (
              <p className="text-xs text-zinc-500 px-1">Henüz kimse okumadı.</p>
            ) : (
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {readers.map(([uid, ts]) => {
                  const u = usersMap[uid];
                  return (
                    <div
                      key={uid}
                      className="flex items-center justify-between px-2 py-1.5 rounded-xl bg-zinc-950/70"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar
                          src={u?.photoURL}
                          name={u?.displayName ?? "Üye"}
                          size="xs"
                        />
                        <span className="text-xs text-zinc-200 truncate">
                          {u?.displayName ?? uid}
                        </span>
                      </div>
                      <span className="text-[11px] text-zinc-500">
                        {formatMessageTime(ts)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </BottomSheet>
  );
}
