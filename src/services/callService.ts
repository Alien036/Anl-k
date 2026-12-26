import {
  onChildAdded,
  onValue,
  push as rtdbPush,
  ref as rtdbRef,
  remove as rtdbRemove,
  set as rtdbSet,
  update as rtdbUpdate,
} from "firebase/database";
import { getFirebaseServices, isDemoMode } from "@/lib/firebase";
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
} from "@/types/chat";

export async function fetchIceServers(): Promise<RTCIceServer[]> {
  try {
    const res = await fetch("/api/turn");
    if (res.ok) {
      const data = (await res.json()) as { iceServers?: RTCIceServer[] };
      if (data.iceServers && data.iceServers.length > 0) {
        return data.iceServers;
      }
    }
  } catch {
    // fallback to public Google STUN
  }
  return [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];
}

export async function createCallSession(params: {
  chatId: string;
  callerId: string;
  callerName: string;
  callerPhotoURL?: string;
  calleeId: string;
  calleeName: string;
  calleePhotoURL?: string;
  mode: CallMode;
  offer?: RTCSessionDescriptionInit;
}): Promise<CallSession> {
  const now = Date.now();
  const id = `call_${now}_${Math.random().toString(36).slice(2, 7)}`;

  const session: CallSession = {
    id,
    chatId: params.chatId,
    callerId: params.callerId,
    calleeId: params.calleeId,
    callerName: params.callerName,
    callerPhotoURL: params.callerPhotoURL,
    calleeName: params.calleeName,
    calleePhotoURL: params.calleePhotoURL,
    mode: params.mode,
    status: "ringing",
    offer: params.offer,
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

  await rtdbSet(rtdbRef(fb.db, `calls/${id}`), session);
  await rtdbSet(rtdbRef(fb.db, `userIncomingCalls/${params.calleeId}/${id}`), {
    callId: id,
    startedAt: now,
  });
  return session;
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
  await rtdbUpdate(rtdbRef(fb.db, `calls/${callId}`), patch);
}

export async function finishCallSession(
  session: CallSession,
  finalStatus: Extract<CallStatus, "ended" | "rejected" | "missed" | "busy">,
  currentUid: string
): Promise<void> {
  const now = Date.now();
  const durationSec =
    finalStatus === "ended" && session.connectedAt
      ? Math.max(1, Math.round((now - session.connectedAt) / 1000))
      : 0;

  await updateCallSession(session.id, {
    status: finalStatus,
    endedAt: now,
  });

  const mappedStatus = finalStatus === "ended" ? "completed" : finalStatus;
  const labelMode = session.mode === "video" ? "Görüntülü arama" : "Sesli arama";
  const summaryText =
    mappedStatus === "completed"
      ? `${labelMode} • ${formatDuration(durationSec)}`
      : mappedStatus === "missed"
        ? `Cevapsız ${labelMode.toLowerCase()}`
        : mappedStatus === "rejected"
          ? `Reddedilen ${labelMode.toLowerCase()}`
          : `Meşgul (${labelMode.toLowerCase()})`;

  await sendCallSystemMessage({
    chatId: session.chatId,
    senderId: session.callerId,
    callMeta: {
      callId: session.id,
      mode: session.mode,
      status: mappedStatus,
      durationSec,
      callerId: session.callerId,
    },
    summaryText,
  });

  const isOutgoing = session.callerId === currentUid;
  const historyItem: CallHistoryItem = {
    id: session.id,
    chatId: session.chatId,
    peerId: isOutgoing ? session.calleeId : session.callerId,
    peerName: isOutgoing ? session.calleeName : session.callerName,
    peerPhotoURL: isOutgoing ? session.calleePhotoURL : session.callerPhotoURL,
    direction: isOutgoing ? "outgoing" : "incoming",
    mode: session.mode,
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
  await rtdbRemove(
    rtdbRef(fb.db, `userIncomingCalls/${session.calleeId}/${session.id}`)
  ).catch(() => {});
  await rtdbSet(
    rtdbRef(fb.db, `callHistory/${currentUid}/${session.id}`),
    historyItem
  ).catch(() => {});
}

export async function addIceCandidateSignal(
  callId: string,
  role: "caller" | "callee",
  candidate: RTCIceCandidateInit
): Promise<void> {
  if (isDemoMode) {
    await mutateDemoState((draft) => {
      if (!draft.iceCandidates[callId]) {
        draft.iceCandidates[callId] = { caller: [], callee: [] };
      }
      draft.iceCandidates[callId][role].push(candidate);
    });
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) return;
  await rtdbPush(
    rtdbRef(fb.db, `calls/${callId}/${role}Candidates`),
    candidate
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
    onUpdate((snap.val() as CallSession | null) ?? null);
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
      if (val) onCandidate(val);
    }
  );
}

export function subscribeIncomingCalls(
  myUid: string,
  onIncoming: (session: CallSession | null) => void
): () => void {
  if (!myUid) return () => {};

  if (isDemoMode) {
    return subscribeDemoState(() => {
      void getDemoState().then((s) => {
        const incoming = Object.values(s.calls).find(
          (c) => c.calleeId === myUid && c.status === "ringing"
        );
        onIncoming(incoming ?? null);
      });
    });
  }

  const fb = getFirebaseServices();
  if (!fb) return () => {};

  return onValue(rtdbRef(fb.db, `userIncomingCalls/${myUid}`), (snap) => {
    const val = snap.val() as Record<
      string,
      { callId: string; startedAt: number }
    > | null;
    if (!val) {
      onIncoming(null);
      return;
    }
    const latest = Object.values(val).sort((a, b) => b.startedAt - a.startedAt)[0];
    if (!latest) {
      onIncoming(null);
      return;
    }
    const unsubOne = onValue(
      rtdbRef(fb.db, `calls/${latest.callId}`),
      (callSnap) => {
        const session = callSnap.val() as CallSession | null;
        if (session && session.status === "ringing") {
          onIncoming(session);
        } else {
          onIncoming(null);
        }
        unsubOne();
      }
    );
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
    callerPhotoURL: caller.photoURL,
    calleeId: myUid,
    calleeName: myName,
    mode,
  });
}
