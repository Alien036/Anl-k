export type MessageType = "text" | "image" | "video" | "system" | "call";

export type GroupRole = "founder" | "admin" | "member";

export type ChatThemeId =
  | "midnight"
  | "emerald"
  | "ocean"
  | "sunset"
  | "rose"
  | "obsidian";

export interface ChatTheme {
  id: ChatThemeId;
  pattern?: "none" | "dots" | "grid" | "waves";
  updatedBy?: string;
  updatedAt?: number;
}

export interface EncryptedPayload {
  v: number; // 1 = AES-256-GCM, 0 = fallback
  iv: string;
  ciphertext: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  username: string; // stored lowercase without '@'
  displayName: string;
  photoURL: string;
  bio: string;
  statusText: string;
  onboardingComplete: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface PresenceState {
  online: boolean;
  lastSeen: number;
}

export interface ChatMemberInfo {
  uid: string;
  role: GroupRole;
  joinedAt: number;
}

export interface ChatSummary {
  id: string;
  type: "direct" | "group";
  participantIds: string[];
  members?: Record<string, ChatMemberInfo>;
  name?: string;
  photoURL?: string;
  description?: string;
  inviteCode?: string;
  lastMessageText?: string;
  lastMessageEncrypted?: EncryptedPayload;
  lastMessageType?: MessageType;
  lastMessageSenderId?: string;
  lastMessageAt: number;
  unreadCounts: Record<string, number>;
  theme?: ChatTheme;
  createdAt: number;
  createdBy: string;
}

export interface MediaAttachment {
  id: string;
  type?: "image" | "video";
  url: string;
  thumbDataUrl?: string;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  mimeType: string;
  size?: number;
  sizeBytes?: number;
  durationSec?: number;
  caption?: string;
}

export interface MessageReplyRef {
  messageId: string;
  senderId: string;
  senderName: string;
  preview: string;
  type: MessageType;
}

export interface CallMessageMeta {
  callId: string;
  mode: "audio" | "video";
  status: "completed" | "missed" | "rejected" | "busy";
  durationSec?: number;
  callerId: string;
}

export interface ChatMessage {
  id: string;
  chatId: string;
  senderId: string;
  type: MessageType;
  text?: string;
  encrypted?: EncryptedPayload;
  media?: MediaAttachment[];
  replyTo?: MessageReplyRef;
  reactions: Record<string, string[]>;
  readBy: Record<string, number>;
  deletedFor?: string[];
  deletedForEveryone?: boolean;
  callMeta?: CallMessageMeta;
  createdAt: number;
  localStatus?: "sending" | "sent" | "failed";
}

export interface TypingUser {
  uid: string;
  displayName: string;
  updatedAt: number;
}

export interface ViewingUser {
  uid: string;
  updatedAt: number;
}

export type CallMode = "audio" | "video";

export type CallStatus =
  | "ringing"
  | "accepted"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "ended"
  | "rejected"
  | "missed"
  | "busy";

export interface IncomingCallPayload {
  callId: string;
  callerId: string;
  callerName: string;
  callerAvatar?: string;
  type: CallMode;
  chatId: string;
  createdAt: number;
}

export interface CallSession {
  id: string;
  chatId: string;
  callerId: string;
  calleeId: string;
  callerName: string;
  callerAvatar?: string;
  callerPhotoURL?: string;
  calleeName: string;
  calleeAvatar?: string;
  calleePhotoURL?: string;
  type: CallMode;
  mode: CallMode;
  status: CallStatus;
  offer?: { type: RTCSdpType; sdp: string };
  answer?: { type: RTCSdpType; sdp: string };
  createdAt: number;
  startedAt: number;
  connectedAt?: number;
  endedAt?: number;
}

export interface CallHistoryItem {
  id: string;
  chatId: string;
  peerId: string;
  peerName: string;
  peerPhotoURL?: string;
  direction: "outgoing" | "incoming";
  mode: CallMode;
  status: "completed" | "missed" | "rejected" | "busy";
  durationSec: number;
  createdAt: number;
}

export interface UploadProgressItem {
  id: string;
  fileName: string;
  progress: number; // 0-100
  stage?: "compressing" | "uploading";
  previewUrl: string;
}
