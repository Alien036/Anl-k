"use client";

import React, { useEffect, useState } from "react";
import {
  Clock,
  Film,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  SendHorizontal,
  X,
} from "lucide-react";
import { VIDEO_COMPRESS_THRESHOLD_BYTES } from "@/lib/videoCompress";
import type { UploadProgressItem } from "@/types/chat";

export interface PendingMediaItem {
  id: string;
  kind: "image" | "video";
  file: File;
  previewUrl: string;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

interface MediaPreviewModalProps {
  items: PendingMediaItem[];
  caption: string;
  onCaptionChange: (value: string) => void;
  sending: boolean;
  uploads: UploadProgressItem[];
  error: string | null;
  onRemoveItem: (id: string) => void;
  onCancel: () => void;
  onSend: () => void;
}

export function MediaPreviewModal({
  items,
  caption,
  onCaptionChange,
  sending,
  uploads,
  error,
  onRemoveItem,
  onCancel,
  onSend,
}: MediaPreviewModalProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [videoDuration, setVideoDuration] = useState<number | null>(null);

  useEffect(() => {
    if (activeIndex >= items.length) {
      setActiveIndex(Math.max(0, items.length - 1));
    }
  }, [activeIndex, items.length]);

  const activeItem = items[activeIndex] ?? items[0];

  useEffect(() => {
    setVideoDuration(null);
  }, [activeItem?.id]);

  useEffect(() => {
    if (items.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !sending) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [items.length, onCancel, sending]);

  if (items.length === 0 || !activeItem) return null;

  const isVideo = activeItem.kind === "video";
  const willCompress =
    isVideo && activeItem.file.size > VIDEO_COMPRESS_THRESHOLD_BYTES;

  return (
    <div
      className="fixed inset-0 z-[85] flex flex-col bg-black/95 backdrop-blur-xl animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Gönderim Önizlemesi"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 safe-top bg-[#161717]/90 border-b border-[#262727] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-full bg-[#222525] text-[#25d366] flex items-center justify-center shrink-0">
            {isVideo ? (
              <Film className="w-4 h-4" />
            ) : (
              <ImageIcon className="w-4 h-4" />
            )}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#e9edef] truncate">
              {isVideo
                ? "Video Önizleme"
                : items.length > 1
                  ? `Fotoğraf Önizleme (${activeIndex + 1}/${items.length})`
                  : "Fotoğraf Önizleme"}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#8696a0]">
              <span className="inline-flex items-center gap-1">
                <HardDrive className="w-3 h-3" />
                {formatFileSize(activeItem.file.size)}
              </span>
              {isVideo && videoDuration !== null ? (
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatDuration(videoDuration)}
                </span>
              ) : null}
              {willCompress ? (
                <span className="text-[#25d366]">
                  Gönderilirken sıkıştırılacak
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onCancel}
          disabled={sending}
          aria-label="İptal"
          className="p-2 rounded-full text-[#aebac1] hover:text-white hover:bg-white/10 disabled:opacity-40 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Media Preview Area */}
      <div className="flex-1 flex items-center justify-center overflow-hidden p-4 sm:p-6 min-h-0">
        {isVideo ? (
          <video
            key={activeItem.id}
            src={activeItem.previewUrl}
            controls
            playsInline
            preload="metadata"
            onLoadedMetadata={(e) => {
              const dur = e.currentTarget.duration;
              if (Number.isFinite(dur) && dur > 0) {
                setVideoDuration(dur);
              }
            }}
            className="max-h-full max-w-full rounded-2xl bg-black shadow-2xl ring-1 ring-white/10"
          />
        ) : (
          <img
            key={activeItem.id}
            src={activeItem.previewUrl}
            alt={activeItem.file.name || "Önizleme"}
            className="max-h-full max-w-full object-contain rounded-2xl shadow-2xl"
          />
        )}
      </div>

      {/* Bottom Controls: Thumbnails (if multiple photos), Progress, Caption, Cancel & Send */}
      <div className="px-4 py-3.5 safe-bottom bg-[#161717]/95 border-t border-[#262727] space-y-3 shrink-0">
        {items.length > 1 ? (
          <div className="flex items-center justify-center gap-2 overflow-x-auto pb-1">
            {items.map((item, idx) => (
              <div
                key={item.id}
                className={`relative w-14 h-14 rounded-xl overflow-hidden shrink-0 cursor-pointer ring-2 transition-all ${
                  idx === activeIndex
                    ? "ring-[#25d366] scale-105"
                    : "ring-white/15 opacity-70 hover:opacity-100"
                }`}
                onClick={() => setActiveIndex(idx)}
              >
                <img
                  src={item.previewUrl}
                  alt="Küçük resim"
                  className="w-full h-full object-cover"
                />
                {!sending ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveItem(item.id);
                    }}
                    aria-label="Kaldır"
                    className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/80 text-white flex items-center justify-center"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}

        {uploads.length > 0 ? (
          <div className="max-w-2xl mx-auto space-y-1.5">
            {uploads.map((u) => (
              <div key={u.id} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#e9edef] font-medium truncate">
                    {u.statusText || u.fileName}
                  </span>
                  <span className="text-[#25d366] font-semibold shrink-0">
                    %{u.progress}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#222525] overflow-hidden">
                  <div
                    className="h-full bg-[#25d366] transition-all duration-150"
                    style={{ width: `${u.progress}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {error ? (
          <div className="max-w-2xl mx-auto px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
            {error}
          </div>
        ) : null}

        <div className="max-w-2xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <input
            type="text"
            value={caption}
            onChange={(e) => onCaptionChange(e.target.value)}
            disabled={sending}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !sending) {
                e.preventDefault();
                onSend();
              }
            }}
            placeholder={
              isVideo
                ? "Videoya başlık ekleyin (isteğe bağlı)..."
                : "Fotoğrafa başlık ekleyin (isteğe bağlı)..."
            }
            className="flex-1 px-4 py-2.5 rounded-full bg-[#222525] border border-[#2f3232] focus:border-[#25d366]/70 text-sm text-[#e9edef] placeholder:text-[#8696a0] focus:outline-none disabled:opacity-60"
          />

          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onCancel}
              disabled={sending}
              className="px-4 py-2.5 rounded-full bg-[#222525] hover:bg-[#2a2c2c] text-sm font-medium text-[#e9edef] disabled:opacity-50 transition-colors"
            >
              İptal
            </button>
            <button
              type="button"
              onClick={onSend}
              disabled={sending}
              className="px-5 py-2.5 rounded-full bg-[#25d366] hover:bg-[#20bd5a] disabled:bg-[#1a5c35] disabled:text-[#aebac1] text-sm font-semibold text-[#111b21] flex items-center justify-center gap-2 transition-colors"
            >
              {sending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Gönderiliyor...</span>
                </>
              ) : (
                <>
                  <span>Gönder</span>
                  <SendHorizontal className="w-4 h-4" strokeWidth={2.3} />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
