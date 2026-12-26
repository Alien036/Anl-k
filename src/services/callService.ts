import {
  get,
  onChildAdded,
  onDisconnect,
  onValue,
  push as rtdbPush,
  ref as rtdbRef,
  remove as rtdbRemove,
  set as rtdbSet,
  update as rtdbUpdate,
} from "firebase/database";
import { getFirebaseServices, isDemoMode } from "@/lib/firebase";
import { stripUndefined } from "@/lib/stripUndefined";
import {
  getDemoState,
  mutateDemoState,
  subscribeDemoState,
} from "@/lib/demoStore";
import { sendCallSystemMessage } from "@/services/messageService";
import { formatDuration } from "@/lib/formatTime";
import type {
  CallHistoryItem,
  CallMode,
  CallSession,
  CallStatus,
  IncomingCallPayload,
} from "@/types/chat";

export function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];

  const turnUrl = process.env.NEXT_PUBLIC_TURN_URL?.trim();
  if (turnUrl) {
    const urls = turnUrl
      .split(",")
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      servers.push({
        urls,
        username: process.env.NEXT_PUBLIC_TURN_USERNAME?.trim() || undefined,
        credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL?.trim() || undefined,
      });
    }
  }
  return servers;
}

export async function fetchIceServers(): Promise<RTCIceServer[]> {
  const localServers = buildIceServers();
  if (localServers.length > 2) return localServers;

  try {
    const res = await fetch("/api/turn");
    if (res.ok) {
      const data = (await res.json()) as { iceServers?: RTCIceServer[] };
      if (data.iceServers && data.iceServers.length > 0) {
        return data.iceServers;
      }
    }
  } catch {
    // fallback to default Google STUN
  }
  return localServers;
}

