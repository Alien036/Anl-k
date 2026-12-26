"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  acceptCallSignal,
  addIceCandidateSignal,
  clearIncomingCall,
  createCallSession,
  fetchIceServers,
  finishCallSession,
  generateCallId,
  getCallSessionById,
  subscribeCallSession,
  subscribeIncomingCall,
  subscribeRemoteIceCandidates,
  updateCallSession,
} from "@/services/callService";
import { isDemoMode } from "@/lib/firebase";
import type {
  CallMode,
  CallSession,
  IncomingCallPayload,
  UserProfile,
} from "@/types/chat";

const NO_ANSWER_TIMEOUT_MS = 45_000;

export interface AudioOutputOption {
  deviceId: string;
  label: string;
}

export interface StartCallParams {
  chatId: string;
  peer: Pick<UserProfile, "uid" | "displayName" | "photoURL">;
  mode: CallMode;
}

export interface UseWebRTCReturn {
  activeCall: CallSession | null;
  incomingCall: IncomingCallPayload | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  isMuted: boolean;
  isCameraOff: boolean;
  isSpeakerOn: boolean;
  remoteVolume: number;
  audioOutputs: AudioOutputOption[];
  selectedAudioOutputId: string;
  sinkIdSupported: boolean;
  audioOutputHint: string | null;
  facingMode: "user" | "environment";
  durationSec: number;
  connectionLabel: string;
  mediaWarning: string | null;
  callError: string | null;
  clearCallError: () => void;
  startCall: (params: StartCallParams) => Promise<void>;
  acceptCall: () => Promise<void>;
  rejectCall: () => Promise<void>;
  busyCall: () => Promise<void>;
  endCall: () => Promise<void>;
  toggleMute: () => void;
  toggleCamera: () => void;
  switchCamera: () => Promise<void>;
  toggleSpeaker: () => void;
  setAudioOutput: (deviceId: string) => void;
}

function getTurkishMediaError(err: unknown): string {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "Sesli ve görüntülü arama için güvenli HTTPS bağlantısı (veya localhost) gereklidir.";
  }
  const name =
    err instanceof DOMException
      ? err.name
      : typeof err === "object" && err !== null && "name" in err
        ? String((err as { name: unknown }).name)
        : "";

  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return "Mikrofon veya kamera izni reddedildi. Tarayıcı adres çubuğundan izin verip tekrar deneyin.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "Kullanılabilir mikrofon veya kamera cihazı bulunamadı.";
    case "NotReadableError":
    case "TrackStartError":
      return "Mikrofon veya kamera şu anda başka bir uygulama tarafından kullanılıyor.";
    case "OverconstrainedError":
      return "Kamera ayarları cihazınız tarafından desteklenmiyor.";
    default:
      return "Mikrofon/kamera erişimi başlatılamadı. Lütfen tarayıcı izinlerinizi kontrol edin.";
  }
}

function formatAudioOutputLabel(device: MediaDeviceInfo, index: number): string {
  const raw = device.label?.trim();
  if (raw) {
    const lower = raw.toLowerCase();
    if (device.deviceId === "default") {
      return `Varsayılan (${raw.replace(/^default\s*-\s*/i, "")})`;
    }
    if (lower.includes("speaker") || lower.includes("hoparlör")) {
      return `Hoparlör (${raw})`;
    }
    return raw;
  }
  if (device.deviceId === "default") return "Varsayılan / Ahize";
  if (device.deviceId === "communications") return "İletişim / Ahize";
  return index === 0 ? "Hoparlör" : `Ses Çıkışı ${index + 1}`;
}

