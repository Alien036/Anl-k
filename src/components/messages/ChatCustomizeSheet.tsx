"use client";

import React, { useState } from "react";
import { Check, Palette } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { CHAT_THEME_PRESETS } from "@/lib/themes";
import type { ChatTheme, ChatThemeId } from "@/types/chat";

interface ChatCustomizeSheetProps {
  open: boolean;
  onClose: () => void;
  currentTheme?: ChatTheme;
  onSaveTheme: (theme: ChatTheme) => Promise<void>;
}

const PATTERNS: { id: NonNullable<ChatTheme["pattern"]>; label: string }[] = [
  { id: "none", label: "Sade" },
  { id: "dots", label: "Noktalı" },
  { id: "grid", label: "Izgara" },
  { id: "waves", label: "Çizgili" },
];

export function ChatCustomizeSheet({
  open,
  onClose,
  currentTheme,
  onSaveTheme,
}: ChatCustomizeSheetProps) {
  const [selectedId, setSelectedId] = useState<ChatThemeId>(
    currentTheme?.id ?? "midnight"
  );
  const [pattern, setPattern] = useState<NonNullable<ChatTheme["pattern"]>>(
    currentTheme?.pattern ?? "none"
  );
  const [saving, setSaving] = useState(false);

  const handleApply = async () => {
    setSaving(true);
    try {
      await onSaveTheme({ id: selectedId, pattern });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Sohbet Teması"
      subtitle="Bu tema sohbetteki herkes için paylaşılır"
    >
      <div className="p-5 space-y-5">
        {/* Theme Presets */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
            Renk Paleti
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {Object.values(CHAT_THEME_PRESETS).map((preset) => {
              const active = selectedId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSelectedId(preset.id)}
                  className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-all ${
                    active
                      ? "bg-zinc-800/90 border-indigo-500 ring-1 ring-indigo-500/40"
                      : "bg-zinc-950/70 border-zinc-800 hover:border-zinc-700"
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-full bg-gradient-to-br ${preset.swatch} shrink-0 flex items-center justify-center text-white`}
                  >
                    {active ? <Check className="w-4 h-4" /> : null}
                  </span>
                  <span className="text-xs font-medium text-zinc-200 truncate">
                    {preset.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Pattern Picker */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
            Arka Plan Deseni
          </p>
          <div className="grid grid-cols-4 gap-2">
            {PATTERNS.map((p) => {
              const active = pattern === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPattern(p.id)}
                  className={`py-2.5 rounded-xl border text-xs font-medium transition-colors ${
                    active
                      ? "bg-indigo-500/20 border-indigo-500 text-indigo-200"
                      : "bg-zinc-950/70 border-zinc-800 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleApply()}
          disabled={saving}
          className="w-full py-3 rounded-2xl bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors"
        >
          <Palette className="w-4 h-4" />
          <span>{saving ? "Uygulanıyor..." : "Temayı Uygula"}</span>
        </button>
      </div>
    </BottomSheet>
  );
}
