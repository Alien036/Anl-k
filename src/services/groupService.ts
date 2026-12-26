import { get, push, ref, set, update } from "firebase/database";
import { getFirebaseServices, isDemoMode } from "@/lib/firebase";
import { stripUndefined } from "@/lib/stripUndefined";
import { upsertChatInCache } from "@/lib/chatCache";
import { getDemoState, mutateDemoState } from "@/lib/demoStore";
import type { ChatMemberInfo, ChatSummary, GroupRole } from "@/types/chat";

function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function defaultGroupAvatar(name: string): string {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "GR";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0ea5e9"/><stop offset="100%" stop-color="#6366f1"/></linearGradient></defs><rect width="160" height="160" rx="80" fill="url(#g)"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-family="system-ui,sans-serif" font-size="56" font-weight="700">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

async function addSystemMessage(chatId: string, text: string): Promise<void> {
  const now = Date.now();
  if (isDemoMode) {
    await mutateDemoState((draft) => {
      if (!draft.messages[chatId]) draft.messages[chatId] = [];
      draft.messages[chatId].push({
        id: `sys_${now}_${Math.random().toString(36).slice(2, 6)}`,
        chatId,
        senderId: "system",
        type: "system",
        text,
        reactions: {},
        readBy: {},
        createdAt: now,
      });
      if (draft.chats[chatId]) {
        draft.chats[chatId].lastMessageText = text;
        draft.chats[chatId].lastMessageType = "system";
        draft.chats[chatId].lastMessageAt = now;
      }
    });
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;

  const msgRef = push(ref(fb.db, `messages/${chatId}`));
  await set(msgRef, {
    id: msgRef.key ?? `sys_${now}`,
    chatId,
    senderId: "system",
    type: "system",
    text,
    reactions: {},
    readBy: {},
    createdAt: now,
  });

  await update(ref(fb.db, `chats/${chatId}`), {
    lastMessageText: text,
    lastMessageType: "system",
    lastMessageAt: now,
  });
}

export async function createGroup(params: {
  name: string;
  description: string;
  photoURL?: string;
  creatorId: string;
  creatorName: string;
  memberIds: string[];
}): Promise<ChatSummary> {
  const { name, description, photoURL, creatorId, creatorName, memberIds } =
    params;
  const cleanName = name.trim();
  if (!cleanName) throw new Error("Grup adı zorunludur.");

  const now = Date.now();
  const chatId = `grp_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const allIds = Array.from(new Set([creatorId, ...memberIds]));
  const inviteCode = generateInviteCode();

  const members: Record<string, ChatMemberInfo> = {};
  const unreadCounts: Record<string, number> = {};
  const participants: Record<string, boolean> = {};
  for (const uid of allIds) {
    members[uid] = {
      uid,
      role: uid === creatorId ? "founder" : "member",
      joinedAt: now,
    };
    unreadCounts[uid] = 0;
    participants[uid] = true;
  }

  const chat: ChatSummary = {
    id: chatId,
    type: "group",
    name: cleanName,
    description: description.trim(),
    photoURL: photoURL || defaultGroupAvatar(cleanName),
    inviteCode,
    participantIds: allIds,
    members,
    lastMessageText: `${creatorName} '${cleanName}' grubunu oluşturdu.`,
    lastMessageType: "system",
    lastMessageSenderId: "system",
    lastMessageAt: now,
    unreadCounts,
    theme: { id: "ocean", pattern: "none" },
    createdAt: now,
    createdBy: creatorId,
  };

  if (isDemoMode) {
    await mutateDemoState((draft) => {
      draft.chats[chatId] = chat;
      draft.messages[chatId] = [
        {
          id: `sys_${now}`,
          chatId,
          senderId: "system",
          type: "system",
          text: `${creatorName} '${cleanName}' grubunu oluşturdu.`,
          reactions: {},
          readBy: {},
          createdAt: now,
        },
      ];
    });
    await upsertChatInCache(chat);
    return chat;
  }

  const fb = getFirebaseServices();
  if (!fb) throw new Error("Firebase yapılandırılmamış.");

  const multiPath: Record<string, unknown> = {
    [`chats/${chatId}`]: { ...chat, participants },
    [`inviteCodes/${inviteCode}`]: chatId,
  };
  for (const uid of allIds) {
    multiPath[`userChats/${uid}/${chatId}`] = now;
  }

  await update(ref(fb.db), stripUndefined(multiPath));
  await addSystemMessage(chatId, `${creatorName} '${cleanName}' grubunu oluşturdu.`);
  await upsertChatInCache(chat);
  return chat;
}

export async function updateGroupInfo(
  chatId: string,
  updates: { name?: string; description?: string; photoURL?: string },
  actorName: string
): Promise<void> {
  if (isDemoMode) {
    await mutateDemoState((draft) => {
      const chat = draft.chats[chatId];
      if (!chat) return;
      if (updates.name !== undefined) chat.name = updates.name.trim();
      if (updates.description !== undefined)
        chat.description = updates.description.trim();
      if (updates.photoURL !== undefined) chat.photoURL = updates.photoURL;
    });
    await addSystemMessage(chatId, `${actorName} grup bilgilerini güncelledi.`);
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;

  const cleanUpdates: Record<string, string> = {};
  if (updates.name !== undefined) cleanUpdates.name = updates.name.trim();
  if (updates.description !== undefined)
    cleanUpdates.description = updates.description.trim();
  if (updates.photoURL !== undefined) cleanUpdates.photoURL = updates.photoURL;

  await update(ref(fb.db, `chats/${chatId}`), cleanUpdates);
  await addSystemMessage(chatId, `${actorName} grup bilgilerini güncelledi.`);
}

export async function addGroupMembers(
  chatId: string,
  newMemberIds: string[],
  actorName: string,
  addedNames: string[]
): Promise<void> {
  const now = Date.now();
  if (isDemoMode) {
    await mutateDemoState((draft) => {
      const chat = draft.chats[chatId];
      if (!chat) return;
      if (!chat.members) chat.members = {};
      for (const uid of newMemberIds) {
        if (!chat.participantIds.includes(uid)) {
          chat.participantIds.push(uid);
        }
        chat.members[uid] = { uid, role: "member", joinedAt: now };
        chat.unreadCounts[uid] = 0;
      }
    });
    await addSystemMessage(
      chatId,
      `${actorName}, ${addedNames.join(", ")} kişisini gruba ekledi.`
    );
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;

  const snap = await get(ref(fb.db, `chats/${chatId}/participantIds`));
  const existingIds = (snap.val() as string[] | null) ?? [];
  const merged = Array.from(new Set([...existingIds, ...newMemberIds]));

  const patch: Record<string, unknown> = {
    [`chats/${chatId}/participantIds`]: merged,
  };
  for (const uid of newMemberIds) {
    patch[`chats/${chatId}/participants/${uid}`] = true;
    patch[`chats/${chatId}/members/${uid}`] = {
      uid,
      role: "member",
      joinedAt: now,
    };
    patch[`chats/${chatId}/unreadCounts/${uid}`] = 0;
    patch[`userChats/${uid}/${chatId}`] = now;
  }
  await update(ref(fb.db), patch);
  await addSystemMessage(
    chatId,
    `${actorName}, ${addedNames.join(", ")} kişisini gruba ekledi.`
  );
}

export async function removeGroupMember(
  chatId: string,
  targetUid: string,
  actorName: string,
  targetName: string
): Promise<void> {
  if (isDemoMode) {
    await mutateDemoState((draft) => {
      const chat = draft.chats[chatId];
      if (!chat) return;
      chat.participantIds = chat.participantIds.filter((id) => id !== targetUid);
      if (chat.members) delete chat.members[targetUid];
      delete chat.unreadCounts[targetUid];
    });
    await addSystemMessage(chatId, `${actorName}, ${targetName} kişisini gruptan çıkardı.`);
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;

  const snap = await get(ref(fb.db, `chats/${chatId}/participantIds`));
  const existingIds = (snap.val() as string[] | null) ?? [];
  const filtered = existingIds.filter((id) => id !== targetUid);

  await update(ref(fb.db), {
    [`chats/${chatId}/participantIds`]: filtered,
    [`chats/${chatId}/participants/${targetUid}`]: null,
    [`chats/${chatId}/members/${targetUid}`]: null,
    [`chats/${chatId}/unreadCounts/${targetUid}`]: null,
    [`userChats/${targetUid}/${chatId}`]: null,
  });
  await addSystemMessage(chatId, `${actorName}, ${targetName} kişisini gruptan çıkardı.`);
}

export async function setGroupMemberRole(
  chatId: string,
  targetUid: string,
  role: GroupRole,
  targetName: string
): Promise<void> {
  if (isDemoMode) {
    await mutateDemoState((draft) => {
      const member = draft.chats[chatId]?.members?.[targetUid];
      if (member) member.role = role;
    });
    await addSystemMessage(
      chatId,
      role === "admin"
        ? `${targetName} grup yöneticisi yapıldı.`
        : `${targetName} yönetici yetkisi kaldırıldı.`
    );
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;

  await set(ref(fb.db, `chats/${chatId}/members/${targetUid}/role`), role);
  await addSystemMessage(
    chatId,
    role === "admin"
      ? `${targetName} grup yöneticisi yapıldı.`
      : `${targetName} yönetici yetkisi kaldırıldı.`
  );
}

export async function leaveGroup(
  chatId: string,
  uid: string,
  actorName: string
): Promise<void> {
  if (isDemoMode) {
    await mutateDemoState((draft) => {
      const chat = draft.chats[chatId];
      if (!chat) return;
      chat.participantIds = chat.participantIds.filter((id) => id !== uid);
      if (chat.members) delete chat.members[uid];
      delete chat.unreadCounts[uid];
    });
    await addSystemMessage(chatId, `${actorName} gruptan ayrıldı.`);
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;

  const snap = await get(ref(fb.db, `chats/${chatId}/participantIds`));
  const existingIds = (snap.val() as string[] | null) ?? [];
  const filtered = existingIds.filter((id) => id !== uid);

  await update(ref(fb.db), {
    [`chats/${chatId}/participantIds`]: filtered,
    [`chats/${chatId}/participants/${uid}`]: null,
    [`chats/${chatId}/members/${uid}`]: null,
    [`chats/${chatId}/unreadCounts/${uid}`]: null,
    [`userChats/${uid}/${chatId}`]: null,
  });
  await addSystemMessage(chatId, `${actorName} gruptan ayrıldı.`);
}

export async function regenerateGroupInviteCode(
  chatId: string
): Promise<string> {
  const nextCode = generateInviteCode();
  if (isDemoMode) {
    await mutateDemoState((draft) => {
      if (draft.chats[chatId]) draft.chats[chatId].inviteCode = nextCode;
    });
    return nextCode;
  }

  const fb = getFirebaseServices();
  if (!fb) return nextCode;

  const oldSnap = await get(ref(fb.db, `chats/${chatId}/inviteCode`));
  const oldCode = oldSnap.val() as string | null;

  const patch: Record<string, unknown> = {
    [`chats/${chatId}/inviteCode`]: nextCode,
    [`inviteCodes/${nextCode}`]: chatId,
  };
  if (oldCode) {
    patch[`inviteCodes/${oldCode}`] = null;
  }
  await update(ref(fb.db), patch);
  return nextCode;
}

export async function joinGroupByInviteCode(
  rawCode: string,
  uid: string,
  actorName: string
): Promise<ChatSummary> {
  const code = rawCode.trim().toUpperCase().replace(/^.*INVITE=/i, "");
  if (!code) throw new Error("Geçersiz davet kodu.");

  const now = Date.now();
  if (isDemoMode) {
    const state = await getDemoState();
    const target = Object.values(state.chats).find(
      (c) => c.type === "group" && c.inviteCode?.toUpperCase() === code
    );
    if (!target) throw new Error("Bu davet koduna ait bir grup bulunamadı.");

    if (!target.participantIds.includes(uid)) {
      await mutateDemoState((draft) => {
        const chat = draft.chats[target.id];
        if (!chat) return;
        chat.participantIds.push(uid);
        if (!chat.members) chat.members = {};
        chat.members[uid] = { uid, role: "member", joinedAt: now };
        chat.unreadCounts[uid] = 0;
      });
      await addSystemMessage(
        target.id,
        `${actorName} davet bağlantısı ile gruba katıldı.`
      );
    }
    return (await getDemoState()).chats[target.id];
  }

  const fb = getFirebaseServices();
  if (!fb) throw new Error("Firebase yapılandırılmamış.");

  const codeSnap = await get(ref(fb.db, `inviteCodes/${code}`));
  if (!codeSnap.exists()) {
    throw new Error("Bu davet koduna ait bir grup bulunamadı.");
  }
  const chatId = codeSnap.val() as string;
  const chatSnap = await get(ref(fb.db, `chats/${chatId}`));
  if (!chatSnap.exists()) {
    throw new Error("Grup bulunamadı.");
  }

  const rawChat = chatSnap.val() as ChatSummary;
  const existingIds = rawChat.participantIds ?? [];

  if (!existingIds.includes(uid)) {
    const merged = [...existingIds, uid];
    await update(ref(fb.db), {
      [`chats/${chatId}/participantIds`]: merged,
      [`chats/${chatId}/participants/${uid}`]: true,
      [`chats/${chatId}/members/${uid}`]: { uid, role: "member", joinedAt: now },
      [`chats/${chatId}/unreadCounts/${uid}`]: 0,
      [`userChats/${uid}/${chatId}`]: now,
    });
    await addSystemMessage(
      chatId,
      `${actorName} davet bağlantısı ile gruba katıldı.`
    );
  }

  const freshSnap = await get(ref(fb.db, `chats/${chatId}`));
  return { ...(freshSnap.val() as ChatSummary), id: chatId };
}

export function canManageGroup(chat: ChatSummary | null, uid?: string): boolean {
  if (!chat || !uid || chat.type !== "group") return false;
  const role = chat.members?.[uid]?.role;
  return role === "founder" || role === "admin";
}
