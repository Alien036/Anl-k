import {
  get,
  limitToLast,
  onDisconnect,
  onValue,
  orderByChild,
  push,
  query,
  ref,
  remove,
  runTransaction,
  set,
  update,
} from "firebase/database";
import { getFirebaseServices, isDemoMode } from "@/lib/firebase";
import { decryptText, encryptText } from "@/lib/crypto";
import { stripUndefined } from "@/lib/stripUndefined";
import {
  loadChatsFromCache,
  loadMessagesFromCache,
  saveChatsToCache,
  saveMessagesToCache,
  upsertChatInCache,
} from "@/lib/chatCache";
import {
  getDemoState,
  mutateDemoState,
  subscribeDemoState,
} from "@/lib/demoStore";
import type {
  CallMessageMeta,
  ChatMessage,
  ChatSummary,
  ChatTheme,
  MediaAttachment,
  MessageReplyRef,
  PresenceState,
  TypingUser,
  ViewingUser,
} from "@/types/chat";

export function buildDirectChatId(uidA: string, uidB: string): string {
  const sorted = [uidA, uidB].sort();
  return `dm_${sorted[0]}_${sorted[1]}`;
}

interface RawRtdbChat extends Omit<ChatSummary, "participantIds"> {
  participantIds?: string[];
  participants?: Record<string, boolean>;
}

function normalizeRtdbChat(id: string, raw: RawRtdbChat): ChatSummary {
  const participantIds = Array.isArray(raw.participantIds)
    ? raw.participantIds
    : Object.keys(raw.participants ?? {});
  return {
    ...raw,
    id,
    participantIds,
    unreadCounts: raw.unreadCounts ?? {},
  };
}

async function hydrateChatPreview(chat: ChatSummary): Promise<ChatSummary> {
  if (chat.lastMessageEncrypted && !chat.lastMessageText) {
    const plain = await decryptText(chat.id, chat.lastMessageEncrypted);
    return { ...chat, lastMessageText: plain };
  }
  return chat;
}

async function hydrateMessage(msg: ChatMessage): Promise<ChatMessage> {
  if (msg.deletedForEveryone) {
    return { ...msg, text: "Bu mesaj silindi", media: undefined };
  }
  const normalized: ChatMessage = {
    ...msg,
    reactions: msg.reactions ?? {},
    readBy: msg.readBy ?? {},
  };
  if (normalized.encrypted && !normalized.text) {
    const plain = await decryptText(normalized.chatId, normalized.encrypted);
    return { ...normalized, text: plain };
  }
  return normalized;
}

export async function getOrCreateDirectChat(
  myUid: string,
  otherUid: string
): Promise<ChatSummary> {
  const chatId = buildDirectChatId(myUid, otherUid);
  const now = Date.now();

  if (isDemoMode) {
    const state = await getDemoState();
    if (state.chats[chatId]) return state.chats[chatId];

    const created: ChatSummary = {
      id: chatId,
      type: "direct",
      participantIds: [myUid, otherUid],
      lastMessageAt: now,
      unreadCounts: { [myUid]: 0, [otherUid]: 0 },
      theme: { id: "midnight", pattern: "none" },
      createdAt: now,
      createdBy: myUid,
    };
    await mutateDemoState((draft) => {
      draft.chats[chatId] = created;
      if (!draft.messages[chatId]) draft.messages[chatId] = [];
    });
    await upsertChatInCache(created);
    return created;
  }

  const fb = getFirebaseServices();
  if (!fb) throw new Error("Firebase yapılandırılmamış.");

  const chatRef = ref(fb.db, `chats/${chatId}`);
  const snap = await get(chatRef);
  if (snap.exists()) {
    const existing = await hydrateChatPreview(
      normalizeRtdbChat(chatId, snap.val() as RawRtdbChat)
    );
    await upsertChatInCache(existing);
    return existing;
  }

  const created: ChatSummary = {
    id: chatId,
    type: "direct",
    participantIds: [myUid, otherUid],
    lastMessageAt: now,
    unreadCounts: { [myUid]: 0, [otherUid]: 0 },
    theme: { id: "midnight", pattern: "none" },
    createdAt: now,
    createdBy: myUid,
  };

  await update(
    ref(fb.db),
    stripUndefined({
      [`chats/${chatId}`]: {
        ...created,
        participants: { [myUid]: true, [otherUid]: true },
      },
      [`userChats/${myUid}/${chatId}`]: now,
      [`userChats/${otherUid}/${chatId}`]: now,
    })
  );

  await upsertChatInCache(created);
  return created;
}

