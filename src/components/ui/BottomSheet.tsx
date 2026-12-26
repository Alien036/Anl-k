"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  maxHeightClass?: string;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxHeightClass = "max-h-[88dvh]",
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full sm:max-w-lg ${maxHeightClass} flex flex-col bg-[#161717] border-t sm:border border-[#262727] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden animate-sheet-up safe-bottom`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden">
          <div className="w-10 h-1 rounded-full bg-zinc-700" />
        </div>
        {(title || subtitle) ? (
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800/80">
            <div className="min-w-0">
              {title ? (
                <h3 className="text-base font-semibold text-zinc-100 truncate">
                  {title}
                </h3>
              ) : null}
              {subtitle ? (
                <p className="text-xs text-zinc-400 truncate mt-0.5">{subtitle}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="p-2 rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        ) : null}
        <div className="overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}
