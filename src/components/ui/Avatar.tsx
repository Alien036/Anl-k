"use client";

import React from "react";
import { optimizeCloudinaryUrl } from "@/lib/cloudinary";

interface AvatarProps {
  src?: string;
  name: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl" | "2xl";
  online?: boolean;
  className?: string;
}

const SIZE_MAP: Record<NonNullable<AvatarProps["size"]>, string> = {
  xs: "w-7 h-7 text-[10px]",
  sm: "w-9 h-9 text-xs",
  md: "w-11 h-11 text-sm",
  lg: "w-12 h-12 text-base",
  xl: "w-16 h-16 text-lg",
  "2xl": "w-24 h-24 text-2xl",
};

const DOT_MAP: Record<NonNullable<AvatarProps["size"]>, string> = {
  xs: "w-2 h-2 border",
  sm: "w-2.5 h-2.5 border-2",
  md: "w-3 h-3 border-2",
  lg: "w-3.5 h-3.5 border-2",
  xl: "w-4 h-4 border-2",
  "2xl": "w-5 h-5 border-2",
};

export function Avatar({
  src,
  name,
  size = "md",
  online,
  className = "",
}: AvatarProps) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "?";

  return (
    <div className={`relative shrink-0 inline-flex ${className}`}>
      {src ? (
        <img
          src={optimizeCloudinaryUrl(src, { width: 200, crop: "fill" })}
          alt={name}
          className={`${SIZE_MAP[size]} rounded-full object-cover bg-zinc-800 ring-1 ring-white/10`}
          loading="lazy"
        />
      ) : (
        <div
          className={`${SIZE_MAP[size]} rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white font-semibold flex items-center justify-center ring-1 ring-white/10`}
        >
          {initials}
        </div>
      )}
      {online ? (
        <span
          aria-label="Çevrimiçi"
          className={`${DOT_MAP[size]} absolute bottom-0 right-0 rounded-full bg-[#25d366] border-[#161717]`}
        />
      ) : null}
    </div>
  );
}
