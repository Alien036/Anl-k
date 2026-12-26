import type { ChatMessage, ChatSummary, UserProfile } from "@/types/chat";

const DB_NAME = "anlik_cache_v1";
const DB_VERSION = 1;
const STORE_CHATS = "chats";
const STORE_MESSAGES = "messages";
const STORE_USERS = "users";
const STORE_META = "meta";

// Tier 1: In-memory hot cache for instant (<1ms) synchronous reads
const memoryChats = new Map<string, ChatSummary>();
const memoryMessages = new Map<string, ChatMessage[]>();
const memoryUsers = new Map<string, UserProfile>();
let memoryChatsLoaded = false;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> | null {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return null;
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_CHATS)) {
        db.createObjectStore(STORE_CHATS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_MESSAGES)) {
        const msgStore = db.createObjectStore(STORE_MESSAGES, {
          keyPath: "chatId",
        });
        msgStore.createIndex("chatId", "chatId", { unique: true });
      }
      if (!db.objectStoreNames.contains(STORE_USERS)) {
        db.createObjectStore(STORE_USERS, { keyPath: "uid" });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: "key" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  return dbPromise;
}

// ---------- Synchronous In-Memory Readers ----------

export function getCachedChatsSync(): ChatSummary[] {
  if (!memoryChatsLoaded && memoryChats.size === 0) return [];
  return Array.from(memoryChats.values()).sort(
    (a, b) => (b.lastMessageAt || b.createdAt) - (a.lastMessageAt || a.createdAt)
  );
}

export function getCachedChatByIdSync(chatId: string): ChatSummary | undefined {
  return memoryChats.get(chatId);
}

export function getCachedMessagesSync(chatId: string): ChatMessage[] {
  return memoryMessages.get(chatId) ?? [];
}

export function getCachedUserSync(uid: string): UserProfile | undefined {
  return memoryUsers.get(uid);
}

export function getAllCachedUsersSync(): UserProfile[] {
  return Array.from(memoryUsers.values());
}

// ---------- Tier 2: IndexedDB Hydration & Write-Through ----------

