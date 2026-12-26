import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from "firebase/auth";
import {
  get,
  limitToFirst,
  onValue,
  query,
  ref,
  set,
  update,
} from "firebase/database";
import { getFirebaseServices, isDemoMode } from "@/lib/firebase";
import { getTurkishFirebaseError } from "@/lib/firebaseErrors";
import { uploadAvatarBlob } from "@/services/mediaService";
import type { CompressedImageResult } from "@/lib/imageCompress";
import {
  clearChatCache,
  getCachedUserSync,
  saveUserToCache,
  saveUsersToCache,
} from "@/lib/chatCache";
import {
  getDemoState,
  mutateDemoState,
  subscribeDemoState,
} from "@/lib/demoStore";
import type { UserProfile } from "@/types/chat";

export const USERNAME_REGEX = /^[a-z0-9._]{3,24}$/;

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9._]/g, "")
    .slice(0, 24);
}

export function validateUsernameFormat(raw: string): string | null {
  const clean = normalizeUsername(raw);
  if (clean.length < 3) return "Kullanıcı adı en az 3 karakter olmalıdır.";
  if (clean.length > 24) return "Kullanıcı adı en fazla 24 karakter olabilir.";
  if (!USERNAME_REGEX.test(clean)) {
    return "Yalnızca küçük harf, rakam, nokta ve alt çizgi kullanılabilir.";
  }
  if (clean.startsWith(".") || clean.endsWith(".") || clean.includes("..")) {
    return "Kullanıcı adı nokta ile başlayamaz, bitemez veya çift nokta içeremez.";
  }
  return null;
}