export function subscribeToChats(
  uid: string,
  onChats: (chats: ChatSummary[]) => void
): () => void {
  void loadChatsFromCache().then((cached) => {
    const filtered = cached.filter((c) => c.participantIds.includes(uid));
    if (filtered.length > 0) {
      onChats(filtered);
    }
  });

  if (isDemoMode) {
    return subscribeDemoState(() => {
      void getDemoState().then(async (state) => {
        const list = Object.values(state.chats)
          .filter((c) => c.participantIds.includes(uid))
          .sort(
            (a, b) =>
              (b.lastMessageAt || b.createdAt) - (a.lastMessageAt || a.createdAt)
          );
        const hydrated = await Promise.all(list.map(hydrateChatPreview));
        await saveChatsToCache(hydrated);
        onChats(hydrated);
      });
    });
  }

  const fb = getFirebaseServices();
  if (!fb) return () => {};

  const chatUnsubs = new Map<string, () => void>();
  const chatMap = new Map<string, ChatSummary>();

  const emitSorted = async () => {
    const list = Array.from(chatMap.values()).sort(
      (a, b) => (b.lastMessageAt || b.createdAt) - (a.lastMessageAt || a.createdAt)
    );
    await saveChatsToCache(list);
    onChats(list);
  };

  const unsubUserChats = onValue(ref(fb.db, `userChats/${uid}`), (snap) => {
    const val = (snap.val() as Record<string, number> | null) ?? {};
    const activeIds = new Set(Object.keys(val));

    // Remove listeners for chats user left
    for (const [chatId, unsub] of chatUnsubs.entries()) {
      if (!activeIds.has(chatId)) {
        unsub();
        chatUnsubs.delete(chatId);
        chatMap.delete(chatId);
      }
    }

    if (activeIds.size === 0) {
      void emitSorted();
      return;
    }

    for (const chatId of activeIds) {
      if (chatUnsubs.has(chatId)) continue;
      const unsubChat = onValue(ref(fb.db, `chats/${chatId}`), (chatSnap) => {
        if (!chatSnap.exists()) {
          chatMap.delete(chatId);
          void emitSorted();
          return;
        }
        const normalized = normalizeRtdbChat(
          chatId,
          chatSnap.val() as RawRtdbChat
        );
        void hydrateChatPreview(normalized).then((hydrated) => {
          chatMap.set(chatId, hydrated);
          void emitSorted();
        });
      });
      chatUnsubs.set(chatId, unsubChat);
    }
  });

  return () => {
    unsubUserChats();
    for (const unsub of chatUnsubs.values()) unsub();
    chatUnsubs.clear();
  };
}

export function subscribeToChatMeta(
  chatId: string,
  onChat: (chat: ChatSummary | null) => void
): () => void {
  if (isDemoMode) {
    return subscribeDemoState(() => {
      void getDemoState().then(async (state) => {
        const raw = state.chats[chatId];
        if (!raw) {
          onChat(null);
          return;
        }
        const hydrated = await hydrateChatPreview(raw);
        await upsertChatInCache(hydrated);
        onChat(hydrated);
      });
    });
  }

  const fb = getFirebaseServices();
  if (!fb) return () => {};

  return onValue(ref(fb.db, `chats/${chatId}`), (snap) => {
    if (!snap.exists()) {
      onChat(null);
      return;
    }
    const normalized = normalizeRtdbChat(chatId, snap.val() as RawRtdbChat);
    void hydrateChatPreview(normalized).then(async (hydrated) => {
      await upsertChatInCache(hydrated);
      onChat(hydrated);
    });
  });
}

