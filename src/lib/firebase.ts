import {
  getApp,
  getApps,
  initializeApp,
  type FirebaseApp,
  type FirebaseOptions,
} from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getDatabase, type Database } from "firebase/database";

const firebaseConfig: FirebaseOptions = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL ?? "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

export const isDemoMode = !isFirebaseConfigured;

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Database;
}

let cachedServices: FirebaseServices | null = null;

function initFirebaseClient(): FirebaseServices | null {
  if (!isFirebaseConfigured || typeof window === "undefined") {
    return null;
  }
  if (cachedServices) {
    return cachedServices;
  }

  const appInstance =
    getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  const authInstance = getAuth(appInstance);
  const dbInstance = firebaseConfig.databaseURL
    ? getDatabase(appInstance, firebaseConfig.databaseURL)
    : getDatabase(appInstance);

  cachedServices = {
    app: appInstance,
    auth: authInstance,
    db: dbInstance,
  };
  return cachedServices;
}

export function getFirebaseServices(): FirebaseServices | null {
  return initFirebaseClient();
}

const initial = initFirebaseClient();

export const app: FirebaseApp | null = initial?.app ?? null;
export const auth: Auth | null = initial?.auth ?? null;
export const db: Database | null = initial?.db ?? null;
