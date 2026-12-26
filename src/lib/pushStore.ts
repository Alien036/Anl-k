import type { PushSubscription } from "web-push";

// Ephemeral in-memory registry for local/dev testing; production deployments should persist in Firestore users/{uid}/pushSubscriptions
const subscriptionRegistry = new Map<string, PushSubscription>();

export function saveStoredSubscription(
  uid: string,
  subscription: PushSubscription
): void {
  subscriptionRegistry.set(uid, subscription);
}

export function getStoredSubscription(
  uid: string
): PushSubscription | undefined {
  return subscriptionRegistry.get(uid);
}