export function generateCallId(): string {
  return `call_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function createCallSession(params: {
  callId?: string;
  chatId: string;
  callerId: string;
  callerName: string;
  callerAvatar?: string;
  calleeId: string;
  calleeName: string;
  calleeAvatar?: string;
  type: CallMode;
  offer?: { type: RTCSdpType; sdp: string };
}): Promise<CallSession> {
  const now = Date.now();
  const id = params.callId ?? generateCallId();

  const session: CallSession = {
    id,
    chatId: params.chatId,
    callerId: params.callerId,
    calleeId: params.calleeId,
    callerName: params.callerName,
    callerAvatar: params.callerAvatar,
    callerPhotoURL: params.callerAvatar,
    calleeName: params.calleeName,
    calleeAvatar: params.calleeAvatar,
    calleePhotoURL: params.calleeAvatar,
    type: params.type,
    mode: params.type,
    status: "ringing",
    ...(params.offer ? { offer: params.offer } : {}),
    createdAt: now,
    startedAt: now,
  };

  if (isDemoMode) {
    await mutateDemoState((draft) => {
      draft.calls[id] = session;
      draft.iceCandidates[id] = { caller: [], callee: [] };
    });
    return session;
  }

  const fb = getFirebaseServices();
  if (!fb) return session;

  const incomingPayload: IncomingCallPayload = {
    callId: id,
    callerId: params.callerId,
    callerName: params.callerName,
    callerAvatar: params.callerAvatar ?? "",
    type: params.type,
    chatId: params.chatId,
    createdAt: now,
  };

  const incomingRef = rtdbRef(fb.db, `incomingCalls/${params.calleeId}`);
  const callRef = rtdbRef(fb.db, `calls/${id}`);

  await rtdbSet(callRef, stripUndefined(session));
  await rtdbSet(incomingRef, stripUndefined(incomingPayload));

  // If caller disconnects abruptly while ringing, clean up incoming call
  void onDisconnect(incomingRef).remove();

  return session;
}

export async function getCallSessionById(
  callId: string
): Promise<CallSession | null> {
  if (!callId) return null;

  if (isDemoMode) {
    const state = await getDemoState();
    return state.calls[callId] ?? null;
  }

  const fb = getFirebaseServices();
  if (!fb) return null;

  const snap = await get(rtdbRef(fb.db, `calls/${callId}`));
  if (!snap.exists()) return null;
  const raw = snap.val() as CallSession;
  return {
    ...raw,
    id: raw.id || callId,
    type: raw.type || raw.mode || "audio",
    mode: raw.mode || raw.type || "audio",
  };
}

export async function clearIncomingCall(calleeUid: string): Promise<void> {
  if (!calleeUid || isDemoMode) return;
  const fb = getFirebaseServices();
  if (!fb) return;
  await rtdbRemove(rtdbRef(fb.db, `incomingCalls/${calleeUid}`)).catch(() => {});
}

export async function updateCallSession(
  callId: string,
  patch: Partial<CallSession>
): Promise<void> {
  if (isDemoMode) {
    await mutateDemoState((draft) => {
      if (draft.calls[callId]) {
        draft.calls[callId] = { ...draft.calls[callId], ...patch };
      }
    });
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;
  await rtdbUpdate(rtdbRef(fb.db, `calls/${callId}`), stripUndefined(patch));
}

export async function acceptCallSignal(params: {
  callId: string;
  calleeUid: string;
  answer?: { type: RTCSdpType; sdp: string };
}): Promise<void> {
  const { callId, calleeUid, answer } = params;
  const now = Date.now();

  await updateCallSession(callId, {
    status: "accepted",
    connectedAt: now,
    ...(answer ? { answer } : {}),
  });
  await clearIncomingCall(calleeUid);
}

export async function finishCallSession(params: {
  session: CallSession;
  finalStatus: Extract<CallStatus, "ended" | "rejected" | "missed" | "busy">;
  currentUid: string;
  logToChat: boolean;
}): Promise<void> {
  const { session, finalStatus, currentUid, logToChat } = params;
  const now = Date.now();
  const mode = session.type || session.mode || "audio";
  const durationSec =
    finalStatus === "ended" && session.connectedAt
      ? Math.max(1, Math.round((now - session.connectedAt) / 1000))
      : 0;

  await updateCallSession(session.id, {
    status: finalStatus,
    endedAt: now,
  }).catch(() => {});

  await clearIncomingCall(session.calleeId);

  const mappedStatus = finalStatus === "ended" ? "completed" : finalStatus;
  const labelCap = mode === "video" ? "Görüntülü arama" : "Sesli arama";
  const labelLower = mode === "video" ? "görüntülü arama" : "sesli arama";

  const summaryText =
    mappedStatus === "completed" && durationSec > 0
      ? `${labelCap} • ${formatDuration(durationSec)}`
      : mappedStatus === "missed"
        ? `Cevapsız ${labelLower}`
        : mappedStatus === "rejected"
          ? `Reddedilen ${labelLower}`
          : mappedStatus === "busy"
            ? `Meşgul (${labelLower})`
            : `${labelCap} sonlandı`;

  if (logToChat) {
    await sendCallSystemMessage({
      chatId: session.chatId,
      senderId: session.callerId,
      callMeta: {
        callId: session.id,
        mode,
        status: mappedStatus,
        durationSec,
        callerId: session.callerId,
      },
      summaryText,
    }).catch(() => {});
  }

  const isOutgoing = session.callerId === currentUid;
  const historyItem: CallHistoryItem = {
    id: session.id,
    chatId: session.chatId,
    peerId: isOutgoing ? session.calleeId : session.callerId,
    peerName: isOutgoing ? session.calleeName : session.callerName,
    peerPhotoURL: isOutgoing
      ? session.calleeAvatar || session.calleePhotoURL
      : session.callerAvatar || session.callerPhotoURL,
    direction: isOutgoing ? "outgoing" : "incoming",
    mode,
    status: mappedStatus,
    durationSec,
    createdAt: now,
  };

  if (isDemoMode) {
    await mutateDemoState((draft) => {
      draft.callHistory = [
        historyItem,
        ...draft.callHistory.filter((h) => h.id !== historyItem.id),
      ].slice(0, 50);
    });
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;
  await rtdbSet(
    rtdbRef(fb.db, `callHistory/${currentUid}/${session.id}`),
    stripUndefined(historyItem)
  ).catch(() => {});
}

export async function addIceCandidateSignal(
  callId: string,
  role: "caller" | "callee",
  candidate: RTCIceCandidateInit
): Promise<void> {
  const cleanCandidate: RTCIceCandidateInit = {
    candidate: candidate.candidate ?? "",
    sdpMid: candidate.sdpMid ?? null,
    sdpMLineIndex: candidate.sdpMLineIndex ?? null,
    ...(candidate.usernameFragment
      ? { usernameFragment: candidate.usernameFragment }
      : {}),
  };

  if (isDemoMode) {
    await mutateDemoState((draft) => {
      if (!draft.iceCandidates[callId]) {
        draft.iceCandidates[callId] = { caller: [], callee: [] };
      }
      draft.iceCandidates[callId][role].push(cleanCandidate);
    });
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;
  await rtdbPush(
    rtdbRef(fb.db, `calls/${callId}/${role}Candidates`),
    stripUndefined(cleanCandidate)
  );
}

export function subscribeCallSession(
  callId: string,
  onUpdate: (session: CallSession | null) => void
): () => void {
  if (isDemoMode) {
    return subscribeDemoState(() => {
      void getDemoState().then((s) => onUpdate(s.calls[callId] ?? null));
    });
  }

  const fb = getFirebaseServices();
  if (!fb) return () => {};

  return onValue(rtdbRef(fb.db, `calls/${callId}`), (snap) => {
    if (!snap.exists()) {
      onUpdate(null);
      return;
    }
    const raw = snap.val() as CallSession;
    onUpdate({
      ...raw,
      id: raw.id || callId,
      type: raw.type || raw.mode || "audio",
      mode: raw.mode || raw.type || "audio",
    });
  });
}

export function subscribeRemoteIceCandidates(
  callId: string,
  remoteRole: "caller" | "callee",
  onCandidate: (candidate: RTCIceCandidateInit) => void
): () => void {
  if (isDemoMode) {
    let seen = 0;
    return subscribeDemoState(() => {
      void getDemoState().then((s) => {
        const list = s.iceCandidates[callId]?.[remoteRole] ?? [];
        while (seen < list.length) {
          onCandidate(list[seen]);
          seen++;
        }
      });
    });
  }

  const fb = getFirebaseServices();
  if (!fb) return () => {};

  return onChildAdded(
    rtdbRef(fb.db, `calls/${callId}/${remoteRole}Candidates`),
    (snap) => {
      const val = snap.val() as RTCIceCandidateInit | null;
      if (val && val.candidate) onCandidate(val);
    }
  );
}

export function subscribeIncomingCall(
  myUid: string,
  onIncoming: (payload: IncomingCallPayload | null) => void
): () => void {
  if (!myUid) return () => {};

  if (isDemoMode) {
    return subscribeDemoState(() => {
      void getDemoState().then((s) => {
        const incoming = Object.values(s.calls).find(
          (c) => c.calleeId === myUid && c.status === "ringing"
        );
        if (!incoming) {
          onIncoming(null);
          return;
        }
        onIncoming({
          callId: incoming.id,
          callerId: incoming.callerId,
          callerName: incoming.callerName,
          callerAvatar: incoming.callerAvatar || incoming.callerPhotoURL,
          type: incoming.type || incoming.mode,
          chatId: incoming.chatId,
          createdAt: incoming.createdAt || incoming.startedAt,
        });
      });
    });
  }

  const fb = getFirebaseServices();
  if (!fb) return () => {};

  return onValue(rtdbRef(fb.db, `incomingCalls/${myUid}`), (snap) => {
    if (!snap.exists()) {
      onIncoming(null);
      return;
    }
    const payload = snap.val() as IncomingCallPayload | null;
    if (!payload?.callId) {
      onIncoming(null);
      return;
    }
    // Ignore stale incoming calls older than 60s
    if (Date.now() - (payload.createdAt || 0) > 65_000) {
      void clearIncomingCall(myUid);
      onIncoming(null);
      return;
    }
    onIncoming(payload);
  });
}

export function subscribeCallHistory(
  myUid: string,
  onHistory: (items: CallHistoryItem[]) => void
): () => void {
  if (isDemoMode) {
    return subscribeDemoState(() => {
      void getDemoState().then((s) => {
        onHistory([...s.callHistory].sort((a, b) => b.createdAt - a.createdAt));
      });
    });
  }

  const fb = getFirebaseServices();
  if (!fb) {
    onHistory([]);
    return () => {};
  }

  return onValue(rtdbRef(fb.db, `callHistory/${myUid}`), (snap) => {
    const val = snap.val() as Record<string, CallHistoryItem> | null;
    const list = val
      ? Object.values(val).sort((a, b) => b.createdAt - a.createdAt)
      : [];
    onHistory(list);
  });
}

export async function simulateIncomingDemoCall(
  myUid: string,
  myName: string,
  mode: CallMode
): Promise<void> {
  if (!isDemoMode) return;
  const state = await getDemoState();
  const caller =
    state.users["demo-selin"] ??
    Object.values(state.users).find((u) => u.uid !== myUid);
  if (!caller) return;

  await createCallSession({
    chatId: "dm_demo-me_demo-selin",
    callerId: caller.uid,
    callerName: caller.displayName,
    callerAvatar: caller.photoURL,
    calleeId: myUid,
    calleeName: myName,
    type: mode,
  });
}
