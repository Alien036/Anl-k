import type {
  CallHistoryItem,
  CallSession,
  ChatMessage,
  ChatSummary,
  PresenceState,
  TypingUser,
  UserProfile,
  ViewingUser,
} from "@/types/chat";
import { encryptText } from "@/lib/crypto";
import { loadMetaValue, saveMetaValue } from "@/lib/chatCache";

const STORAGE_KEY = "anlik_demo_state_v1";
const CHANNEL_NAME = "anlik_demo_bus_v1";

export interface DemoState {
  currentUid: string | null;
  users: Record<string, UserProfile>;
  chats: Record<string, ChatSummary>;
  messages: Record<string, ChatMessage[]>;
  presence: Record<string, PresenceState>;
  typing: Record<string, Record<string, TypingUser>>;
  viewing: Record<string, Record<string, ViewingUser>>;
  calls: Record<string, CallSession>;
  iceCandidates: Record<
    string,
    { caller: RTCIceCandidateInit[]; callee: RTCIceCandidateInit[] }
  >;
  callHistory: CallHistoryItem[];
}

type Listener = () => void;

const listeners = new Set<Listener>();
let state: DemoState | null = null;
let initPromise: Promise<DemoState> | null = null;
let channel: BroadcastChannel | null = null;

function createSvgAvatar(initials: string, bg1: string, bg2: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs><rect width="160" height="160" rx="80" fill="url(#g)"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="system-ui, -apple-system, sans-serif" font-size="58" font-weight="700">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function createSamplePhotoSvg(title: string, c1: string, c2: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 900 600"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="900" height="600" fill="url(#bg)"/><circle cx="680" cy="170" r="110" fill="rgba(255,255,255,0.16)"/><path d="M0 440 Q220 320 460 410 T900 370 L900 600 L0 600 Z" fill="rgba(9,9,11,0.35)"/><path d="M0 490 Q280 410 560 475 T900 445 L900 600 L0 600 Z" fill="rgba(9,9,11,0.55)"/><text x="54" y="545" fill="rgba(255,255,255,0.92)" font-family="system-ui, sans-serif" font-size="28" font-weight="600">${title}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

async function buildInitialDemoState(): Promise<DemoState> {
  const now = Date.now();
  const min = 60_000;

  const users: Record<string, UserProfile> = {
    "demo-me": {
      uid: "demo-me",
      email: "mehmet@anlik.app",
      username: "mehmet",
      displayName: "Mehmet Kaya",
      photoURL: createSvgAvatar("MK", "#6366f1", "#8b5cf6"),
      bio: "Mobil öncelikli deneyimler ve hızlı uygulamalar geliştiriyorum.",
      statusText: "Anlık'ta çevrimiçi",
      onboardingComplete: true,
      createdAt: now - 30 * 24 * 60 * min,
      updatedAt: now - 5 * min,
    },
    "demo-selin": {
      uid: "demo-selin",
      email: "selin@anlik.app",
      username: "selin",
      displayName: "Selin Aydın",
      photoURL: createSvgAvatar("SA", "#ec4899", "#f43f5e"),
      bio: "Ürün Tasarımcısı • İstanbul",
      statusText: "Tasarım sistemini güncelliyor",
      onboardingComplete: true,
      createdAt: now - 25 * 24 * 60 * min,
      updatedAt: now - 2 * min,
    },
    "demo-kerem": {
      uid: "demo-kerem",
      email: "kerem@anlik.app",
      username: "kerem",
      displayName: "Kerem Demir",
      photoURL: createSvgAvatar("KD", "#10b981", "#0d9488"),
      bio: "Full-stack & WebRTC meraklısı",
      statusText: "Kod yazıyor",
      onboardingComplete: true,
      createdAt: now - 20 * 24 * 60 * min,
      updatedAt: now - 40 * min,
    },
    "demo-zeynep": {
      uid: "demo-zeynep",
      email: "zeynep@anlik.app",
      username: "zeynep",
      displayName: "Zeynep Yılmaz",
      photoURL: createSvgAvatar("ZY", "#f59e0b", "#ea580c"),
      bio: "Fotoğrafçılık ve kahve ☕",
      statusText: "Müsait",
      onboardingComplete: true,
      createdAt: now - 15 * 24 * 60 * min,
      updatedAt: now - 180 * min,
    },
    "demo-emre": {
      uid: "demo-emre",
      email: "emre@anlik.app",
      username: "emre",
      displayName: "Emre Arslan",
      photoURL: createSvgAvatar("EA", "#0ea5e9", "#2563eb"),
      bio: "iOS & Web Performans Mühendisi",
      statusText: "Toplantıda",
      onboardingComplete: true,
      createdAt: now - 10 * 24 * 60 * min,
      updatedAt: now - 12 * min,
    },
  };

  const chatDirect1 = "dm_demo-me_demo-selin";
  const chatDirect2 = "dm_demo-kerem_demo-me";
  const chatGroup1 = "grp_anlik_ekip";

  const m1Text = "Selam Mehmet! Yeni Anlık arayüzünü az önce telefondan denedim, açılış hızı gerçekten inanılmaz 🚀";
  const m2Text = "Harika duymak! Cache-first IndexedDB katmanı sayesinde sohbetler milisaniyeler içinde ekrana geliyor.";
  const m3Text = "Akşamki gün batımı fotoğrafını da buradan sıkıştırıp gönderiyorum, Lightbox'ta tam ekran inceleyebilirsin 👇";
  const m4Text = "Yeni WebRTC görüntülü arama testi için 10 dakika sonra müsait misin?";
  const g1Text = "Herkese merhaba! Anlık v1 lansman grubumuza hoş geldiniz 🎉";
  const g2Text = "Grup rolleri, davet bağlantısı ve şifreli mesajlaşma tamamlandı. Fotoğraf galerisi de çok akıcı oldu!";

  const [e1, e2, e3, e4, eg1, eg2] = await Promise.all([
    encryptText(chatDirect1, m1Text),
    encryptText(chatDirect1, m2Text),
    encryptText(chatDirect1, m3Text),
    encryptText(chatDirect2, m4Text),
    encryptText(chatGroup1, g1Text),
    encryptText(chatGroup1, g2Text),
  ]);

  const sampleSunset = createSamplePhotoSvg(
    "Boğaz'da Gün Batımı • WebP",
    "#f97316",
    "#4f46e5"
  );
  const sampleDesign = createSamplePhotoSvg(
    "Anlık Mobil Taslak v2",
    "#0ea5e9",
    "#10b981"
  );

  const chats: Record<string, ChatSummary> = {
    [chatDirect1]: {
      id: chatDirect1,
      type: "direct",
      participantIds: ["demo-me", "demo-selin"],
      lastMessageText: "📷 Fotoğraf: Boğaz'da gün batımı",
      lastMessageEncrypted: e3,
      lastMessageType: "image",
      lastMessageSenderId: "demo-selin",
      lastMessageAt: now - 3 * min,
      unreadCounts: { "demo-me": 1, "demo-selin": 0 },
      theme: { id: "midnight", pattern: "dots" },
      createdAt: now - 5 * 24 * 60 * min,
      createdBy: "demo-me",
    },
    [chatGroup1]: {
      id: chatGroup1,
      type: "group",
      name: "Ürün & Tasarım Ekibi",
      description: "Anlık ürün geliştirme, tasarım kararları ve hızlı paylaşımlar.",
      photoURL: createSvgAvatar("ÜT", "#0ea5e9", "#6366f1"),
      inviteCode: "ANLIK2026",
      participantIds: ["demo-me", "demo-selin", "demo-kerem", "demo-zeynep"],
      members: {
        "demo-me": { uid: "demo-me", role: "founder", joinedAt: now - 10 * 24 * 60 * min },
        "demo-selin": { uid: "demo-selin", role: "admin", joinedAt: now - 10 * 24 * 60 * min },
        "demo-kerem": { uid: "demo-kerem", role: "member", joinedAt: now - 9 * 24 * 60 * min },
        "demo-zeynep": { uid: "demo-zeynep", role: "member", joinedAt: now - 8 * 24 * 60 * min },
      },
      lastMessageText: g2Text,
      lastMessageEncrypted: eg2,
      lastMessageType: "text",
      lastMessageSenderId: "demo-kerem",
      lastMessageAt: now - 14 * min,
      unreadCounts: { "demo-me": 2, "demo-selin": 0, "demo-kerem": 0, "demo-zeynep": 0 },
      theme: { id: "ocean", pattern: "grid" },
      createdAt: now - 10 * 24 * 60 * min,
      createdBy: "demo-me",
    },
    [chatDirect2]: {
      id: chatDirect2,
      type: "direct",
      participantIds: ["demo-kerem", "demo-me"],
      lastMessageText: m4Text,
      lastMessageEncrypted: e4,
      lastMessageType: "text",
      lastMessageSenderId: "demo-kerem",
      lastMessageAt: now - 52 * min,
      unreadCounts: { "demo-me": 0, "demo-kerem": 0 },
      theme: { id: "emerald", pattern: "none" },
      createdAt: now - 7 * 24 * 60 * min,
      createdBy: "demo-kerem",
    },
  };

  const messages: Record<string, ChatMessage[]> = {
    [chatDirect1]: [
      {
        id: "msg-1",
        chatId: chatDirect1,
        senderId: "demo-selin",
        type: "text",
        text: m1Text,
        encrypted: e1,
        reactions: { "🔥": ["demo-me"] },
        readBy: { "demo-selin": now - 35 * min, "demo-me": now - 34 * min },
        createdAt: now - 35 * min,
      },
      {
        id: "msg-2",
        chatId: chatDirect1,
        senderId: "demo-me",
        type: "text",
        text: m2Text,
        encrypted: e2,
        reactions: { "❤️": ["demo-selin"] },
        readBy: { "demo-me": now - 33 * min, "demo-selin": now - 32 * min },
        createdAt: now - 33 * min,
      },
      {
        id: "msg-call-1",
        chatId: chatDirect1,
        senderId: "demo-me",
        type: "call",
        text: "Görüntülü arama • 04:18",
        callMeta: {
          callId: "call-hist-1",
          mode: "video",
          status: "completed",
          durationSec: 258,
          callerId: "demo-me",
        },
        reactions: {},
        readBy: { "demo-me": now - 25 * min, "demo-selin": now - 25 * min },
        createdAt: now - 25 * min,
      },
      {
        id: "msg-3",
        chatId: chatDirect1,
        senderId: "demo-selin",
        type: "text",
        text: m3Text,
        encrypted: e3,
        reactions: {},
        readBy: { "demo-selin": now - 4 * min },
        createdAt: now - 4 * min,
      },
      {
        id: "msg-4",
        chatId: chatDirect1,
        senderId: "demo-selin",
        type: "image",
        text: "Boğaz'da gün batımı",
        media: [
          {
            id: "media-sunset-1",
            url: sampleSunset,
            thumbDataUrl: sampleSunset,
            width: 900,
            height: 600,
            mimeType: "image/svg+xml",
            caption: "Boğaz'da gün batımı",
          },
        ],
        reactions: { "😍": ["demo-me"] },
        readBy: { "demo-selin": now - 3 * min },
        createdAt: now - 3 * min,
      },
    ],
    [chatGroup1]: [
      {
        id: "gmsg-0",
        chatId: chatGroup1,
        senderId: "system",
        type: "system",
        text: "Mehmet Kaya 'Ürün & Tasarım Ekibi' grubunu oluşturdu.",
        reactions: {},
        readBy: {},
        createdAt: now - 120 * min,
      },
      {
        id: "gmsg-1",
        chatId: chatGroup1,
        senderId: "demo-me",
        type: "text",
        text: g1Text,
        encrypted: eg1,
        reactions: { "🎉": ["demo-selin", "demo-kerem", "demo-zeynep"] },
        readBy: {
          "demo-me": now - 90 * min,
          "demo-selin": now - 88 * min,
          "demo-kerem": now - 85 * min,
          "demo-zeynep": now - 70 * min,
        },
        createdAt: now - 90 * min,
      },
      {
        id: "gmsg-img",
        chatId: chatGroup1,
        senderId: "demo-selin",
        type: "image",
        text: "Yeni mobil navigasyon ve alt menü taslağı",
        media: [
          {
            id: "media-design-1",
            url: sampleDesign,
            thumbDataUrl: sampleDesign,
            width: 900,
            height: 600,
            mimeType: "image/svg+xml",
            caption: "Yeni mobil navigasyon ve alt menü taslağı",
          },
        ],
        reactions: { "👏": ["demo-me", "demo-kerem"] },
        readBy: {
          "demo-selin": now - 40 * min,
          "demo-me": now - 38 * min,
          "demo-kerem": now - 20 * min,
        },
        createdAt: now - 40 * min,
      },
      {
        id: "gmsg-2",
        chatId: chatGroup1,
        senderId: "demo-kerem",
        type: "text",
        text: g2Text,
        encrypted: eg2,
        reactions: {},
        readBy: { "demo-kerem": now - 14 * min, "demo-selin": now - 12 * min },
        createdAt: now - 14 * min,
      },
    ],
    [chatDirect2]: [
      {
        id: "kmsg-1",
        chatId: chatDirect2,
        senderId: "demo-kerem",
        type: "text",
        text: m4Text,
        encrypted: e4,
        reactions: { "👍": ["demo-me"] },
        readBy: { "demo-kerem": now - 52 * min, "demo-me": now - 48 * min },
        createdAt: now - 52 * min,
      },
    ],
  };

  const presence: Record<string, PresenceState> = {
    "demo-me": { online: true, lastSeen: now },
    "demo-selin": { online: true, lastSeen: now },
    "demo-kerem": { online: true, lastSeen: now },
    "demo-zeynep": { online: false, lastSeen: now - 42 * min },
    "demo-emre": { online: false, lastSeen: now - 9 * min },
  };

  const callHistory: CallHistoryItem[] = [
    {
      id: "call-hist-1",
      chatId: chatDirect1,
      peerId: "demo-selin",
      peerName: "Selin Aydın",
      peerPhotoURL: users["demo-selin"].photoURL,
      direction: "outgoing",
      mode: "video",
      status: "completed",
      durationSec: 258,
      createdAt: now - 25 * min,
    },
    {
      id: "call-hist-2",
      chatId: chatDirect2,
      peerId: "demo-kerem",
      peerName: "Kerem Demir",
      peerPhotoURL: users["demo-kerem"].photoURL,
      direction: "incoming",
      mode: "audio",
      status: "missed",
      durationSec: 0,
      createdAt: now - 4 * 60 * min,
    },
  ];

  return {
    currentUid: "demo-me",
    users,
    chats,
    messages,
    presence,
    typing: {},
    viewing: {},
    calls: {},
    iceCandidates: {},
    callHistory,
  };
}

function setupBroadcast(): void {
  if (typeof window === "undefined" || channel) return;
  if ("BroadcastChannel" in window) {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent<{ type: string; state?: DemoState }>) => {
      if (event.data?.type === "STATE_SYNC" && event.data.state) {
        state = event.data.state;
        notifyLocal();
      }
    };
  }
}

function notifyLocal(): void {
  for (const fn of listeners) {
    fn();
  }
}

export async function getDemoState(): Promise<DemoState> {
  if (state) return state;
  if (!initPromise) {
    initPromise = (async () => {
      setupBroadcast();
      const persisted = await loadMetaValue<DemoState>(STORAGE_KEY);
      if (persisted && persisted.users && Object.keys(persisted.users).length > 0) {
        state = persisted;
      } else {
        state = await buildInitialDemoState();
        await saveMetaValue(STORAGE_KEY, state);
      }
      return state;
    })();
  }
  return initPromise;
}

export function getDemoStateSync(): DemoState | null {
  return state;
}

export async function mutateDemoState(
  updater: (draft: DemoState) => void | Promise<void>
): Promise<DemoState> {
  const current = await getDemoState();
  await updater(current);
  state = { ...current };
  await saveMetaValue(STORAGE_KEY, state);
  if (channel) {
    try {
      channel.postMessage({ type: "STATE_SYNC", state });
    } catch {
      // ignore structured clone edge cases
    }
  }
  notifyLocal();
  return state;
}

export function subscribeDemoState(listener: Listener): () => void {
  listeners.add(listener);
  void getDemoState().then(() => listener());
  return () => {
    listeners.delete(listener);
  };
}

export async function resetDemoState(): Promise<DemoState> {
  state = await buildInitialDemoState();
  await saveMetaValue(STORAGE_KEY, state);
  if (channel) {
    channel.postMessage({ type: "STATE_SYNC", state });
  }
  notifyLocal();
  return state;
}