export async function loadChatsFromCache(): Promise<ChatSummary[]> {
  if (memoryChatsLoaded && memoryChats.size > 0) {
    return getCachedChatsSync();
  }
  const dbp = openDB();
  if (!dbp) return getCachedChatsSync();

  try {
    const db = await dbp;
    const tx = db.transaction(STORE_CHATS, "readonly");
    const req = tx.objectStore(STORE_CHATS).getAll();
    const rows = await new Promise<ChatSummary[]>((resolve, reject) => {
      req.onsuccess = () => resolve((req.result as ChatSummary[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    for (const chat of rows) {
      memoryChats.set(chat.id, chat);
    }
    memoryChatsLoaded = true;
    return getCachedChatsSync();
  } catch {
    return getCachedChatsSync();
  }
}

export async function saveChatsToCache(chats: ChatSummary[]): Promise<void> {
  memoryChats.clear();
  for (const chat of chats) {
    memoryChats.set(chat.id, chat);
  }
  memoryChatsLoaded = true;

  const dbp = openDB();
  if (!dbp) return;

  try {
    const db = await dbp;
    const tx = db.transaction(STORE_CHATS, "readwrite");
    const store = tx.objectStore(STORE_CHATS);
    store.clear();
    for (const chat of chats) {
      store.put(chat);
    }
  } catch {
    // ignore quota errors
  }
}

export async function upsertChatInCache(chat: ChatSummary): Promise<void> {
  memoryChats.set(chat.id, chat);
  memoryChatsLoaded = true;

  const dbp = openDB();
  if (!dbp) return;
  try {
    const db = await dbp;
    const tx = db.transaction(STORE_CHATS, "readwrite");
    tx.objectStore(STORE_CHATS).put(chat);
  } catch {
    // ignore
  }
}

export async function loadMessagesFromCache(
  chatId: string
): Promise<ChatMessage[]> {
  const mem = memoryMessages.get(chatId);
  if (mem && mem.length > 0) return mem;

  const dbp = openDB();
  if (!dbp) return [];

  try {
    const db = await dbp;
    const tx = db.transaction(STORE_MESSAGES, "readonly");
    const req = tx.objectStore(STORE_MESSAGES).get(chatId);
    const record = await new Promise<
      { chatId: string; messages: ChatMessage[] } | undefined
    >((resolve, reject) => {
      req.onsuccess = () =>
        resolve(req.result as { chatId: string; messages: ChatMessage[] } | undefined);
      req.onerror = () => reject(req.error);
    });
    const list = record?.messages ?? [];
    if (list.length > 0) {
      memoryMessages.set(chatId, list);
    }
    return list;
  } catch {
    return [];
  }
}

export async function saveMessagesToCache(
  chatId: string,
  messages: ChatMessage[]
): Promise<void> {
  // Keep latest 150 messages cached per chat for crisp memory/IDB footprint
  const trimmed = messages.slice(-150);
  memoryMessages.set(chatId, trimmed);

  const dbp = openDB();
  if (!dbp) return;
  try {
    const db = await dbp;
    const tx = db.transaction(STORE_MESSAGES, "readwrite");
    tx.objectStore(STORE_MESSAGES).put({ chatId, messages: trimmed });
  } catch {
    // ignore
  }
}

export async function loadUsersFromCache(): Promise<Record<string, UserProfile>> {
  const dbp = openDB();
  if (!dbp) {
    return Object.fromEntries(memoryUsers.entries());
  }
  try {
    const db = await dbp;
    const tx = db.transaction(STORE_USERS, "readonly");
    const req = tx.objectStore(STORE_USERS).getAll();
    const rows = await new Promise<UserProfile[]>((resolve, reject) => {
      req.onsuccess = () => resolve((req.result as UserProfile[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    for (const u of rows) {
      memoryUsers.set(u.uid, u);
    }
  } catch {
    // ignore
  }
  return Object.fromEntries(memoryUsers.entries());
}

export async function saveUserToCache(user: UserProfile): Promise<void> {
  memoryUsers.set(user.uid, user);
  const dbp = openDB();
  if (!dbp) return;
  try {
    const db = await dbp;
    const tx = db.transaction(STORE_USERS, "readwrite");
    tx.objectStore(STORE_USERS).put(user);
  } catch {
    // ignore
  }
}

export async function saveUsersToCache(users: UserProfile[]): Promise<void> {
  for (const u of users) {
    memoryUsers.set(u.uid, u);
  }
  const dbp = openDB();
  if (!dbp) return;
  try {
    const db = await dbp;
    const tx = db.transaction(STORE_USERS, "readwrite");
    const store = tx.objectStore(STORE_USERS);
    for (const u of users) {
      store.put(u);
    }
  } catch {
    // ignore
  }
}

export async function saveMetaValue<T>(key: string, value: T): Promise<void> {
  const dbp = openDB();
  if (!dbp) return;
  try {
    const db = await dbp;
    const tx = db.transaction(STORE_META, "readwrite");
    tx.objectStore(STORE_META).put({ key, value });
  } catch {
    // ignore
  }
}

export async function loadMetaValue<T>(key: string): Promise<T | undefined> {
  const dbp = openDB();
  if (!dbp) return undefined;
  try {
    const db = await dbp;
    const tx = db.transaction(STORE_META, "readonly");
    const req = tx.objectStore(STORE_META).get(key);
    const res = await new Promise<{ key: string; value: T } | undefined>(
      (resolve, reject) => {
        req.onsuccess = () =>
          resolve(req.result as { key: string; value: T } | undefined);
        req.onerror = () => reject(req.error);
      }
    );
    return res?.value;
  } catch {
    return undefined;
  }
}

export async function clearChatCache(): Promise<void> {
  memoryChats.clear();
  memoryMessages.clear();
  memoryUsers.clear();
  memoryChatsLoaded = false;

  const dbp = openDB();
  if (!dbp) return;
  try {
    const db = await dbp;
    const tx = db.transaction(
      [STORE_CHATS, STORE_MESSAGES, STORE_USERS],
      "readwrite"
    );
    tx.objectStore(STORE_CHATS).clear();
    tx.objectStore(STORE_MESSAGES).clear();
    tx.objectStore(STORE_USERS).clear();
  } catch {
    // ignore
  }
}