export function subscribeToMessages(
  chatId: string,
  currentUid: string,
  onMessages: (messages: ChatMessage[]) => void
): () => void {
  void loadMessagesFromCache(chatId).then((cached) => {
    if (cached.length > 0) {
      onMessages(cached.filter((m) => !m.deletedFor?.includes(currentUid)));
    }
  });

  if (isDemoMode) {
    return subscribeDemoState(() => {
      void getDemoState().then(async (state) => {
        const raw = state.messages[chatId] ?? [];
        const hydrated = await Promise.all(raw.map(hydrateMessage));
        await saveMessagesToCache(chatId, hydrated);
        onMessages(hydrated.filter((m) => !m.deletedFor?.includes(currentUid)));
      });
    });
  }

  const fb = getFirebaseServices();
  if (!fb) return () => {};

  const q = query(
    ref(fb.db, `messages/${chatId}`),
    orderByChild("createdAt"),
    limitToLast(200)
  );

  return onValue(q, (snap) => {
    const rawMap = (snap.val() as Record<string, ChatMessage> | null) ?? {};
    const rawList = Object.entries(rawMap)
      .map(([id, m]) => ({ ...m, id, chatId }))
      .sort((a, b) => a.createdAt - b.createdAt);

    void Promise.all(rawList.map(hydrateMessage)).then(async (hydrated) => {
      await saveMessagesToCache(chatId, hydrated);
      onMessages(hydrated.filter((m) => !m.deletedFor?.includes(currentUid)));
    });
  });
}

