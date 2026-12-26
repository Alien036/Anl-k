"use client";

import React, { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  getCloudinaryVideoPosterUrl,
  optimizeCloudinaryUrl,
  optimizeCloudinaryVideoUrl,
} from "@/lib/cloudinary";
import type { MediaAttachment } from "@/types/chat";

interface MediaLightboxProps {
  items: MediaAttachment[];
  initialIndex: number;
  open: boolean;
  onClose: () => void;
}

export function MediaLightbox({
  items,
  initialIndex,
  open,
  onClose,
}: MediaLightboxProps) {
  const [index, setIndex] = useState(initialIndex);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    setIndex(initialIndex);
    setScale(1);
  }, [initialIndex, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight" && index < items.length - 1) {
        setIndex((i) => i + 1);
        setScale(1);
      }
      if (e.key === "ArrowLeft" && index > 0) {
        setIndex((i) => i - 1);
        setScale(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [index, items.length, onClose, open]);

  if (!open || items.length === 0) return null;

  const current = items[index] ?? items[0];
  const isVideo =
    current.type === "video" || current.mimeType?.startsWith("video/");

  const handleDownload = () => {
    const link = document.createElement("a");
    link.href = current.url;
    const ext = isVideo
      ? current.mimeType?.includes("webm")
        ? "webm"
        : "mp4"
      : "webp";
    link.download = `anlik-${isVideo ? "video" : "foto"}-${current.id}.${ext}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col bg-black/95 backdrop-blur-xl animate-fade-in"
      role="dialog"
      aria-modal="true"
    >
      {/* Top Toolbar */}
      <div className="flex items-center justify-between px-4 py-3 safe-top bg-black/50 border-b border-white/10">
        <div className="text-xs font-medium text-zinc-300">
          {index + 1} / {items.length}
        </div>
        <div className="flex items-center gap-1.5">
          {!isVideo ? (
            <>
              <button
                type="button"
                onClick={() => setScale((s) => Math.max(1, Number((s - 0.5).toFixed(2))))}
                aria-label="Uzaklaştır"
                className="p-2 rounded-full text-zinc-300 hover:text-white hover:bg-white/10"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setScale(1)}
                aria-label="Sıfırla"
                className="px-2 py-1 rounded-lg text-xs text-zinc-300 hover:text-white hover:bg-white/10"
              >
                {Math.round(scale * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setScale((s) => Math.min(3.5, Number((s + 0.5).toFixed(2))))}
                aria-label="Yakınlaştır"
                className="p-2 rounded-full text-zinc-300 hover:text-white hover:bg-white/10"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              {scale !== 1 ? (
                <button
                  type="button"
                  onClick={() => setScale(1)}
                  aria-label="Boyutu sıfırla"
                  className="p-2 rounded-full text-zinc-300 hover:text-white hover:bg-white/10"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              ) : null}
            </>
          ) : null}
          <button
            type="button"
            onClick={handleDownload}
            aria-label="İndir"
            className="p-2 rounded-full text-zinc-300 hover:text-white hover:bg-white/10"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-2 rounded-full text-zinc-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Image Canvas */}
      <div
        className="relative flex-1 flex items-center justify-center overflow-auto p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {index > 0 ? (
          <button
            type="button"
            onClick={() => {
              setIndex((i) => i - 1);
              setScale(1);
            }}
            aria-label="Önceki fotoğraf"
            className="absolute left-3 z-10 p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/15"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        ) : null}

        {isVideo ? (
          <video
            key={current.id}
            src={optimizeCloudinaryVideoUrl(current.url)}
            poster={
              current.thumbnailUrl ||
              current.thumbDataUrl ||
              getCloudinaryVideoPosterUrl(current.url)
            }
            controls
            playsInline
            autoPlay
            preload="metadata"
            className="max-h-[78dvh] max-w-[92vw] rounded-xl bg-black shadow-2xl"
          />
        ) : (
          <img
            src={optimizeCloudinaryUrl(current.url)}
            alt={current.caption || "Paylaşılan fotoğraf"}
            onDoubleClick={() => setScale((s) => (s > 1 ? 1 : 2))}
            style={{ transform: `scale(${scale})` }}
            className="max-h-[78dvh] max-w-[92vw] object-contain rounded-xl transition-transform duration-200 select-none cursor-zoom-in"
          />
        )}

        {index < items.length - 1 ? (
          <button
            type="button"
            onClick={() => {
              setIndex((i) => i + 1);
              setScale(1);
            }}
            aria-label="Sonraki fotoğraf"
            className="absolute right-3 z-10 p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/15"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        ) : null}
      </div>

      {current.caption ? (
        <div className="px-6 py-4 safe-bottom bg-black/60 border-t border-white/10 text-center">
          <p className="text-sm text-zinc-100 max-w-2xl mx-auto">
            {current.caption}
          </p>
        </div>
      ) : null}
    </div>
  );
}
