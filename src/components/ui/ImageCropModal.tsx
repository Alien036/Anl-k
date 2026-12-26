"use client";

import React, { useCallback, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { Check, ZoomIn, ZoomOut, X } from "lucide-react";
import {
  getCroppedImage,
  type CompressedImageResult,
} from "@/lib/imageCompress";

interface ImageCropModalProps {
  imageSrc: string | null;
  onCancel: () => void;
  onComplete: (result: CompressedImageResult) => void;
  title?: string;
}

export function ImageCropModal({
  imageSrc,
  onCancel,
  onComplete,
  title = "Fotoğrafı Kırp",
}: ImageCropModalProps) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedPixels, setCroppedPixels] = useState<Area | null>(null);
  const [saving, setSaving] = useState(false);

  const handleCropComplete = useCallback((_: Area, croppedAreaPixels: Area) => {
    setCroppedPixels(croppedAreaPixels);
  }, []);

  const handleSave = async () => {
    if (!imageSrc || !croppedPixels) return;
    setSaving(true);
    try {
      const result = await getCroppedImage(imageSrc, croppedPixels, 400);
      onComplete(result);
    } finally {
      setSaving(false);
    }
  };

  if (!imageSrc) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 backdrop-blur-md p-4">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800">
          <h3 className="text-sm font-semibold text-zinc-100">{title}</h3>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative h-80 bg-zinc-950">
          <Cropper
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            aspect={1}
            cropShape="round"
            showGrid={false}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={handleCropComplete}
          />
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center gap-3">
            <ZoomOut className="w-4 h-4 text-zinc-400 shrink-0" />
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-full accent-indigo-500"
            />
            <ZoomIn className="w-4 h-4 text-zinc-400 shrink-0" />
          </div>

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-sm font-medium text-zinc-200 transition-colors"
            >
              İptal
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="flex-1 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 text-sm font-semibold text-white flex items-center justify-center gap-1.5 transition-colors"
            >
              <Check className="w-4 h-4" />
              {saving ? "Kaydediliyor..." : "Uygula"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
