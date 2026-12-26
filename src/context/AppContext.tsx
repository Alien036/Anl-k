"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  resolveGoogleRedirectResult,
  subscribeAuth,
} from "@/services/authService";
import { subscribeToChats } from "@/services/messageService";
import { useMyPresence } from "@/lib/hooks/usePresence";
import { getCachedChatsSync } from "@/lib/chatCache";
import { CallProvider } from "@/context/CallProvider";
import type { ChatSummary, UserProfile } from "@/types/chat";

interface AppContextValue {
  user: UserProfile | null;
  authLoading: boolean;
  chats: ChatSummary[];
  totalUnread: number;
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
    // Ensure redirect results are also processed if the user returns to any route
    void resolveGoogleRedirectResult().catch(() => {});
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

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.ready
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
      pushSupported,
      pushEnabled,
      enablePushNotifications,
    }),
    [
      user,
      authLoading,
      chats,
      totalUnread,
      pushSupported,
      pushEnabled,
      enablePushNotifications,
    ]
  );

  return (
    <AppContext.Provider value={value}>
      <CallProvider user={user}>{children}</CallProvider>
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
