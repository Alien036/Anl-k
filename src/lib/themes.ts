import type { ChatThemeId } from "@/types/chat";

export interface ThemePreset {
  id: ChatThemeId;
  label: string;
  swatch: string;
  accentHex: string;
  outgoingBg: string;
  outgoingTailHex: string;
  outgoingText: string;
  incomingBg: string;
  incomingTailHex: string;
  wallpaperClass: string;
}

export const CHAT_THEME_PRESETS: Record<ChatThemeId, ThemePreset> = {
  emerald: {
    id: "emerald",
    label: "Koyu Zümrüt (Varsayılan)",
    swatch: "from-[#144d37] to-[#25d366]",
    accentHex: "#25d366",
    outgoingBg: "bg-[#144d37]",
    outgoingTailHex: "#144d37",
    outgoingText: "text-[#e9edef]",
    incomingBg: "bg-[#222525] text-[#f1f3f4]",
    incomingTailHex: "#222525",
    wallpaperClass: "anlik-chat-wallpaper",
  },
  midnight: {
    id: "midnight",
    label: "Gece Zümrüt",
    swatch: "from-[#144d37] to-[#0f3d2b]",
    accentHex: "#25d366",
    outgoingBg: "bg-[#144d37]",
    outgoingTailHex: "#144d37",
    outgoingText: "text-[#e9edef]",
    incomingBg: "bg-[#222525] text-[#f1f3f4]",
    incomingTailHex: "#222525",
    wallpaperClass: "anlik-chat-wallpaper",
  },
  ocean: {
    id: "ocean",
    label: "Derin Okyanus",
    swatch: "from-sky-700 to-cyan-600",
    accentHex: "#0ea5e9",
    outgoingBg: "bg-[#123d52]",
    outgoingTailHex: "#123d52",
    outgoingText: "text-[#e9edef]",
    incomingBg: "bg-[#222525] text-[#f1f3f4]",
    incomingTailHex: "#222525",
    wallpaperClass: "anlik-chat-wallpaper",
  },
  sunset: {
    id: "sunset",
    label: "Amber Akşam",
    swatch: "from-amber-700 to-orange-600",
    accentHex: "#f59e0b",
    outgoingBg: "bg-[#523414]",
    outgoingTailHex: "#523414",
    outgoingText: "text-[#e9edef]",
    incomingBg: "bg-[#222525] text-[#f1f3f4]",
    incomingTailHex: "#222525",
    wallpaperClass: "anlik-chat-wallpaper",
  },
  rose: {
    id: "rose",
    label: "Gül Kadife",
    swatch: "from-rose-700 to-pink-600",
    accentHex: "#f43f5e",
    outgoingBg: "bg-[#4f1c2e]",
    outgoingTailHex: "#4f1c2e",
    outgoingText: "text-[#e9edef]",
    incomingBg: "bg-[#222525] text-[#f1f3f4]",
    incomingTailHex: "#222525",
    wallpaperClass: "anlik-chat-wallpaper",
  },
  obsidian: {
    id: "obsidian",
    label: "Obsidyen Minimal",
    swatch: "from-zinc-600 to-zinc-800",
    accentHex: "#a1a1aa",
    outgoingBg: "bg-[#2f3333]",
    outgoingTailHex: "#2f3333",
    outgoingText: "text-[#f1f3f4]",
    incomingBg: "bg-[#222525] text-[#f1f3f4]",
    incomingTailHex: "#222525",
    wallpaperClass: "anlik-chat-wallpaper",
  },
};

export function getThemePreset(id?: ChatThemeId): ThemePreset {
  if (!id || !(id in CHAT_THEME_PRESETS)) {
    return CHAT_THEME_PRESETS.emerald;
  }
  return CHAT_THEME_PRESETS[id];
}

export function getPatternStyle(
  pattern?: "none" | "dots" | "grid" | "waves"
): React.CSSProperties | undefined {
  if (!pattern || pattern === "none") return undefined;
  if (pattern === "dots") {
    return {
      backgroundImage:
        "radial-gradient(rgba(255,255,255,0.05) 1px, transparent 1px)",
      backgroundSize: "18px 18px",
    };
  }
  if (pattern === "grid") {
    return {
      backgroundImage:
        "linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)",
      backgroundSize: "28px 28px",
    };
  }
  return {
    backgroundImage:
      "repeating-linear-gradient(45deg, rgba(255,255,255,0.025) 0px, rgba(255,255,255,0.025) 2px, transparent 2px, transparent 14px)",
  };
}
