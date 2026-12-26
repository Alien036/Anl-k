"use client";

import React, { useEffect, useState } from "react";
import {
  Clock,
  Film,
  HardDrive,
  Loader2,
  SendHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { formatFileSize } from "@/lib/cloudinary";
import { formatDuration } from "@/lib/formatTime";
import { VIDEO_COMPRESS_THRESHOLD_BYTES } from "@/lib/videoCompress";

export interface LocalPreviewItem {
  id: string;
  kind: "image" | "video";
  file: File;
  objectUrl: string;
  durationSec?: number;
}

interface MediaPreviewModalProps {
  items: LocalPreviewItem[];
  sending: boolean;
  statusLabel: string | null;
  progress: number;
  error: string | null;
  onRemoveItem: (id: string) => void;
  onCancel: () => void;
  onSend: (caption: string) => Promise<void>;
}

export function MediaPreviewModal({
  items,
  sending,
  statusLabel,
  progress,
  error,
  onRemoveItem,
  onCancel,
  onSend,
}: MediaPreviewModalProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [caption, setCaption] = useState("");

  useEffect(() => {
    if (activeIdx >= items.length) {
      setActiveIdx(Math.max(0, items.length - 1));
    }
  }, [activeIdx, items.length]);

  useEffect(() => {
    if (items.length === 0) {
      setCaption("");
      setActiveIdx(0);
    }
  }, [items.length]);

  useEffect(() => {
    if (items.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !sending) onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [items.length, onCancel, sending]);

  if (items.length === 0) return null;

  const current = items[activeIdx] ?? items[0];
  const isVideo = current.kind === "video";
  const willCompressVideo =
    isVideo && current.file.size > VIDEO_COMPRESS_THRESHOLD_BYTES;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    void onSend(caption);
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-md p-0 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-xl max-h-[94dvh] flex flex-col bg-[#161717] border-t sm:border border-[#262727] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden safe-bottom">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#262727] shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[#e9edef] flex items-center gap-2">
              {isVideo ? (
                <Film className="w-4 h-4 text-[#25d366]" />
              ) : null}
              <span>
                {isVideo
                  ? "Video Önizleme"
                  : items.length > 1
                    ? `${items.length} Fotoğraf Önizleme`
                    : "Fotoğraf Önizleme"}
              </span>
            </h3>
            <div className="flex flex-wrap items-center gap-2.5 mt-0.5 text-[11px] text-[#8696a0]">
              <span className="inline-flex items-center gap-1">
                <HardDrive className="w-3 h-3" />
                {formatFileSize(current.file.size)}
              </span>
              {isVideo && typeof current.durationSec === "number" && current.durationSec > 0 ? (
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatDuration(current.durationSec)}
                </span>
              ) : null}
              {willCompressVideo ? (
                <span className="inline-flex items-center gap-1 text-[#25d366]">
                  <Sparkles className="w-3 h-3" />
                  Gönderilirken 720p optimize edilecek
                </span>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            disabled={sending}
            onClick={onCancel}
            aria-label="İptal"
            className="p-2 rounded-full text-[#8696a0] hover:text-[#e9edef] hover:bg-[#222525] disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Local Device Media Preview Stage */}
        <div className="relative flex-1 min-h-[220px] max-h-[55dvh] bg-[#0d1111] flex items-center justify-center overflow-hidden p-3">
          {isVideo ? (
            <video
              key={current.id}
              src={current.objectUrl}
              controls
              playsInline
              preload="metadata"
              className="max-h-[50dvh] max-w-full rounded-xl bg-black"
            />
          ) : (
            <img
              src={current.objectUrl}
              alt={current.file.name}
              className="max-h-[50dvh] max-w-full object-contain rounded-xl"
            />
          )}
        </div>

        {/* Multi-photo thumbnail strip */}
        {items.length > 1 ? (
          <div className="flex items-center gap-2 px-4 py-2.5 border-t border-[#262727] overflow-x-auto bg-[#121414]">
            {items.map((item, idx) => (
              <div
                key={item.id}
                className={`relative w-14 h-14 rounded-xl overflow-hidden shrink-0 ring-2 transition-all ${
                  idx === activeIdx
                    ? "ring-[#25d366]"
                    : "ring-transparent opacity-70 hover:opacity-100"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className="w-full h-full block"
                >
                  <img
                    src={item.objectUrl}
                    alt={item.file.name}
                    className="w-full h-full object-cover"
                  />
                </button>
                {!sending ? (
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.id)}
                    aria-label="Kaldır"
                    className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}

        {/* Progress & Error & Caption Form */}
        <form
          onSubmit={handleSubmit}
          className="p-4 space-y-3 border-t border-[#262727] bg-[#161717]"
        >
          {sending ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#e9edef] font-medium flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#25d366]" />
                  <span>{statusLabel || "Hazırlanıyor..."}</span>
                </span>
                <span className="font-mono text-[#25d366] font-semibold">
                  %{progress}
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#222525] overflow-hidden">
                <div
                  className="h-full bg-[#25d366] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          ) : null}

          {error ? (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
              {error}
            </p>
          ) : null}

          <input
            type="text"
            disabled={sending}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Başlık ekleyin (isteğe bağlı)..."
            className="w-full px-4 py-2.5 rounded-full bg-[#222525] border border-[#2f3232] focus:border-[#25d366]/70 text-sm text-[#e9edef] placeholder:text-[#8696a0] focus:outline-none disabled:opacity-50"
          />

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={sending}
              onClick={onCancel}
              className="px-4 py-2.5 rounded-full bg-[#222525] hover:bg-[#2a2c2c] disabled:opacity-40 text-xs font-semibold text-[#e9edef] transition-colors"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={sending}
              className="px-5 py-2.5 rounded-full bg-[#25d366] hover:bg-[#20bd5a] disabled:opacity-60 text-xs font-bold text-[#111b21] flex items-center gap-1.5 transition-colors"
            >
              {sending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <SendHorizontal className="w-4 h-4" />
              )}
              <span>{sending ? "Gönderiliyor..." : "Gönder"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
