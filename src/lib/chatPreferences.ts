"use client";

const PREFS_EVENT = "anlik:chat-prefs";

interface ChatPrefs {
  pinned: string[];
  favorites: string[];
}

function keyFor(uid: string): string {
  return `anlik_chat_prefs_${uid}`;
}

export function readChatPrefs(uid?: string): ChatPrefs {
  if (!uid || typeof window === "undefined") {
    return { pinned: [], favorites: [] };
  }
  try {
    const raw = window.localStorage.getItem(keyFor(uid));
    if (!raw) return { pinned: [], favorites: [] };
    const parsed = JSON.parse(raw) as Partial<ChatPrefs>;
    return {
      pinned: Array.isArray(parsed.pinned) ? parsed.pinned : [],
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
    };
  } catch {
    return { pinned: [], favorites: [] };
  }
}

function writeChatPrefs(uid: string, prefs: ChatPrefs): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(keyFor(uid), JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: { uid } }));
  } catch {
    // ignore storage quota errors
  }
}

export function togglePinnedChat(uid: string, chatId: string): ChatPrefs {
  const current = readChatPrefs(uid);
  const exists = current.pinned.includes(chatId);
  const next: ChatPrefs = {
    ...current,
    pinned: exists
      ? current.pinned.filter((id) => id !== chatId)
      : [chatId, ...current.pinned],
  };
  writeChatPrefs(uid, next);
  return next;
}

export function toggleFavoriteChat(uid: string, chatId: string): ChatPrefs {
  const current = readChatPrefs(uid);
  const exists = current.favorites.includes(chatId);
  const next: ChatPrefs = {
    ...current,
    favorites: exists
      ? current.favorites.filter((id) => id !== chatId)
      : [chatId, ...current.favorites],
  };
  writeChatPrefs(uid, next);
  return next;
}

export function subscribeChatPrefs(
  uid: string | undefined,
  cb: (prefs: ChatPrefs) => void
): () => void {
  if (!uid || typeof window === "undefined") return () => {};
  const handler = () => cb(readChatPrefs(uid));
  window.addEventListener(PREFS_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(PREFS_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}
