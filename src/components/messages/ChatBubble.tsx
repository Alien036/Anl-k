"use client";

import React, { memo, useState } from "react";
import {
  Check,
  CheckCheck,
  ChevronDown,
  Phone,
  PhoneMissed,
  Play,
  SmilePlus,
  Video,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import {
  formatFileSize,
  optimizeCloudinaryUrl,
  optimizeCloudinaryVideoUrl,
} from "@/lib/cloudinary";
import { formatDuration, formatMessageTime } from "@/lib/formatTime";
import type { ThemePreset } from "@/lib/themes";
import type { ChatMessage, MediaAttachment, UserProfile } from "@/types/chat";

const QUICK_HOVER_EMOJIS = ["❤️", "😂", "😮", "😢", "🙏", "👍"];

interface ProgressivePhotoProps {
  item: MediaAttachment;
  onClick: () => void;
}

function ProgressivePhoto({ item, onClick }: ProgressivePhotoProps) {
  const [loaded, setLoaded] = useState(false);

  return (
    <button
      type="button"
      onClick={onClick}
      className="relative block w-full overflow-hidden rounded-lg bg-[#0d1111]/60 group/photo focus:outline-none"
    >
      {item.thumbDataUrl && !loaded ? (
        <img
          src={item.thumbDataUrl}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover scale-110 blur-lg transition-opacity"
        />
      ) : null}
      <img
        src={optimizeCloudinaryUrl(item.url, { width: 900 })}
        alt={item.caption || "Fotoğraf"}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        className={`w-full max-h-72 object-cover transition-all duration-300 group-hover/photo:scale-[1.015] ${
          loaded ? "opacity-100 blur-0" : "opacity-0"
        }`}
      />
    </button>
  );
}

function VideoAttachmentCard({ item }: { item: MediaAttachment }) {
  const [playing, setPlaying] = useState(false);
  const poster = item.thumbnailUrl || item.thumbDataUrl;
  const optimizedVideoSrc = optimizeCloudinaryVideoUrl(item.url);

  if (playing) {
    return (
      <div className="relative w-full min-w-[240px] max-w-[340px] overflow-hidden rounded-lg bg-black">
        <video
          src={optimizedVideoSrc}
          poster={poster}
          controls
          autoPlay
          playsInline
          preload="metadata"
          className="w-full max-h-80 rounded-lg bg-black"
        />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setPlaying(true)}
      className="relative block w-full min-w-[230px] max-w-[340px] aspect-video overflow-hidden rounded-lg bg-[#0d1111] group/vid focus:outline-none"
    >
      {poster ? (
        <img
          src={poster}
          alt={item.caption || "Video önizleme"}
          loading="lazy"
          className="w-full h-full object-cover transition-transform duration-300 group-hover/vid:scale-[1.02]"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-[#161717]" />
      )}
      <div className="absolute inset-0 bg-black/35 group-hover/vid:bg-black/25 transition-colors flex items-center justify-center">
        <span className="w-12 h-12 rounded-full bg-[#25d366]/95 text-[#111b21] flex items-center justify-center shadow-xl transition-transform group-hover/vid:scale-105">
          <Play className="w-5 h-5 fill-current translate-x-[1px]" />
        </span>
      </div>
      <div className="absolute bottom-2 left-2 flex items-center gap-1.5">
        {typeof item.durationSec === "number" && item.durationSec > 0 ? (
          <span className="px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-sm text-[10.5px] font-mono text-white">
            {formatDuration(item.durationSec)}
          </span>
        ) : null}
        {(item.sizeBytes || item.size) ? (
          <span className="px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-sm text-[10.5px] text-zinc-200">
            {formatFileSize(item.sizeBytes || item.size)}
          </span>
        ) : null}
      </div>
    </button>
  );
}

function renderHighlightedText(text: string, query?: string): React.ReactNode {
  const clean = query?.trim();
  if (!clean) return text;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  return parts.map((part, i) =>
    part.toLowerCase() === clean.toLowerCase() ? (
      <mark
        key={i}
        className="bg-[#25d366]/35 text-[#e9edef] rounded px-0.5"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

interface ChatBubbleProps {
  message: ChatMessage;
  isOwn: boolean;
  isGroup: boolean;
  isFirstInBlock: boolean;
  isLastInBlock: boolean;
  sender?: UserProfile;
  theme: ThemePreset;
  currentUid: string;
  participantCount: number;
  highlightQuery?: string;
  isActiveSearchMatch?: boolean;
  onOpenMenu: (message: ChatMessage) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onOpenMedia: (mediaId: string) => void;
}

export const ChatBubble = memo(function ChatBubble({
  message,
  isOwn,
  isGroup,
  isFirstInBlock,
  isLastInBlock,
  sender,
  theme,
  currentUid,
  participantCount,
  highlightQuery,
  isActiveSearchMatch,
  onOpenMenu,
  onToggleReaction,
  onOpenMedia,
}: ChatBubbleProps) {
  const [quickPickerOpen, setQuickPickerOpen] = useState(false);

  // System message
  if (message.type === "system") {
    return (
      <div className="flex justify-center my-2 px-4">
        <span className="px-3 py-1 rounded-lg bg-[#161717]/90 border border-[#262727] text-[11px] text-[#8696a0] text-center shadow-sm">
          {message.text}
        </span>
      </div>
    );
  }

  // Call system event
  if (message.type === "call") {
    const isMissed =
      message.callMeta?.status === "missed" ||
      message.callMeta?.status === "rejected" ||
      message.callMeta?.status === "busy";
    const isVideo = message.callMeta?.mode === "video";

    return (
      <div className="flex justify-center my-2 px-4">
        <div
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border text-xs font-medium shadow-sm ${
            isMissed
              ? "bg-rose-500/10 border-rose-500/25 text-rose-300"
              : "bg-[#161717]/95 border-[#262727] text-[#e9edef]"
          }`}
        >
          {isMissed ? (
            <PhoneMissed className="w-3.5 h-3.5" />
          ) : isVideo ? (
            <Video className="w-3.5 h-3.5 text-[#25d366]" />
          ) : (
            <Phone className="w-3.5 h-3.5 text-[#25d366]" />
          )}
          <span>{message.text}</span>
          <span className="text-[10px] text-[#8696a0]">
            {formatMessageTime(message.createdAt)}
          </span>
        </div>
      </div>
    );
  }

  const readOthersCount = Object.keys(message.readBy ?? {}).filter(
    (uid) => uid !== message.senderId
  ).length;
  const isRead =
    isOwn &&
    (isGroup
      ? readOthersCount >= Math.max(1, participantCount - 1)
      : readOthersCount > 0);

  const reactionEntries = Object.entries(message.reactions ?? {}).filter(
    ([, uids]) => uids.length > 0
  );

  // Compact WhatsApp bubble corners (flat top-left/top-right corner on first message with tail)
  const bubbleRadius = isOwn
    ? `${isFirstInBlock ? "rounded-tr-none" : "rounded-tr-lg"} rounded-tl-lg rounded-bl-lg rounded-br-lg`
    : `${isFirstInBlock ? "rounded-tl-none" : "rounded-tl-lg"} rounded-tr-lg rounded-bl-lg rounded-br-lg`;

  return (
    <div
      id={`msg-${message.id}`}
      className={`group relative flex items-end gap-2 px-3 sm:px-6 lg:px-10 ${
        isFirstInBlock ? "mt-2.5" : "mt-[2px]"
      } ${isOwn ? "justify-end" : "justify-start"} ${
        isActiveSearchMatch ? "bg-[#25d366]/10 py-1 -mx-1 rounded-xl" : ""
      }`}
    >
      {/* Group sender avatar */}
      {!isOwn && isGroup ? (
        <div className="w-7 shrink-0">
          {isLastInBlock ? (
            <Avatar
              src={sender?.photoURL}
              name={sender?.displayName ?? "Üye"}
              size="xs"
            />
          ) : null}
        </div>
      ) : null}

      <div
        className={`relative flex flex-col max-w-[84%] sm:max-w-[70%] lg:max-w-[62%] ${
          isOwn ? "items-end" : "items-start"
        }`}
      >
        {/* Inline Hover Quick Reaction Picker */}
        {quickPickerOpen && !message.deletedForEveryone ? (
          <>
            <div
              className="fixed inset-0 z-20"
              onClick={() => setQuickPickerOpen(false)}
            />
            <div
              className={`absolute -top-11 z-30 flex items-center gap-0.5 px-2 py-1 rounded-full bg-[#222525] border border-[#323636] shadow-2xl animate-fade-in ${
                isOwn ? "right-0" : "left-0"
              }`}
            >
              {QUICK_HOVER_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onToggleReaction(message.id, emoji);
                    setQuickPickerOpen(false);
                  }}
                  className="w-8 h-8 rounded-full hover:bg-[#2a2c2c] text-base flex items-center justify-center transition-transform hover:scale-125 active:scale-95"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </>
        ) : null}

        <div className="relative flex items-center gap-1">
          {/* Left-side hover controls for OUTGOING messages */}
          {isOwn && !message.deletedForEveryone ? (
            <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 flex items-center gap-0.5 transition-opacity">
              <button
                type="button"
                onClick={() => setQuickPickerOpen((v) => !v)}
                aria-label="Hızlı tepki"
                title="Tepki ver"
                className="p-1.5 rounded-full text-[#8696a0] hover:text-[#e9edef] hover:bg-[#222525]"
              >
                <SmilePlus className="w-4 h-4" />
              </button>
            </div>
          ) : null}

          {/* Bubble Container with subtle tail on first message */}
          <div
            onDoubleClick={() => onOpenMenu(message)}
            onContextMenu={(e) => {
              e.preventDefault();
              onOpenMenu(message);
            }}
            className={`relative px-2.5 pt-1.5 pb-1.5 shadow-sm ${bubbleRadius} ${
              message.deletedForEveryone
                ? "bg-[#1a1d1d] border border-[#262727] text-[#8696a0] italic"
                : isOwn
                  ? `${theme.outgoingBg} ${theme.outgoingText}`
                  : theme.incomingBg
            }`}
          >
            {/* Top-left SVG bubble tail for incoming first-in-block */}
            {!isOwn && isFirstInBlock && !message.deletedForEveryone ? (
              <svg
                aria-hidden="true"
                viewBox="0 0 8 13"
                width="8"
                height="13"
                className="absolute top-0 -left-[7px] pointer-events-none"
              >
                <path
                  fill={theme.incomingTailHex}
                  d="M1.533 3.568L8 12.193V1H2.812C1.042 1 .474 2.156 1.533 3.568z"
                />
              </svg>
            ) : null}

            {/* Top-right SVG bubble tail for outgoing first-in-block */}
            {isOwn && isFirstInBlock && !message.deletedForEveryone ? (
              <svg
                aria-hidden="true"
                viewBox="0 0 8 13"
                width="8"
                height="13"
                className="absolute top-0 -right-[7px] pointer-events-none"
              >
                <path
                  fill={theme.outgoingTailHex}
                  d="M5.188 1H0v11.193l6.467-8.625C7.526 2.156 6.958 1 5.188 1z"
                />
              </svg>
            ) : null}

            {/* Hover dropdown arrow inside top-right of bubble */}
            <button
              type="button"
              onClick={() => onOpenMenu(message)}
              aria-label="Mesaj menüsü"
              className={`opacity-0 group-hover:opacity-100 focus:opacity-100 absolute top-1 right-1 z-10 w-6 h-6 rounded-full flex items-center justify-center transition-opacity ${
                isOwn
                  ? "bg-[#144d37]/90 text-[#e9edef] hover:bg-black/25"
                  : "bg-[#222525]/90 text-[#aebac1] hover:bg-black/25"
              }`}
            >
              <ChevronDown className="w-4 h-4" />
            </button>

            {/* Group sender name inside bubble (WhatsApp style) */}
            {!isOwn && isGroup && isFirstInBlock ? (
              <p className="text-[12px] font-semibold text-[#25d366] mb-0.5 pr-5">
                {sender?.displayName ?? "Kullanıcı"}
              </p>
            ) : null}

            {/* Reply reference */}
            {message.replyTo && !message.deletedForEveryone ? (
              <div
                className={`mb-1.5 px-2.5 py-1.5 rounded-md border-l-[3px] text-xs ${
                  isOwn
                    ? "bg-black/20 border-[#25d366] text-[#e9edef]"
                    : "bg-[#161717]/80 border-[#25d366] text-[#d1d7db]"
                }`}
              >
                <p className="font-semibold text-[11px] text-[#25d366]">
                  {message.replyTo.senderName}
                </p>
                <p className="truncate opacity-85">{message.replyTo.preview}</p>
              </div>
            ) : null}

            {/* Media attachments */}
            {message.media &&
            message.media.length > 0 &&
            !message.deletedForEveryone ? (
              <div
                className={`grid gap-1 mb-1 ${
                  message.media.length === 1
                    ? "grid-cols-1 min-w-[210px]"
                    : "grid-cols-2 min-w-[240px]"
                }`}
              >
                {message.media.map((item) =>
                  item.type === "video" ? (
                    <VideoAttachmentCard key={item.id} item={item} />
                  ) : (
                    <ProgressivePhoto
                      key={item.id}
                      item={item}
                      onClick={() => onOpenMedia(item.id)}
                    />
                  )
                )}
              </div>
            ) : null}

            {/* Text body + inline bottom-right time & checkmarks */}
            <div className="flex flex-wrap items-end justify-end gap-x-2">
              {message.text ? (
                <p className="text-[14px] leading-[1.42] whitespace-pre-wrap break-words flex-1 min-w-0 pr-1">
                  {renderHighlightedText(message.text, highlightQuery)}
                </p>
              ) : null}

              <span className="inline-flex items-center gap-1 text-[10.5px] leading-none text-[#8696a0] shrink-0 translate-y-[1px] select-none ml-auto">
                <span>{formatMessageTime(message.createdAt)}</span>
                {isOwn && !message.deletedForEveryone ? (
                  isRead ? (
                    <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />
                  ) : readOthersCount > 0 ? (
                    <CheckCheck className="w-3.5 h-3.5 text-[#8696a0]" />
                  ) : (
                    <Check className="w-3.5 h-3.5 text-[#8696a0]" />
                  )
                ) : null}
              </span>
            </div>
          </div>

          {/* Right-side hover controls for INCOMING messages */}
          {!isOwn && !message.deletedForEveryone ? (
            <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 flex items-center gap-0.5 transition-opacity">
              <button
                type="button"
                onClick={() => setQuickPickerOpen((v) => !v)}
                aria-label="Hızlı tepki"
                title="Tepki ver"
                className="p-1.5 rounded-full text-[#8696a0] hover:text-[#e9edef] hover:bg-[#222525]"
              >
                <SmilePlus className="w-4 h-4" />
              </button>
            </div>
          ) : null}
        </div>

        {/* Reactions Row */}
        {reactionEntries.length > 0 ? (
          <div className="flex flex-wrap gap-1 -mt-1.5 z-10 px-1.5">
            {reactionEntries.map(([emoji, uids]) => {
              const mine = uids.includes(currentUid);
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => onToggleReaction(message.id, emoji)}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs border shadow-sm transition-colors ${
                    mine
                      ? "bg-[#103529] border-[#25d366]/60 text-[#e9edef]"
                      : "bg-[#222525] border-[#323535] text-[#e9edef] hover:bg-[#2a2c2c]"
                  }`}
                >
                  <span>{emoji}</span>
                  {uids.length > 1 ? (
                    <span className="text-[10px] font-semibold text-[#aebac1]">
                      {uids.length}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
});