function defaultAvatar(name: string): string {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "AN";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#6366f1"/><stop offset="100%" stop-color="#8b5cf6"/></linearGradient></defs><rect width="160" height="160" rx="80" fill="url(#g)"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-family="system-ui,sans-serif" font-size="56" font-weight="700">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

async function ensureInitialRtdbProfile(fbUser: User): Promise<UserProfile> {
  const fb = getFirebaseServices();
  if (!fb) throw new Error("Firebase yapılandırılmamış.");

  const userRef = ref(fb.db, `users/${fbUser.uid}`);
  const snap = await get(userRef);
  if (snap.exists()) {
    const profile = snap.val() as UserProfile;
    await saveUserToCache(profile);
    return profile;
  }

  const now = Date.now();
  const displayName =
    fbUser.displayName || fbUser.email?.split("@")[0] || "Anlık Kullanıcısı";

  const fresh: UserProfile = {
    uid: fbUser.uid,
    email: fbUser.email ?? "",
    username: "",
    displayName,
    photoURL: fbUser.photoURL || defaultAvatar(displayName),
    bio: "",
    statusText: "Anlık kullanıyor",
    onboardingComplete: false,
    createdAt: now,
    updatedAt: now,
  };

  await set(userRef, fresh);
  await saveUserToCache(fresh);
  return fresh;
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  if (!uid) return null;

  if (isDemoMode) {
    const state = await getDemoState();
    const user = state.users[uid] ?? null;
    if (user) await saveUserToCache(user);
    return user;
  }

  const fb = getFirebaseServices();
  if (!fb) return getCachedUserSync(uid) ?? null;

  const snap = await get(ref(fb.db, `users/${uid}`));
  if (!snap.exists()) return null;
  const profile = snap.val() as UserProfile;
  await saveUserToCache(profile);
  return profile;
}

export async function getUsersByIds(
  uids: string[]
): Promise<Record<string, UserProfile>> {
  const unique = Array.from(new Set(uids.filter(Boolean)));
  const result: Record<string, UserProfile> = {};

  if (isDemoMode) {
    const state = await getDemoState();
    for (const uid of unique) {
      if (state.users[uid]) {
        result[uid] = state.users[uid];
      }
    }
    await saveUsersToCache(Object.values(result));
    return result;
  }

  const fb = getFirebaseServices();
  if (!fb) {
    for (const uid of unique) {
      const cached = getCachedUserSync(uid);
      if (cached) result[uid] = cached;
    }
    return result;
  }

  const missing: string[] = [];
  for (const uid of unique) {
    const cached = getCachedUserSync(uid);
    if (cached) result[uid] = cached;
    else missing.push(uid);
  }

  if (missing.length > 0) {
    await Promise.all(
      missing.map(async (uid) => {
        const snap = await get(ref(fb.db, `users/${uid}`));
        if (snap.exists()) {
          const data = snap.val() as UserProfile;
          result[uid] = data;
          await saveUserToCache(data);
        }
      })
    );
  }

  return result;
}

export function subscribeAuth(
  callback: (profile: UserProfile | null) => void
): () => void {
  if (isDemoMode) {
    let active = true;
    const emit = async () => {
      const state = await getDemoState();
      if (!active) return;
      const profile = state.currentUid
        ? state.users[state.currentUid] ?? null
        : null;
      if (profile) await saveUserToCache(profile);
      callback(profile);
    };
    const unsub = subscribeDemoState(() => {
      void emit();
    });
    return () => {
      active = false;
      unsub();
    };
  }

  const fb = getFirebaseServices();
  if (!fb) {
    callback(null);
    return () => {};
  }

  let unsubProfile: (() => void) | null = null;

  const unsubAuth = onAuthStateChanged(fb.auth, async (fbUser: User | null) => {
    unsubProfile?.();
    unsubProfile = null;

    if (!fbUser) {
      callback(null);
      return;
    }

    try {
      const initial = await ensureInitialRtdbProfile(fbUser);
      callback(initial);

      // Keep local profile synced in realtime whenever RTDB users/{uid} changes
      unsubProfile = onValue(ref(fb.db, `users/${fbUser.uid}`), (snap) => {
        if (!snap.exists()) return;
        const updated = snap.val() as UserProfile;
        void saveUserToCache(updated);
        callback(updated);
      });
    } catch {
      callback(null);
    }
  });

  return () => {
    unsubProfile?.();
    unsubAuth();
  };
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<UserProfile> {
  if (isDemoMode) {
    const cleanEmail = email.trim().toLowerCase();
    const state = await getDemoState();
    const found = Object.values(state.users).find(
      (u) =>
        u.email.toLowerCase() === cleanEmail ||
        u.username === cleanEmail.replace(/^@/, "")
    );
    const chosen = found ?? state.users["demo-me"];
    await mutateDemoState((draft) => {
      draft.currentUid = chosen.uid;
      draft.presence[chosen.uid] = { online: true, lastSeen: Date.now() };
    });
    return chosen;
  }

  const fb = getFirebaseServices();
  if (!fb) throw new Error("Firebase yapılandırılmamış.");

  try {
    const cred = await signInWithEmailAndPassword(fb.auth, email.trim(), password);
    return await ensureInitialRtdbProfile(cred.user);
  } catch (err) {
    throw new Error(getTurkishFirebaseError(err, "Giriş yapılamadı."));
  }
}

export async function signUpWithEmail(
  email: string,
  password: string,
  displayName: string
): Promise<UserProfile> {
  const cleanName =
    displayName.trim() || email.split("@")[0] || "Anlık Kullanıcısı";
  const now = Date.now();

  if (isDemoMode) {
    const uid = `demo-user-${now}`;
    const profile: UserProfile = {
      uid,
      email: email.trim().toLowerCase(),
      username: "",
      displayName: cleanName,
      photoURL: defaultAvatar(cleanName),
      bio: "",
      statusText: "Anlık'ta yeni",
      onboardingComplete: false,
      createdAt: now,
      updatedAt: now,
    };
    await mutateDemoState((draft) => {
      draft.users[uid] = profile;
      draft.currentUid = uid;
      draft.presence[uid] = { online: true, lastSeen: now };
    });
    return profile;
  }

  const fb = getFirebaseServices();
  if (!fb) throw new Error("Firebase yapılandırılmamış.");

  try {
    const cred = await createUserWithEmailAndPassword(
      fb.auth,
      email.trim(),
      password
    );
    await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});

    const profile: UserProfile = {
      uid: cred.user.uid,
      email: email.trim().toLowerCase(),
      username: "",
      displayName: cleanName,
      photoURL: defaultAvatar(cleanName),
      bio: "",
      statusText: "Anlık'ta yeni",
      onboardingComplete: false,
      createdAt: now,
      updatedAt: now,
    };
    await set(ref(fb.db, `users/${cred.user.uid}`), profile);
    await saveUserToCache(profile);
    return profile;
  } catch (err) {
    throw new Error(getTurkishFirebaseError(err, "Hesap oluşturulamadı."));
  }
}

function isStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  const mq = window.matchMedia?.("(display-mode: standalone)").matches;
  const iosStandalone =
    "standalone" in window.navigator &&
    Boolean(
      (window.navigator as Navigator & { standalone?: boolean }).standalone
    );
  return Boolean(mq || iosStandalone);
}

function getFirebaseErrorCode(err: unknown): string {
  if (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    typeof (err as { code?: unknown }).code === "string"
  ) {
    return (err as { code: string }).code;
  }
  return "";
}

export async function signInWithGoogle(): Promise<UserProfile | null> {
  if (isDemoMode) {
    const state = await getDemoState();
    const me = state.users["demo-me"];
    await mutateDemoState((draft) => {
      draft.currentUid = me.uid;
      draft.presence[me.uid] = { online: true, lastSeen: Date.now() };
    });
    return me;
  }

  const fb = getFirebaseServices();
  if (!fb) throw new Error("Firebase yapılandırılmamış.");

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  // Standalone PWA mode -> always use redirect flow directly
  if (isStandalonePwa()) {
    try {
      await signInWithRedirect(fb.auth, provider);
      return null;
    } catch (err) {
      throw new Error(
        getTurkishFirebaseError(err, "Google yönlendirmesi başlatılamadı.")
      );
    }
  }

  try {
    const cred = await signInWithPopup(fb.auth, provider);
    return await ensureInitialRtdbProfile(cred.user);
  } catch (err) {
    const code = getFirebaseErrorCode(err);
    if (
      code === "auth/popup-blocked" ||
      code === "auth/operation-not-supported-in-this-environment"
    ) {
      try {
        await signInWithRedirect(fb.auth, provider);
        return null;
      } catch (redirectErr) {
        throw new Error(
          getTurkishFirebaseError(
            redirectErr,
            "Google yönlendirmesi başlatılamadı."
          )
        );
      }
    }
    throw new Error(getTurkishFirebaseError(err, "Google ile giriş başarısız."));
  }
}

let redirectResultPromise: Promise<UserProfile | null> | null = null;

export function resolveGoogleRedirectResult(): Promise<UserProfile | null> {
  if (isDemoMode) return Promise.resolve(null);

  const fb = getFirebaseServices();
  if (!fb) return Promise.resolve(null);

  if (!redirectResultPromise) {
    redirectResultPromise = getRedirectResult(fb.auth)
      .then(async (result) => {
        if (!result?.user) return null;
        return await ensureInitialRtdbProfile(result.user);
      })
      .catch((err) => {
        redirectResultPromise = null;
        throw new Error(
          getTurkishFirebaseError(err, "Google girişi tamamlanamadı.")
        );
      });
  }

  return redirectResultPromise;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const cleanEmail = email.trim();
  if (!cleanEmail) {
    throw new Error("Lütfen e-posta adresinizi girin.");
  }

  if (isDemoMode) {
    return;
  }

  const fb = getFirebaseServices();
  if (!fb) throw new Error("Firebase yapılandırılmamış.");

  try {
    await sendPasswordResetEmail(fb.auth, cleanEmail);
  } catch (err) {
    throw new Error(
      getTurkishFirebaseError(err, "Şifre sıfırlama bağlantısı gönderilemedi.")
    );
  }
}

export async function signOut(): Promise<void> {
  if (isDemoMode) {
    await mutateDemoState((draft) => {
      if (draft.currentUid) {
        draft.presence[draft.currentUid] = {
          online: false,
          lastSeen: Date.now(),
        };
      }
      draft.currentUid = null;
    });
    return;
  }

  const fb = getFirebaseServices();
  if (fb) {
    await firebaseSignOut(fb.auth);
  }
  await clearChatCache();
}