export function useWebRTC(currentUser: UserProfile | null): UseWebRTCReturn {
  const [activeCall, setActiveCall] = useState<CallSession | null>(null);
  const [incomingCall, setIncomingCall] = useState<IncomingCallPayload | null>(
    null
  );
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [remoteVolume, setRemoteVolume] = useState(1);
  const [audioOutputs, setAudioOutputs] = useState<AudioOutputOption[]>([]);
  const [selectedAudioOutputId, setSelectedAudioOutputId] = useState("default");
  const [sinkIdSupported, setSinkIdSupported] = useState(false);
  const [audioOutputHint, setAudioOutputHint] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [durationSec, setDurationSec] = useState(0);
  const [mediaWarning, setMediaWarning] = useState<string | null>(null);
  const [callError, setCallError] = useState<string | null>(null);
  const [peerConnState, setPeerConnState] =
    useState<RTCPeerConnectionState>("new");

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const activeCallRef = useRef<CallSession | null>(null);
  const noAnswerTimerRef = useRef<number | null>(null);
  const demoTimerRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const unsubCallRef = useRef<(() => void) | null>(null);
  const unsubIceRef = useRef<(() => void) | null>(null);
  const remoteDescSetRef = useRef(false);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const appliedAnswerRef = useRef(false);
  const loggedCallsRef = useRef<Set<string>>(new Set());

  activeCallRef.current = activeCall;

  const refreshAudioOutputs = useCallback(async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.enumerateDevices
    ) {
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const outputs = devices
        .filter((d) => d.kind === "audiooutput")
        .map((d, idx) => ({
          deviceId: d.deviceId || `output-${idx}`,
          label: formatAudioOutputLabel(d, idx),
        }));
      setAudioOutputs(outputs);
      setSelectedAudioOutputId((curr) => {
        if (outputs.length === 0) return "default";
        if (outputs.some((o) => o.deviceId === curr)) return curr;
        return outputs[0].deviceId;
      });
    } catch {
      // ignore enumeration restriction
    }
  }, []);

  // Detect setSinkId capability and subscribe to live devicechange events
  useEffect(() => {
    if (typeof window === "undefined") return;
    const proto = HTMLMediaElement.prototype as HTMLMediaElement & {
      setSinkId?: (id: string) => Promise<void>;
    };
    setSinkIdSupported(typeof proto.setSinkId === "function");

    void refreshAudioOutputs();

    const md = navigator.mediaDevices;
    if (!md?.addEventListener) return;
    const onDeviceChange = () => {
      void refreshAudioOutputs();
    };
    md.addEventListener("devicechange", onDeviceChange);
    return () => {
      md.removeEventListener("devicechange", onDeviceChange);
    };
  }, [refreshAudioOutputs]);

  const flashAudioHint = useCallback((text: string) => {
    setAudioOutputHint(text);
    if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => {
      setAudioOutputHint(null);
    }, 3800);
  }, []);

  const clearTimers = useCallback(() => {
    if (noAnswerTimerRef.current) {
      window.clearTimeout(noAnswerTimerRef.current);
      noAnswerTimerRef.current = null;
    }
    if (demoTimerRef.current) {
      window.clearTimeout(demoTimerRef.current);
      demoTimerRef.current = null;
    }
  }, []);

  const cleanupPeer = useCallback(() => {
    clearTimers();
    unsubCallRef.current?.();
    unsubCallRef.current = null;
    unsubIceRef.current?.();
    unsubIceRef.current = null;

    remoteDescSetRef.current = false;
    pendingCandidatesRef.current = [];
    appliedAnswerRef.current = false;

    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.oniceconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }

    setLocalStream(null);
    setRemoteStream(null);
    setIsMuted(false);
    setIsCameraOff(false);
    setIsSpeakerOn(true);
    setRemoteVolume(1);
    setDurationSec(0);
    setMediaWarning(null);
    setAudioOutputHint(null);
    setPeerConnState("new");
  }, [clearTimers]);

  // Only end call when the tab/window is actually closing (pagehide / beforeunload), NEVER on visibilitychange
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handlePageClosing = (event: PageTransitionEvent | BeforeUnloadEvent) => {
      if ("persisted" in event && event.persisted) return;
      const current = activeCallRef.current;
      if (!current || !currentUser) return;
      const finalStatus =
        current.status === "ringing" && current.callerId === currentUser.uid
          ? "missed"
          : "ended";
      void updateCallSession(current.id, {
        status: finalStatus,
        endedAt: Date.now(),
      });
      void clearIncomingCall(current.calleeId);
    };

    window.addEventListener("pagehide", handlePageClosing);
    window.addEventListener("beforeunload", handlePageClosing);
    return () => {
      window.removeEventListener("pagehide", handlePageClosing);
      window.removeEventListener("beforeunload", handlePageClosing);
    };
  }, [currentUser]);

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
      cleanupPeer();
    };
  }, [cleanupPeer]);

  // Continuously listen for incomingCalls/{myUid}
  useEffect(() => {
    if (!currentUser?.uid) return;
    return subscribeIncomingCall(currentUser.uid, (payload) => {
      if (!payload) {
        setIncomingCall(null);
        return;
      }
      if (
        activeCallRef.current &&
        activeCallRef.current.id !== payload.callId
      ) {
        void (async () => {
          const full = await getCallSessionById(payload.callId);
          if (full) {
            await finishCallSession({
              session: full,
              finalStatus: "busy",
              currentUid: currentUser.uid,
              logToChat: true,
            });
          } else {
            await clearIncomingCall(currentUser.uid);
          }
        })();
        return;
      }
      setIncomingCall(payload);
    });
  }, [currentUser?.uid]);

  // Live duration timer once accepted/connected
  useEffect(() => {
    if (
      !activeCall ||
      (activeCall.status !== "accepted" && activeCall.status !== "connected")
    ) {
      return;
    }
    const startAt = activeCall.connectedAt || Date.now();
    const tick = () => {
      setDurationSec(Math.max(0, Math.floor((Date.now() - startAt) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeCall]);

  const flushPendingCandidates = useCallback(async () => {
    const pc = pcRef.current;
    if (!pc || !remoteDescSetRef.current) return;
    const queued = [...pendingCandidatesRef.current];
    pendingCandidatesRef.current = [];
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale candidates
      }
    }
  }, []);

  const acquireMedia = useCallback(
    async (
      mode: CallMode,
      facing: "user" | "environment"
    ): Promise<MediaStream | null> => {
      setMediaWarning(null);
      setCallError(null);

      if (typeof window !== "undefined" && !window.isSecureContext) {
        const msg =
          "Sesli ve görüntülü arama için güvenli HTTPS bağlantısı (veya localhost) gereklidir.";
        setCallError(msg);
        return null;
      }

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        const msg = "Tarayıcınız kamera ve mikrofon erişimini desteklemiyor.";
        setCallError(msg);
        return null;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video:
            mode === "video"
              ? {
                  facingMode: facing,
                  width: { ideal: 1280 },
                  height: { ideal: 720 },
                }
              : false,
        });
        localStreamRef.current = stream;
        setLocalStream(stream);
        setIsCameraOff(mode !== "video");
        // Re-enumerate audiooutput devices now that permission is granted so real device names appear
        void refreshAudioOutputs();
        return stream;
      } catch (err) {
        if (mode === "video") {
          try {
            const audioOnly = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true },
              video: false,
            });
            localStreamRef.current = audioOnly;
            setLocalStream(audioOnly);
            setIsCameraOff(true);
            setMediaWarning(
              "Kamera başlatılamadı; arama yalnızca ses ile devam ediyor."
            );
            void refreshAudioOutputs();
            return audioOnly;
          } catch (audioErr) {
            if (isDemoMode) {
              setMediaWarning(
                "Mikrofon/kamera erişimi yok (Demo simülasyon modu)."
              );
              return null;
            }
            setCallError(getTurkishMediaError(audioErr));
            return null;
          }
        }

        if (isDemoMode) {
          setMediaWarning("Mikrofon erişimi yok (Demo simülasyon modu).");
          return null;
        }
        setCallError(getTurkishMediaError(err));
        return null;
      }
    },
    [refreshAudioOutputs]
  );

  const setupPeerConnection = useCallback(
    async (
      callId: string,
      localRole: "caller" | "callee",
      stream: MediaStream | null
    ) => {
      const iceServers = await fetchIceServers();
      const pc = new RTCPeerConnection({ iceServers });
      pcRef.current = pc;

      const remote = new MediaStream();
      setRemoteStream(remote);

      if (stream) {
        for (const track of stream.getTracks()) {
          pc.addTrack(track, stream);
        }
      }

      pc.ontrack = (event) => {
        const tracks =
          event.streams[0]?.getTracks() ??
          (event.track ? [event.track] : []);
        for (const track of tracks) {
          if (!remote.getTrackById(track.id)) {
            remote.addTrack(track);
          }
        }
        setRemoteStream(new MediaStream(remote.getTracks()));
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void addIceCandidateSignal(
            callId,
            localRole,
            event.candidate.toJSON()
          );
        }
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        setPeerConnState(st);

        if (st === "connected") {
          clearTimers();
          void updateCallSession(callId, {
            status: "connected",
            connectedAt: activeCallRef.current?.connectedAt ?? Date.now(),
          });
        } else if (st === "disconnected") {
          void updateCallSession(callId, { status: "reconnecting" });
        } else if (st === "failed") {
          const current = activeCallRef.current;
          if (current && currentUser) {
            const shouldLog = !loggedCallsRef.current.has(current.id);
            loggedCallsRef.current.add(current.id);
            cleanupPeer();
            setActiveCall(null);
            void finishCallSession({
              session: current,
              finalStatus: "ended",
              currentUid: currentUser.uid,
              logToChat: shouldLog,
            });
          }
        }
      };

      const remoteRole = localRole === "caller" ? "callee" : "caller";
      unsubIceRef.current = subscribeRemoteIceCandidates(
        callId,
        remoteRole,
        (candidate) => {
          if (remoteDescSetRef.current && pcRef.current) {
            void pcRef.current
              .addIceCandidate(new RTCIceCandidate(candidate))
              .catch(() => {});
          } else {
            pendingCandidatesRef.current.push(candidate);
          }
        }
      );

      return pc;
    },
    [cleanupPeer, clearTimers, currentUser]
  );

  const attachSessionListener = useCallback(
    (callId: string, isCaller: boolean) => {
      unsubCallRef.current?.();
      unsubCallRef.current = subscribeCallSession(callId, (updated) => {
        if (!updated) return;
        setActiveCall(updated);

        if (
          updated.status === "accepted" ||
          updated.status === "connected"
        ) {
          clearTimers();
        }

        if (
          isCaller &&
          updated.answer?.sdp &&
          pcRef.current &&
          !appliedAnswerRef.current
        ) {
          appliedAnswerRef.current = true;
          void pcRef.current
            .setRemoteDescription(new RTCSessionDescription(updated.answer))
            .then(() => {
              remoteDescSetRef.current = true;
              return flushPendingCandidates();
            })
            .catch(() => {});
        }

        if (
          updated.status === "ended" ||
          updated.status === "rejected" ||
          updated.status === "missed" ||
          updated.status === "busy"
        ) {
          cleanupPeer();
          window.setTimeout(() => {
            setActiveCall((curr) => (curr?.id === callId ? null : curr));
          }, 1100);
        }
      });
    },
    [cleanupPeer, clearTimers, flushPendingCandidates]
  );

  const startCall = useCallback(
    async ({ chatId, peer, mode }: StartCallParams) => {
      if (!currentUser) return;
      cleanupPeer();
      setFacingMode("user");

      const stream = await acquireMedia(mode, "user");
      if (!stream && !isDemoMode) {
        return;
      }

      const callId = generateCallId();
      const pc = await setupPeerConnection(callId, "caller", stream);

      let offer: { type: RTCSdpType; sdp: string } | undefined;
      try {
        const desc = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: mode === "video",
        });
        await pc.setLocalDescription(desc);
        if (desc.sdp) {
          offer = { type: desc.type, sdp: desc.sdp };
        }
      } catch {
        setCallError("WebRTC bağlantısı başlatılamadı.");
        cleanupPeer();
        return;
      }

      const session = await createCallSession({
        callId,
        chatId,
        callerId: currentUser.uid,
        callerName: currentUser.displayName,
        callerAvatar: currentUser.photoURL,
        calleeId: peer.uid,
        calleeName: peer.displayName,
        calleeAvatar: peer.photoURL,
        type: mode,
        offer,
      });

      setActiveCall(session);
      attachSessionListener(session.id, true);

      noAnswerTimerRef.current = window.setTimeout(() => {
        const curr = activeCallRef.current;
        if (curr && curr.id === session.id && curr.status === "ringing") {
          const shouldLog = !loggedCallsRef.current.has(curr.id);
          loggedCallsRef.current.add(curr.id);
          cleanupPeer();
          setActiveCall(null);
          void finishCallSession({
            session: curr,
            finalStatus: "missed",
            currentUid: currentUser.uid,
            logToChat: shouldLog,
          });
        }
      }, NO_ANSWER_TIMEOUT_MS);

      if (isDemoMode) {
        demoTimerRef.current = window.setTimeout(() => {
          if (
            activeCallRef.current?.id === session.id &&
            activeCallRef.current.status === "ringing"
          ) {
            void updateCallSession(session.id, {
              status: "connected",
              connectedAt: Date.now(),
            });
          }
        }, 2200);
      }
    },
    [
      acquireMedia,
      attachSessionListener,
      cleanupPeer,
      currentUser,
      setupPeerConnection,
    ]
  );

  const acceptCall = useCallback(async () => {
    if (!incomingCall || !currentUser) return;
    const payload = incomingCall;
    setIncomingCall(null);
    cleanupPeer();
    setFacingMode("user");

    const fullSession = await getCallSessionById(payload.callId);
    if (!fullSession || fullSession.status !== "ringing") {
      await clearIncomingCall(currentUser.uid);
      setCallError("Arama artık aktif değil.");
      return;
    }

    const stream = await acquireMedia(payload.type, "user");
    if (!stream && !isDemoMode) {
      await finishCallSession({
        session: fullSession,
        finalStatus: "rejected",
        currentUid: currentUser.uid,
        logToChat: true,
      });
      return;
    }

    const pc = await setupPeerConnection(fullSession.id, "callee", stream);

    let answer: { type: RTCSdpType; sdp: string } | undefined;
    if (fullSession.offer?.sdp) {
      try {
        await pc.setRemoteDescription(
          new RTCSessionDescription(fullSession.offer)
        );
        remoteDescSetRef.current = true;
        await flushPendingCandidates();

        const desc = await pc.createAnswer();
        await pc.setLocalDescription(desc);
        if (desc.sdp) {
          answer = { type: desc.type, sdp: desc.sdp };
        }
      } catch {
        setCallError("Aramaya bağlanılırken hata oluştu.");
        cleanupPeer();
        await finishCallSession({
          session: fullSession,
          finalStatus: "ended",
          currentUid: currentUser.uid,
          logToChat: false,
        });
        return;
      }
    }

    const now = Date.now();
    await acceptCallSignal({
      callId: fullSession.id,
      calleeUid: currentUser.uid,
      answer,
    });

    setActiveCall({
      ...fullSession,
      status: answer ? "accepted" : "connected",
      answer,
      connectedAt: now,
    });
    attachSessionListener(fullSession.id, false);
  }, [
    acquireMedia,
    attachSessionListener,
    cleanupPeer,
    currentUser,
    flushPendingCandidates,
    incomingCall,
    setupPeerConnection,
  ]);

  const rejectCall = useCallback(async () => {
    if (!incomingCall || !currentUser) return;
    const payload = incomingCall;
    setIncomingCall(null);

    const fullSession = await getCallSessionById(payload.callId);
    await clearIncomingCall(currentUser.uid);
    if (fullSession) {
      const shouldLog = !loggedCallsRef.current.has(fullSession.id);
      loggedCallsRef.current.add(fullSession.id);
      await finishCallSession({
        session: fullSession,
        finalStatus: "rejected",
        currentUid: currentUser.uid,
        logToChat: shouldLog,
      });
    }
  }, [currentUser, incomingCall]);

  const busyCall = useCallback(async () => {
    if (!incomingCall || !currentUser) return;
    const payload = incomingCall;
    setIncomingCall(null);

    const fullSession = await getCallSessionById(payload.callId);
    await clearIncomingCall(currentUser.uid);
    if (fullSession) {
      const shouldLog = !loggedCallsRef.current.has(fullSession.id);
      loggedCallsRef.current.add(fullSession.id);
      await finishCallSession({
        session: fullSession,
        finalStatus: "busy",
        currentUid: currentUser.uid,
        logToChat: shouldLog,
      });
    }
  }, [currentUser, incomingCall]);

  const endCall = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current || !currentUser) {
      cleanupPeer();
      setActiveCall(null);
      return;
    }

    const finalStatus =
      current.status === "ringing" && current.callerId === currentUser.uid
        ? "missed"
        : "ended";
    const shouldLog = !loggedCallsRef.current.has(current.id);
    loggedCallsRef.current.add(current.id);

    cleanupPeer();
    setActiveCall(null);

    await finishCallSession({
      session: current,
      finalStatus,
      currentUid: currentUser.uid,
      logToChat: shouldLog,
    });
  }, [cleanupPeer, currentUser]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (localStreamRef.current) {
        for (const t of localStreamRef.current.getAudioTracks()) {
          t.enabled = !next;
        }
      }
      return next;
    });
  }, []);

  const toggleCamera = useCallback(() => {
    setIsCameraOff((prev) => {
      const next = !prev;
      if (localStreamRef.current) {
        for (const t of localStreamRef.current.getVideoTracks()) {
          t.enabled = !next;
        }
      }
      return next;
    });
  }, []);

  const switchCamera = useCallback(async () => {
    const nextFacing = facingMode === "user" ? "environment" : "user";
    setFacingMode(nextFacing);
    if (!localStreamRef.current || !navigator.mediaDevices?.getUserMedia) return;

    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
      });
      const newVideoTrack = nextStream.getVideoTracks()[0];
      if (!newVideoTrack) return;

      const oldTrack = localStreamRef.current.getVideoTracks()[0];
      if (oldTrack) {
        oldTrack.stop();
        localStreamRef.current.removeTrack(oldTrack);
      }
      localStreamRef.current.addTrack(newVideoTrack);

      const sender = pcRef.current
        ?.getSenders()
        .find((s) => s.track?.kind === "video");
      if (sender) {
        await sender.replaceTrack(newVideoTrack);
      }
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
    } catch {
      // single camera device
    }
  }, [facingMode]);

  const setAudioOutput = useCallback(
    (deviceId: string) => {
      setSelectedAudioOutputId(deviceId);
      setIsSpeakerOn(true);
      setRemoteVolume(1);
      const found = audioOutputs.find((o) => o.deviceId === deviceId);
      if (found) {
        flashAudioHint(`Ses çıkışı: ${found.label}`);
      }
    },
    [audioOutputs, flashAudioHint]
  );

  const toggleSpeaker = useCallback(() => {
    // If browser supports setSinkId and has exactly 2 audio outputs, toggle directly between them
    if (sinkIdSupported && audioOutputs.length === 2) {
      const next =
        audioOutputs.find((o) => o.deviceId !== selectedAudioOutputId) ??
        audioOutputs[0];
      setAudioOutput(next.deviceId);
      return;
    }

    // Fallback for iOS Safari / single-output devices: switch between full speaker & low-volume earpiece mode + info toast
    setIsSpeakerOn((prev) => {
      const next = !prev;
      setRemoteVolume(next ? 1 : 0.35);
      flashAudioHint(
        next
          ? "Hoparlör modu açık • Ses çıkışını cihazınızın kontrol merkezinden de değiştirebilirsiniz"
          : "Düşük ses (ahize) modu • Ses çıkışını cihazınızın kontrol merkezinden de değiştirebilirsiniz"
      );
      return next;
    });
  }, [
    audioOutputs,
    flashAudioHint,
    selectedAudioOutputId,
    setAudioOutput,
    sinkIdSupported,
  ]);

  const clearCallError = useCallback(() => setCallError(null), []);

  const connectionLabel = (() => {
    if (!activeCall) return "";
    if (activeCall.status === "ringing") return "Aranıyor...";
    if (
      activeCall.status === "connecting" ||
      (activeCall.status === "accepted" &&
        peerConnState !== "connected" &&
        !isDemoMode)
    ) {
      return "Bağlanıyor...";
    }
    if (activeCall.status === "reconnecting") return "Yeniden bağlanıyor...";
    if (activeCall.status === "connected" || activeCall.status === "accepted") {
      return "Bağlandı";
    }
    if (activeCall.status === "rejected") return "Reddedildi";
    if (activeCall.status === "busy") return "Meşgul";
    if (activeCall.status === "missed") return "Cevapsız";
    if (activeCall.status === "ended") return "Arama sonlandı";
    return "";
  })();

  return {
    activeCall,
    incomingCall,
    localStream,
    remoteStream,
    isMuted,
    isCameraOff,
    isSpeakerOn,
    remoteVolume,
    audioOutputs,
    selectedAudioOutputId,
    sinkIdSupported,
    audioOutputHint,
    facingMode,
    durationSec,
    connectionLabel,
    mediaWarning,
    callError,
    clearCallError,
    startCall,
    acceptCall,
    rejectCall,
    busyCall,
    endCall,
    toggleMute,
    toggleCamera,
    switchCamera,
    toggleSpeaker,
    setAudioOutput,
  };
}
