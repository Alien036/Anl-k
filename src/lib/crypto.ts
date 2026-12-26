import type { EncryptedPayload } from "@/types/chat";

const PEPPER =
  process.env.NEXT_PUBLIC_CHAT_CRYPTO_PEPPER || "anlik-secure-chat-v1";

const keyCache = new Map<string, CryptoKey>();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function hasSubtleCrypto(): boolean {
  return (
    typeof globalThis !== "undefined" &&
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.subtle !== "undefined"
  );
}

async function getChatKey(chatId: string): Promise<CryptoKey> {
  const cached = keyCache.get(chatId);
  if (cached) return cached;

  const enc = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    "raw",
    enc.encode(`${PEPPER}:${chatId}`),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  const derived = await globalThis.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: enc.encode(`anlik-salt-${chatId}`),
      iterations: 60_000,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );

  keyCache.set(chatId, derived);
  return derived;
}

export async function encryptText(
  chatId: string,
  plaintext: string
): Promise<EncryptedPayload> {
  if (!plaintext) {
    return { v: 1, iv: "", ciphertext: "" };
  }

  if (!hasSubtleCrypto()) {
    const encoded = bytesToBase64(new TextEncoder().encode(plaintext));
    return { v: 0, iv: "fallback", ciphertext: encoded };
  }

  const key = await getChatKey(chatId);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(plaintext);

  const encryptedBuf = await globalThis.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    data
  );

  return {
    v: 1,
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
  };
}

export async function decryptText(
  chatId: string,
  payload?: EncryptedPayload
): Promise<string> {
  if (!payload || !payload.ciphertext) return "";

  if (payload.v === 0) {
    try {
      return new TextDecoder().decode(base64ToBytes(payload.ciphertext));
    } catch {
      return "";
    }
  }

  if (!hasSubtleCrypto()) {
    return "[Şifreli mesaj - güvenli bağlam gerekiyor]";
  }

  try {
    const key = await getChatKey(chatId);
    const iv = base64ToBytes(payload.iv);
    const cipherBytes = base64ToBytes(payload.ciphertext);
    const decryptedBuf = await globalThis.crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv as BufferSource },
      key,
      cipherBytes as BufferSource
    );
    return new TextDecoder().decode(decryptedBuf);
  } catch {
    return "[Şifre çözülemedi]";
  }
}