export async function prefetchChatMessages(chatId: string): Promise<void> {
  if (isDemoMode) {
    const state = await getDemoState();
    const raw = state.messages[chatId] ?? [];
    const hydrated = await Promise.all(raw.map(hydrateMessage));
    await saveMessagesToCache(chatId, hydrated);
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;

  const q = query(
    ref(fb.db, `messages/${chatId}`),
    orderByChild("createdAt"),
    limitToLast(60)
  );
  const snap = await get(q);
  const rawMap = (snap.val() as Record<string, ChatMessage> | null) ?? {};
  const rawList = Object.entries(rawMap)
    .map(([id, m]) => ({ ...m, id, chatId }))
    .sort((a, b) => a.createdAt - b.createdAt);
  const hydrated = await Promise.all(rawList.map(hydrateMessage));
  await saveMessagesToCache(chatId, hydrated);
}

export async function sendTextMessage(params: {
  chatId: string;
  senderId: string;
  text: string;
  participantIds: string[];
  replyTo?: MessageReplyRef;
}): Promise<ChatMessage> {
  const { chatId, senderId, text, participantIds, replyTo } = params;
  const cleanText = text.trim();
  const now = Date.now();
  const encrypted = await encryptText(chatId, cleanText);

  if (isDemoMode) {
    const msg: ChatMessage = {
      id: `msg_${now}_${Math.random().toString(36).slice(2, 7)}`,
      chatId,
      senderId,
      type: "text",
      text: cleanText,
      encrypted,
      replyTo,
      reactions: {},
      readBy: { [senderId]: now },
      createdAt: now,
    };

    await mutateDemoState((draft) => {
      if (!draft.messages[chatId]) draft.messages[chatId] = [];
      draft.messages[chatId].push(msg);
      const chat = draft.chats[chatId];
      if (chat) {
        chat.lastMessageText = cleanText;
        chat.lastMessageEncrypted = encrypted;
        chat.lastMessageType = "text";
        chat.lastMessageSenderId = senderId;
        chat.lastMessageAt = now;
        for (const pid of chat.participantIds) {
          if (pid !== senderId) {
            chat.unreadCounts[pid] = (chat.unreadCounts[pid] ?? 0) + 1;
          }
        }
      }
    });
    return msg;
  }

  const fb = getFirebaseServices();
  if (!fb) throw new Error("Firebase yapılandırılmamış.");

  const msgRef = push(ref(fb.db, `messages/${chatId}`));
  const msgId = msgRef.key ?? `msg_${now}`;

  const payload: Omit<ChatMessage, "text"> = {
    id: msgId,
    chatId,
    senderId,
    type: "text",
    encrypted,
    ...(replyTo ? { replyTo } : {}),
    reactions: {},
    readBy: { [senderId]: now },
    createdAt: now,
  };

  await set(msgRef, stripUndefined(payload));

  const metaUpdates: Record<string, unknown> = {
    [`chats/${chatId}/lastMessageEncrypted`]: encrypted,
    [`chats/${chatId}/lastMessageText`]: "",
    [`chats/${chatId}/lastMessageType`]: "text",
    [`chats/${chatId}/lastMessageSenderId`]: senderId,
    [`chats/${chatId}/lastMessageAt`]: now,
  };
  for (const pid of participantIds) {
    metaUpdates[`userChats/${pid}/${chatId}`] = now;
  }
  await update(ref(fb.db), stripUndefined(metaUpdates));

  // Increment unread counters for other participants
  await Promise.all(
    participantIds
      .filter((pid) => pid !== senderId)
      .map((pid) =>
        runTransaction(
          ref(fb.db, `chats/${chatId}/unreadCounts/${pid}`),
          (curr: number | null) => (curr ?? 0) + 1
        )
      )
  );

  return { ...payload, text: cleanText };
}

export async function sendImageMessage(params: {
  chatId: string;
  senderId: string;
  media: MediaAttachment[];
  caption?: string;
  participantIds: string[];
  replyTo?: MessageReplyRef;
}): Promise<ChatMessage> {
  const { chatId, senderId, media, caption, participantIds, replyTo } = params;
  const cleanCaption = caption?.trim() ?? "";
  const now = Date.now();
  const previewLabel = cleanCaption
    ? `📷 ${cleanCaption}`
    : media.length > 1
      ? `📷 ${media.length} fotoğraf`
      : "📷 Fotoğraf";

  const encrypted = cleanCaption
    ? await encryptText(chatId, cleanCaption)
    : undefined;
  const previewEncrypted = await encryptText(chatId, previewLabel);

  const sanitizedMedia: MediaAttachment[] = media.map((item) =>
    stripUndefined(item)
  );

  if (isDemoMode) {
    const msg: ChatMessage = {
      id: `img_${now}_${Math.random().toString(36).slice(2, 7)}`,
      chatId,
      senderId,
      type: "image",
      ...(cleanCaption ? { text: cleanCaption } : {}),
      ...(encrypted ? { encrypted } : {}),
      media: sanitizedMedia,
      ...(replyTo ? { replyTo } : {}),
      reactions: {},
      readBy: { [senderId]: now },
      createdAt: now,
    };
    await mutateDemoState((draft) => {
      if (!draft.messages[chatId]) draft.messages[chatId] = [];
      draft.messages[chatId].push(msg);
      const chat = draft.chats[chatId];
      if (chat) {
        chat.lastMessageText = previewLabel;
        chat.lastMessageEncrypted = previewEncrypted;
        chat.lastMessageType = "image";
        chat.lastMessageSenderId = senderId;
        chat.lastMessageAt = now;
        for (const pid of chat.participantIds) {
          if (pid !== senderId) {
            chat.unreadCounts[pid] = (chat.unreadCounts[pid] ?? 0) + 1;
          }
        }
      }
    });
    return msg;
  }

  const fb = getFirebaseServices();
  if (!fb) throw new Error("Firebase yapılandırılmamış.");

  const msgRef = push(ref(fb.db, `messages/${chatId}`));
  const msgId = msgRef.key ?? `img_${now}`;

  const payload: Omit<ChatMessage, "text"> = stripUndefined({
    id: msgId,
    chatId,
    senderId,
    type: "image",
    ...(encrypted ? { encrypted } : {}),
    media: sanitizedMedia,
    ...(replyTo ? { replyTo } : {}),
    reactions: {},
    readBy: { [senderId]: now },
    createdAt: now,
  });

  await set(msgRef, payload);

  const metaUpdates: Record<string, unknown> = {
    [`chats/${chatId}/lastMessageEncrypted`]: previewEncrypted,
    [`chats/${chatId}/lastMessageText`]: "",
    [`chats/${chatId}/lastMessageType`]: "image",
    [`chats/${chatId}/lastMessageSenderId`]: senderId,
    [`chats/${chatId}/lastMessageAt`]: now,
  };
  for (const pid of participantIds) {
    metaUpdates[`userChats/${pid}/${chatId}`] = now;
  }
  await update(ref(fb.db), stripUndefined(metaUpdates));

  await Promise.all(
    participantIds
      .filter((pid) => pid !== senderId)
      .map((pid) =>
        runTransaction(
          ref(fb.db, `chats/${chatId}/unreadCounts/${pid}`),
          (curr: number | null) => (curr ?? 0) + 1
        )
      )
  );

  return { ...payload, text: cleanCaption || undefined };
}

export async function sendVideoMessage(params: {
  chatId: string;
  senderId: string;
  media: MediaAttachment[];
  caption?: string;
  participantIds: string[];
  replyTo?: MessageReplyRef;
}): Promise<ChatMessage> {
  const { chatId, senderId, media, caption, participantIds, replyTo } = params;
  const cleanCaption = caption?.trim() ?? "";
  const now = Date.now();
  const previewLabel = cleanCaption ? `🎬 ${cleanCaption}` : "🎬 Video";

  const encrypted = cleanCaption
    ? await encryptText(chatId, cleanCaption)
    : undefined;
  const previewEncrypted = await encryptText(chatId, previewLabel);

  const sanitizedMedia: MediaAttachment[] = media.map((item) =>
    stripUndefined({
      ...item,
      type: "video" as const,
      sizeBytes: item.sizeBytes ?? item.size,
      ...(cleanCaption && !item.caption ? { caption: cleanCaption } : {}),
    })
  );

  if (isDemoMode) {
    const msg: ChatMessage = {
      id: `vid_${now}_${Math.random().toString(36).slice(2, 7)}`,
      chatId,
      senderId,
      type: "video",
      ...(cleanCaption ? { text: cleanCaption } : {}),
      ...(encrypted ? { encrypted } : {}),
      media: sanitizedMedia,
      ...(replyTo ? { replyTo } : {}),
      reactions: {},
      readBy: { [senderId]: now },
      createdAt: now,
    };
    await mutateDemoState((draft) => {
      if (!draft.messages[chatId]) draft.messages[chatId] = [];
      draft.messages[chatId].push(msg);
      const chat = draft.chats[chatId];
      if (chat) {
        chat.lastMessageText = previewLabel;
        chat.lastMessageEncrypted = previewEncrypted;
        chat.lastMessageType = "video";
        chat.lastMessageSenderId = senderId;
        chat.lastMessageAt = now;
        for (const pid of chat.participantIds) {
          if (pid !== senderId) {
            chat.unreadCounts[pid] = (chat.unreadCounts[pid] ?? 0) + 1;
          }
        }
      }
    });
    return msg;
  }

  const fb = getFirebaseServices();
  if (!fb) throw new Error("Firebase yapılandırılmamış.");

  const msgRef = push(ref(fb.db, `messages/${chatId}`));
  const msgId = msgRef.key ?? `vid_${now}`;

  const payload: Omit<ChatMessage, "text"> = stripUndefined({
    id: msgId,
    chatId,
    senderId,
    type: "video",
    ...(encrypted ? { encrypted } : {}),
    media: sanitizedMedia,
    ...(replyTo ? { replyTo } : {}),
    reactions: {},
    readBy: { [senderId]: now },
    createdAt: now,
  });

  await set(msgRef, payload);

  const metaUpdates: Record<string, unknown> = {
    [`chats/${chatId}/lastMessageEncrypted`]: previewEncrypted,
    [`chats/${chatId}/lastMessageText`]: "",
    [`chats/${chatId}/lastMessageType`]: "video",
    [`chats/${chatId}/lastMessageSenderId`]: senderId,
    [`chats/${chatId}/lastMessageAt`]: now,
  };
  for (const pid of participantIds) {
    metaUpdates[`userChats/${pid}/${chatId}`] = now;
  }
  await update(ref(fb.db), stripUndefined(metaUpdates));

  await Promise.all(
    participantIds
      .filter((pid) => pid !== senderId)
      .map((pid) =>
        runTransaction(
          ref(fb.db, `chats/${chatId}/unreadCounts/${pid}`),
          (curr: number | null) => (curr ?? 0) + 1
        )
      )
  );

  return { ...payload, text: cleanCaption || undefined };
}

export async function sendCallSystemMessage(params: {
  chatId: string;
  senderId: string;
  callMeta: CallMessageMeta;
  summaryText: string;
}): Promise<void> {
  const { chatId, senderId, callMeta, summaryText } = params;
  const now = Date.now();
  const previewEncrypted = await encryptText(chatId, summaryText);

  if (isDemoMode) {
    const msg: ChatMessage = {
      id: `callmsg_${now}_${Math.random().toString(36).slice(2, 6)}`,
      chatId,
      senderId,
      type: "call",
      text: summaryText,
      callMeta,
      reactions: {},
      readBy: { [senderId]: now },
      createdAt: now,
    };
    await mutateDemoState((draft) => {
      if (!draft.messages[chatId]) draft.messages[chatId] = [];
      draft.messages[chatId].push(msg);
      const chat = draft.chats[chatId];
      if (chat) {
        chat.lastMessageText = summaryText;
        chat.lastMessageEncrypted = previewEncrypted;
        chat.lastMessageType = "call";
        chat.lastMessageSenderId = senderId;
        chat.lastMessageAt = now;
      }
    });
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;

  const msgRef = push(ref(fb.db, `messages/${chatId}`));
  await set(
    msgRef,
    stripUndefined({
      id: msgRef.key ?? `callmsg_${now}`,
      chatId,
      senderId,
      type: "call",
      text: summaryText,
      callMeta,
      reactions: {},
      readBy: { [senderId]: now },
      createdAt: now,
    })
  );

  await update(
    ref(fb.db, `chats/${chatId}`),
    stripUndefined({
      lastMessageEncrypted: previewEncrypted,
      lastMessageText: "",
      lastMessageType: "call",
      lastMessageSenderId: senderId,
      lastMessageAt: now,
    })
  );
}

export async function toggleReaction(
  chatId: string,
  messageId: string,
  emoji: string,
  uid: string
): Promise<void> {
  if (isDemoMode) {
    await mutateDemoState((draft) => {
      const list = draft.messages[chatId];
      if (!list) return;
      const target = list.find((m) => m.id === messageId);
      if (!target) return;
      const existing = target.reactions[emoji] ?? [];
      if (existing.includes(uid)) {
        const filtered = existing.filter((id) => id !== uid);
        if (filtered.length === 0) delete target.reactions[emoji];
        else target.reactions[emoji] = filtered;
      } else {
        target.reactions[emoji] = [...existing, uid];
      }
    });
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;

  const reactionRef = ref(fb.db, `messages/${chatId}/${messageId}/reactions/${emoji}`);
  const snap = await get(reactionRef);
  const current = (snap.val() as string[] | null) ?? [];
  const next = current.includes(uid)
    ? current.filter((id) => id !== uid)
    : [...current, uid];

  if (next.length === 0) {
    await remove(reactionRef);
  } else {
    await set(reactionRef, next);
  }
}

export async function deleteMessageForMe(
  chatId: string,
  messageId: string,
  uid: string
): Promise<void> {
  if (isDemoMode) {
    await mutateDemoState((draft) => {
      const target = draft.messages[chatId]?.find((m) => m.id === messageId);
      if (!target) return;
      target.deletedFor = Array.from(new Set([...(target.deletedFor ?? []), uid]));
    });
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;

  const delRef = ref(fb.db, `messages/${chatId}/${messageId}/deletedFor`);
  const snap = await get(delRef);
  const current = (snap.val() as string[] | null) ?? [];
  await set(delRef, Array.from(new Set([...current, uid])));
}

export async function deleteMessageForEveryone(
  chatId: string,
  messageId: string
): Promise<void> {
  if (isDemoMode) {
    await mutateDemoState((draft) => {
      const target = draft.messages[chatId]?.find((m) => m.id === messageId);
      if (!target) return;
      target.deletedForEveryone = true;
      target.text = "Bu mesaj silindi";
      target.encrypted = undefined;
      target.media = undefined;
    });
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;

  await update(ref(fb.db, `messages/${chatId}/${messageId}`), {
    deletedForEveryone: true,
    encrypted: null,
    media: null,
    text: "Bu mesaj silindi",
  });
}

export async function markChatAsRead(
  chatId: string,
  uid: string,
  unreadMessageIds: string[]
): Promise<void> {
  const now = Date.now();
  if (isDemoMode) {
    await mutateDemoState((draft) => {
      const chat = draft.chats[chatId];
      if (chat) {
        chat.unreadCounts[uid] = 0;
      }
      const list = draft.messages[chatId];
      if (list) {
        for (const msg of list) {
          if (!msg.readBy[uid]) {
            msg.readBy[uid] = now;
          }
        }
      }
    });
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;

  const updates: Record<string, unknown> = {
    [`chats/${chatId}/unreadCounts/${uid}`]: 0,
  };
  for (const msgId of unreadMessageIds.slice(-30)) {
    updates[`messages/${chatId}/${msgId}/readBy/${uid}`] = now;
  }
  await update(ref(fb.db), updates).catch(() => {});
}

export async function updateChatTheme(
  chatId: string,
  theme: ChatTheme
): Promise<void> {
  const nextTheme: ChatTheme = { ...theme, updatedAt: Date.now() };
  if (isDemoMode) {
    await mutateDemoState((draft) => {
      if (draft.chats[chatId]) {
        draft.chats[chatId].theme = nextTheme;
      }
    });
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;
  await set(ref(fb.db, `chats/${chatId}/theme`), stripUndefined(nextTheme));
}

// ---------- Realtime Presence, Typing Heartbeat & Active Chat Viewing ----------

export function setMyPresenceOnline(uid: string): () => void {
  if (!uid) return () => {};

  if (isDemoMode) {
    void mutateDemoState((draft) => {
      draft.presence[uid] = { online: true, lastSeen: Date.now() };
    });
    const onHide = () => {
      void mutateDemoState((draft) => {
        draft.presence[uid] = {
          online: document.visibilityState === "visible",
          lastSeen: Date.now(),
        };
      });
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
    };
  }

  const fb = getFirebaseServices();
  if (!fb) return () => {};

  const statusRef = ref(fb.db, `presence/${uid}`);
  const connRef = ref(fb.db, ".info/connected");

  const unsub = onValue(connRef, (snap) => {
    if (snap.val() === false) return;
    void onDisconnect(statusRef)
      .set({ online: false, lastSeen: Date.now() })
      .then(() => {
        void set(statusRef, { online: true, lastSeen: Date.now() });
      });
  });

  return () => {
    unsub();
    void set(statusRef, { online: false, lastSeen: Date.now() });
  };
}

export function subscribePresence(
  uid: string,
  onPresence: (state: PresenceState) => void
): () => void {
  if (!uid) return () => {};

  if (isDemoMode) {
    return subscribeDemoState(() => {
      void getDemoState().then((s) => {
        onPresence(s.presence[uid] ?? { online: false, lastSeen: 0 });
      });
    });
  }

  const fb = getFirebaseServices();
  if (!fb) return () => {};

  return onValue(ref(fb.db, `presence/${uid}`), (snap) => {
    const val = snap.val() as PresenceState | null;
    onPresence(val ?? { online: false, lastSeen: 0 });
  });
}

export async function setTypingHeartbeat(
  chatId: string,
  uid: string,
  displayName: string,
  isTyping: boolean
): Promise<void> {
  if (isDemoMode) {
    await mutateDemoState((draft) => {
      if (!draft.typing[chatId]) draft.typing[chatId] = {};
      if (isTyping) {
        draft.typing[chatId][uid] = {
          uid,
          displayName,
          updatedAt: Date.now(),
        };
      } else {
        delete draft.typing[chatId][uid];
      }
    });
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;

  const typingRef = ref(fb.db, `typing/${chatId}/${uid}`);
  if (isTyping) {
    void onDisconnect(typingRef).remove();
    await set(typingRef, { uid, displayName, updatedAt: Date.now() });
  } else {
    await remove(typingRef);
  }
}

export function subscribeTyping(
  chatId: string,
  excludeUid: string,
  onTyping: (users: TypingUser[]) => void
): () => void {
  const filterFresh = (map: Record<string, TypingUser> | null) => {
    if (!map) return [];
    const cutoff = Date.now() - 4500;
    return Object.values(map).filter(
      (u) => u.uid !== excludeUid && u.updatedAt > cutoff
    );
  };

  if (isDemoMode) {
    const unsub = subscribeDemoState(() => {
      void getDemoState().then((s) => {
        onTyping(filterFresh(s.typing[chatId] ?? null));
      });
    });
    const timer = window.setInterval(() => {
      void getDemoState().then((s) => {
        onTyping(filterFresh(s.typing[chatId] ?? null));
      });
    }, 2000);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }

  const fb = getFirebaseServices();
  if (!fb) return () => {};

  let latest: Record<string, TypingUser> | null = null;
  const unsub = onValue(ref(fb.db, `typing/${chatId}`), (snap) => {
    latest = snap.val() as Record<string, TypingUser> | null;
    onTyping(filterFresh(latest));
  });
  const timer = window.setInterval(() => {
    onTyping(filterFresh(latest));
  }, 2000);

  return () => {
    unsub();
    window.clearInterval(timer);
  };
}

export function setViewingChat(chatId: string, uid: string): () => void {
  if (!chatId || !uid) return () => {};

  if (isDemoMode) {
    void mutateDemoState((draft) => {
      if (!draft.viewing[chatId]) draft.viewing[chatId] = {};
      draft.viewing[chatId][uid] = { uid, updatedAt: Date.now() };
    });
    return () => {
      void mutateDemoState((draft) => {
        if (draft.viewing[chatId]) {
          delete draft.viewing[chatId][uid];
        }
      });
    };
  }

  const fb = getFirebaseServices();
  if (!fb) return () => {};

  const viewRef = ref(fb.db, `viewing/${chatId}/${uid}`);
  void onDisconnect(viewRef).remove();
  void set(viewRef, { uid, updatedAt: Date.now() });

  return () => {
    void remove(viewRef);
  };
}

export function subscribeViewingChat(
  chatId: string,
  excludeUid: string,
  onViewing: (users: ViewingUser[]) => void
): () => void {
  if (isDemoMode) {
    return subscribeDemoState(() => {
      void getDemoState().then((s) => {
        const list = Object.values(s.viewing[chatId] ?? {}).filter(
          (v) => v.uid !== excludeUid
        );
        onViewing(list);
      });
    });
  }

  const fb = getFirebaseServices();
  if (!fb) return () => {};

  return onValue(ref(fb.db, `viewing/${chatId}`), (snap) => {
    const val = snap.val() as Record<string, ViewingUser> | null;
    const list = val
      ? Object.values(val).filter((v) => v.uid !== excludeUid)
      : [];
    onViewing(list);
  });
}
