"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  addIceCandidateSignal,
  createCallSession,
  fetchIceServers,
  finishCallSession,
  subscribeCallSession,
  subscribeIncomingCalls,
  subscribeRemoteIceCandidates,
  updateCallSession,
} from "@/services/callService";
import { isDemoMode } from "@/lib/firebase";
import type { CallMode, CallSession, CallStatus, UserProfile } from "@/types/chat";

export interface StartCallParams {
  chatId: string;
  peer: Pick<UserProfile, "uid" | "displayName" | "photoURL">;
  mode: CallMode;
}

export interface UseWebRTCReturn {
  activeCall: CallSession | null;
  incomingCall: CallSession | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  isMuted: boolean;
  isCameraOff: boolean;
  isSpeakerOn: boolean;
  facingMode: "user" | "environment";
  durationSec: number;
  connectionLabel: string;
  mediaWarning: string | null;
  startCall: (params: StartCallParams) => Promise<void>;
  acceptCall: () => Promise<void>;
  rejectCall: () => Promise<void>;
  busyCall: () => Promise<void>;
  endCall: () => Promise<void>;
  toggleMute: () => void;
  toggleCamera: () => void;
  switchCamera: () => Promise<void>;
  toggleSpeaker: () => void;
}

export function useWebRTC(currentUser: UserProfile | null): UseWebRTCReturn {
  const [activeCall, setActiveCall] = useState<CallSession | null>(null);
  const [incomingCall, setIncomingCall] = useState<CallSession | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [durationSec, setDurationSec] = useState(0);
  const [mediaWarning, setMediaWarning] = useState<string | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const activeCallRef = useRef<CallSession | null>(null);
  const demoTimerRef = useRef<number | null>(null);
  const unsubCallRef = useRef<(() => void) | null>(null);
  const unsubIceRef = useRef<(() => void) | null>(null);
  const appliedAnswerRef = useRef(false);

  activeCallRef.current = activeCall;

  const cleanupPeer = useCallback(() => {
    if (demoTimerRef.current) {
      window.clearTimeout(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    unsubCallRef.current?.();
    unsubCallRef.current = null;
    unsubIceRef.current?.();
    unsubIceRef.current = null;
    appliedAnswerRef.current = false;

    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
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
    setDurationSec(0);
    setMediaWarning(null);
  }, []);

  // Listen for incoming calls
  useEffect(() => {
    if (!currentUser?.uid) return;
    return subscribeIncomingCalls(currentUser.uid, (session) => {
      if (activeCallRef.current && session && session.id !== activeCallRef.current.id) {
        // Already in another call -> notify busy
        void finishCallSession(session, "busy", currentUser.uid);
        return;
      }
      setIncomingCall(session);
    });
  }, [currentUser?.uid]);

  // Call duration timer while connected
  useEffect(() => {
    if (!activeCall || activeCall.status !== "connected") return;
    const startAt = activeCall.connectedAt || Date.now();
    const tick = () => {
      setDurationSec(Math.max(0, Math.floor((Date.now() - startAt) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeCall]);

  const acquireMedia = useCallback(
    async (mode: CallMode, facing: "user" | "environment") => {
      setMediaWarning(null);
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setMediaWarning("Tarayıcı kamera/mikrofon erişimini desteklemiyor.");
        return null;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video:
            mode === "video"
              ? { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }
              : false,
        });
        localStreamRef.current = stream;
        setLocalStream(stream);
        setIsCameraOff(mode !== "video");
        return stream;
      } catch {
        // Fallback to audio-only if camera fails
        if (mode === "video") {
          try {
            const audioOnly = await navigator.mediaDevices.getUserMedia({
              audio: true,
              video: false,
            });
            localStreamRef.current = audioOnly;
            setLocalStream(audioOnly);
            setIsCameraOff(true);
            setMediaWarning("Kamera erişilemedi, yalnızca ses ile bağlanıldı.");
            return audioOnly;
          } catch {
            setMediaWarning("Mikrofon ve kamera izni verilmedi (simülasyon modu).");
            return null;
          }
        }
        setMediaWarning("Mikrofon izni verilmedi (simülasyon modu).");
        return null;
      }
    },
    []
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
        for (const track of event.streams[0]?.getTracks() ?? [event.track]) {
          remote.addTrack(track);
        }
        setRemoteStream(new MediaStream(remote.getTracks()));
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void addIceCandidateSignal(callId, localRole, event.candidate.toJSON());
        }
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        if (st === "connected") {
          void updateCallSession(callId, {
            status: "connected",
            connectedAt: activeCallRef.current?.connectedAt ?? Date.now(),
          });
        } else if (st === "disconnected") {
          void updateCallSession(callId, { status: "reconnecting" });
        } else if (st === "failed") {
          if (activeCallRef.current && currentUser) {
            void finishCallSession(activeCallRef.current, "ended", currentUser.uid);
          }
        }
      };

      const remoteRole = localRole === "caller" ? "callee" : "caller";
      unsubIceRef.current = subscribeRemoteIceCandidates(
        callId,
        remoteRole,
        (candidate) => {
          void pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
        }
      );

      return pc;
    },
    [currentUser]
  );

  const attachSessionListener = useCallback(
    (callId: string, isCaller: boolean) => {
      unsubCallRef.current?.();
      unsubCallRef.current = subscribeCallSession(callId, (updated) => {
        if (!updated) return;
        setActiveCall(updated);

        if (
          isCaller &&
          updated.answer &&
          pcRef.current &&
          !appliedAnswerRef.current
        ) {
          appliedAnswerRef.current = true;
          void pcRef.current
            .setRemoteDescription(new RTCSessionDescription(updated.answer))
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
          }, 1200);
        }
      });
    },
    [cleanupPeer]
  );

  const startCall = useCallback(
    async ({ chatId, peer, mode }: StartCallParams) => {
      if (!currentUser) return;
      cleanupPeer();
      setFacingMode("user");

      const stream = await acquireMedia(mode, "user");
      const tempId = `call_${Date.now()}`;
      const pc = await setupPeerConnection(tempId, "caller", stream);

      let offer: RTCSessionDescriptionInit | undefined;
      try {
        const desc = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: mode === "video",
        });
        await pc.setLocalDescription(desc);
        offer = { type: desc.type, sdp: desc.sdp };
      } catch {
        // ignore in environments without WebRTC codec support
      }

      const session = await createCallSession({
        chatId,
        callerId: currentUser.uid,
        callerName: currentUser.displayName,
        callerPhotoURL: currentUser.photoURL,
        calleeId: peer.uid,
        calleeName: peer.displayName,
        calleePhotoURL: peer.photoURL,
        mode,
        offer,
      });

      // Re-bind ICE signaling to real callId
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void addIceCandidateSignal(
            session.id,
            "caller",
            event.candidate.toJSON()
          );
        }
      };
      unsubIceRef.current?.();
      unsubIceRef.current = subscribeRemoteIceCandidates(
        session.id,
        "callee",
        (candidate) => {
          void pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
        }
      );

      setActiveCall(session);
      attachSessionListener(session.id, true);

      // In local single-tab Demo Mode, auto-connect after 2.2s so the full active call screen can be tested immediately
      if (isDemoMode) {
        demoTimerRef.current = window.setTimeout(() => {
          if (activeCallRef.current?.id === session.id && activeCallRef.current.status === "ringing") {
            void updateCallSession(session.id, {
              status: "connected",
              connectedAt: Date.now(),
            });
          }
        }, 2200);
      }
    },
    [acquireMedia, attachSessionListener, cleanupPeer, currentUser, setupPeerConnection]
  );

  const acceptCall = useCallback(async () => {
    if (!incomingCall || !currentUser) return;
    const target = incomingCall;
    setIncomingCall(null);
    cleanupPeer();
    setFacingMode("user");

    const stream = await acquireMedia(target.mode, "user");
    const pc = await setupPeerConnection(target.id, "callee", stream);

    let answer: RTCSessionDescriptionInit | undefined;
    if (target.offer) {
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(target.offer));
        const desc = await pc.createAnswer();
        await pc.setLocalDescription(desc);
        answer = { type: desc.type, sdp: desc.sdp };
      } catch {
        // fallback for simulated demo call without SDP
      }
    }

    const nextStatus: CallStatus = answer ? "connecting" : "connected";
    const connectedAt = Date.now();
    await updateCallSession(target.id, {
      status: nextStatus,
      answer,
      connectedAt,
    });

    setActiveCall({ ...target, status: nextStatus, answer, connectedAt });
    attachSessionListener(target.id, false);
  }, [
    acquireMedia,
    attachSessionListener,
    cleanupPeer,
    currentUser,
    incomingCall,
    setupPeerConnection,
  ]);

  const rejectCall = useCallback(async () => {
    if (!incomingCall || !currentUser) return;
    const target = incomingCall;
    setIncomingCall(null);
    await finishCallSession(target, "rejected", currentUser.uid);
  }, [currentUser, incomingCall]);

  const busyCall = useCallback(async () => {
    if (!incomingCall || !currentUser) return;
    const target = incomingCall;
    setIncomingCall(null);
    await finishCallSession(target, "busy", currentUser.uid);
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
    cleanupPeer();
    setActiveCall(null);
    await finishCallSession(current, finalStatus, currentUser.uid);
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

  const toggleSpeaker = useCallback(() => {
    setIsSpeakerOn((prev) => !prev);
  }, []);

  const connectionLabel = (() => {
    switch (activeCall?.status) {
      case "ringing":
        return "Aranıyor...";
      case "connecting":
        return "Bağlanıyor...";
      case "reconnecting":
        return "Yeniden bağlanıyor...";
      case "connected":
        return "Bağlandı";
      case "rejected":
        return "Reddedildi";
      case "busy":
        return "Meşgul";
      case "missed":
        return "Cevapsız";
      case "ended":
        return "Arama sonlandı";
      default:
        return "";
    }
  })();

  return {
    activeCall,
    incomingCall,
    localStream,
    remoteStream,
    isMuted,
    isCameraOff,
    isSpeakerOn,
    facingMode,
    durationSec,
    connectionLabel,
    mediaWarning,
    startCall,
    acceptCall,
    rejectCall,
    busyCall,
    endCall,
    toggleMute,
    toggleCamera,
    switchCamera,
    toggleSpeaker,
  };
}
