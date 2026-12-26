import type { ChatSummary } from "@/types/chat";
import { loadMessagesFromCache } from "@/lib/chatCache";

const prefetchedChats = new Set<string>();

type PrefetchFetcher = (chatId: string) => Promise<void>;

export function prefetchChat(chatId: string, fetcher: PrefetchFetcher): void {
  if (prefetchedChats.has(chatId)) return;
  prefetchedChats.add(chatId);

  void (async () => {
    // First warm memory from IndexedDB, then fetch latest snapshot in background
    await loadMessagesFromCache(chatId);
    try {
      await fetcher(chatId);
    } catch {
      prefetchedChats.delete(chatId);
    }
  })();
}

export function prefetchTopChats(
  chats: ChatSummary[],
  fetcher: PrefetchFetcher,
  count = 5
): void {
  if (typeof window === "undefined") return;
  const targets = chats.slice(0, count).filter((c) => !prefetchedChats.has(c.id));
  if (targets.length === 0) return;

  const schedule =
    typeof window.requestIdleCallback === "function"
      ? window.requestIdleCallback
      : (cb: IdleRequestCallback) =>
          window.setTimeout(
            () => cb({ didTimeout: false, timeRemaining: () => 50 }),
            120
          );

  schedule(() => {
    for (const chat of targets) {
      prefetchChat(chat.id, fetcher);
    }
  });
}

export function resetPrefetchState(): void {
  prefetchedChats.clear();
}
