"use client";

import { useEffect, useState } from "react";
import {
  setMyPresenceOnline,
  subscribePresence,
} from "@/services/messageService";
import type { PresenceState } from "@/types/chat";

export function useMyPresence(uid?: string | null): void {
  useEffect(() => {
    if (!uid) return;
    return setMyPresenceOnline(uid);
  }, [uid]);
}

export function useUserPresence(uid?: string | null): PresenceState {
  const [presence, setPresence] = useState<PresenceState>({
    online: false,
    lastSeen: 0,
  });

  useEffect(() => {
    if (!uid) return;
    return subscribePresence(uid, setPresence);
  }, [uid]);

  return presence;
}