export async function isUsernameAvailable(
  username: string,
  excludeUid?: string
): Promise<boolean> {
  const clean = normalizeUsername(username);
  if (validateUsernameFormat(clean) !== null) return false;

  if (isDemoMode) {
    const state = await getDemoState();
    return !Object.values(state.users).some(
      (u) => u.username === clean && u.uid !== excludeUid
    );
  }

  const fb = getFirebaseServices();
  if (!fb) return true;

  const snap = await get(ref(fb.db, `usernames/${clean}`));
  if (!snap.exists()) return true;
  return snap.val() === excludeUid;
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | "displayName"
      | "username"
      | "photoURL"
      | "bio"
      | "statusText"
      | "onboardingComplete"
    >
  >
): Promise<UserProfile> {
  const nextUpdates = { ...updates, updatedAt: Date.now() };
  let newUsername: string | undefined;

  if (nextUpdates.username !== undefined) {
    const clean = normalizeUsername(nextUpdates.username);
    const formatError = validateUsernameFormat(clean);
    if (formatError) throw new Error(formatError);

    const available = await isUsernameAvailable(clean, uid);
    if (!available) {
      throw new Error("Bu kullanıcı adı zaten alınmış.");
    }
    nextUpdates.username = clean;
    newUsername = clean;
  }

  if (isDemoMode) {
    let updatedProfile: UserProfile | null = null;
    await mutateDemoState((draft) => {
      const existing = draft.users[uid];
      if (!existing) throw new Error("Kullanıcı bulunamadı.");
      updatedProfile = { ...existing, ...nextUpdates };
      draft.users[uid] = updatedProfile;
    });
    if (!updatedProfile) throw new Error("Profil güncellenemedi.");
    await saveUserToCache(updatedProfile);
    return updatedProfile;
  }

  const fb = getFirebaseServices();
  if (!fb) throw new Error("Firebase yapılandırılmamış.");

  try {
    const currentSnap = await get(ref(fb.db, `users/${uid}`));
    const existing = currentSnap.exists()
      ? (currentSnap.val() as UserProfile)
      : null;

    const multiPath: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(nextUpdates)) {
      if (v !== undefined) {
        multiPath[`users/${uid}/${k}`] = v;
      }
    }

    if (newUsername && existing?.username !== newUsername) {
      multiPath[`usernames/${newUsername}`] = uid;
      if (existing?.username) {
        multiPath[`usernames/${existing.username}`] = null;
      }
    }

    await update(ref(fb.db), multiPath);

    if (fb.auth.currentUser && (nextUpdates.displayName || nextUpdates.photoURL)) {
      await updateProfile(fb.auth.currentUser, {
        displayName: nextUpdates.displayName ?? existing?.displayName,
        photoURL: nextUpdates.photoURL ?? existing?.photoURL,
      }).catch(() => {});
    }

    const fresh = await getUserProfile(uid);
    if (!fresh) throw new Error("Güncel profil alınamadı.");
    return fresh;
  } catch (err) {
    throw new Error(getTurkishFirebaseError(err, "Profil kaydedilemedi."));
  }
}

export async function searchUsers(
  term: string,
  excludeUid?: string
): Promise<UserProfile[]> {
  const clean = term.trim().toLowerCase().replace(/^@/, "");

  if (isDemoMode) {
    const state = await getDemoState();
    const list = Object.values(state.users).filter((u) => {
      if (excludeUid && u.uid === excludeUid) return false;
      if (!clean) return true;
      return (
        u.username.toLowerCase().includes(clean) ||
        u.displayName.toLowerCase().includes(clean)
      );
    });
    await saveUsersToCache(list);
    return list;
  }

  const fb = getFirebaseServices();
  if (!fb) return [];

  const snap = await get(query(ref(fb.db, "users"), limitToFirst(100)));
  if (!snap.exists()) return [];

  const raw = snap.val() as Record<string, UserProfile>;
  const all = Object.values(raw).filter((u) => u && u.uid && u.onboardingComplete);
  await saveUsersToCache(all);

  return all.filter((u) => {
    if (excludeUid && u.uid === excludeUid) return false;
    if (!clean) return true;
    return (
      u.username.toLowerCase().includes(clean) ||
      u.displayName.toLowerCase().includes(clean)
    );
  });
}

export async function uploadUserProfilePhoto(
  uid: string,
  input: { compressed?: CompressedImageResult; file?: File },
  onProgress?: (percent: number) => void
): Promise<string> {
  const secureUrl = await uploadAvatarBlob({
    pathPrefix: `avatars/${uid}`,
    compressed: input.compressed,
    file: input.file,
    onProgress,
  });
  await updateUserProfile(uid, { photoURL: secureUrl });
  return secureUrl;
}

export async function switchDemoAccount(uid: string): Promise<void> {
  if (!isDemoMode) return;
  await mutateDemoState((draft) => {
    if (draft.users[uid]) {
      draft.currentUid = uid;
      draft.presence[uid] = { online: true, lastSeen: Date.now() };
    }
  });
}
