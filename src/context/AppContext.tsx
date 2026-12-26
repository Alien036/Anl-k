"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { subscribeAuth } from "@/services/authService";
import { subscribeToChats } from "@/services/messageService";
import { useMyPresence } from "@/lib/hooks/usePresence";
import { useWebRTC, type UseWebRTCReturn } from "@/lib/hooks/useWebRTC";
import { getCachedChatsSync } from "@/lib/chatCache";
import type { ChatSummary, UserProfile } from "@/types/chat";

interface AppContextValue {
  user: UserProfile | null;
  authLoading: boolean;
  chats: ChatSummary[];
  totalUnread: number;
  webrtc: UseWebRTCReturn;
  pushSupported: boolean;
  pushEnabled: boolean;
  enablePushNotifications: () => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [chats, setChats] = useState<ChatSummary[]>(() => getCachedChatsSync());
  const [pushEnabled, setPushEnabled] = useState(false);

  const pushSupported =
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;

  useEffect(() => {
    const unsub = subscribeAuth((profile) => {
      setUser(profile);
      setAuthLoading(false);
    });
    return unsub;
  }, []);

  useMyPresence(user?.uid);

  useEffect(() => {
    if (!user?.uid) {
      setChats([]);
      return;
    }
    return subscribeToChats(user.uid, setChats);
  }, [user?.uid]);

  // Register Service Worker for PWA & Web Push
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker
      .register("/sw.js")
      .then(async (reg) => {
        const existing = await reg.pushManager.getSubscription();
        setPushEnabled(Boolean(existing));
      })
      .catch(() => {});
  }, []);

  const enablePushNotifications = useCallback(async (): Promise<boolean> => {
    if (!pushSupported) return false;
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return false;

    const reg = await navigator.serviceWorker.ready;
    const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

    if (vapidPublicKey) {
      const padding = "=".repeat((4 - (vapidPublicKey.length % 4)) % 4);
      const base64 = (vapidPublicKey + padding)
        .replace(/-/g, "+")
        .replace(/_/g, "/");
      const rawData = window.atob(base64);
      const applicationServerKey = new Uint8Array(rawData.length);
      for (let i = 0; i < rawData.length; i++) {
        applicationServerKey[i] = rawData.charCodeAt(i);
      }

      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });

      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uid: user?.uid ?? "anonymous",
          subscription: subscription.toJSON(),
        }),
      });
    }

    setPushEnabled(true);
    return true;
  }, [pushSupported, user?.uid]);

  const webrtc = useWebRTC(user);

  const totalUnread = useMemo(() => {
    if (!user?.uid) return 0;
    let sum = 0;
    for (const c of chats) {
      sum += c.unreadCounts?.[user.uid] ?? 0;
    }
    return sum;
  }, [chats, user?.uid]);

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      authLoading,
      chats,
      totalUnread,
      webrtc,
      pushSupported,
      pushEnabled,
      enablePushNotifications,
    }),
    [
      user,
      authLoading,
      chats,
      totalUnread,
      webrtc,
      pushSupported,
      pushEnabled,
      enablePushNotifications,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
