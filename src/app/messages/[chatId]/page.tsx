"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Eye,
  Info,
  Lock,
  MoreVertical,
  Palette,
  Phone,
  Pin,
  Search,
  Star,
  Video,
  X,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { ChatBubble } from "@/components/messages/ChatBubble";
import { ChatInput } from "@/components/messages/ChatInput";
import { ChatMessageMenu } from "@/components/messages/ChatMessageMenu";
import { ChatCustomizeSheet } from "@/components/messages/ChatCustomizeSheet";
import { ChatProfileSheet } from "@/components/messages/ChatProfileSheet";
import { MediaLightbox } from "@/components/messages/MediaLightbox";
import { useApp } from "@/context/AppContext";
import { useCall } from "@/context/CallProvider";
import { useKeyboardViewport } from "@/lib/hooks/useKeyboardViewport";
import { useUserPresence } from "@/lib/hooks/usePresence";
import {
  getAllCachedUsersSync,
  getCachedChatByIdSync,
  getCachedMessagesSync,
} from "@/lib/chatCache";
import {
  readChatPrefs,
  subscribeChatPrefs,
  toggleFavoriteChat,
  togglePinnedChat,
} from "@/lib/chatPreferences";
import { getPatternStyle, getThemePreset } from "@/lib/themes";
import { formatLastSeen, formatTimeHeader } from "@/lib/formatTime";
import { getUsersByIds } from "@/services/authService";
import {
  deleteMessageForEveryone,
  deleteMessageForMe,
  markChatAsRead,
  sendImageMessage,
  sendTextMessage,
  sendVideoMessage,
  setTypingHeartbeat,
  setViewingChat,
  subscribeToChatMeta,
  subscribeToMessages,
  subscribeTyping,
  subscribeViewingChat,
  toggleReaction,
  updateChatTheme,
} from "@/services/messageService";
import { uploadChatPhoto, uploadChatVideo } from "@/services/mediaService";
import type {
  ChatMessage,
  ChatSummary,
  MediaAttachment,
  MessageReplyRef,
  TypingUser,
  UploadProgressItem,
  UserProfile,
  ViewingUser,
} from "@/types/chat";

const GROUP_WINDOW_MS = 3 * 60_000;
const TIME_HEADER_GAP_MS = 20 * 60_000;

export default function ChatRoomPage() {
  const params = useParams<{ chatId: string }>();
  const chatId = params?.chatId ?? "";
  const router = useRouter();
  const { user } = useApp();
  const webrtc = useCall();
  const { viewportHeight, keyboardHeight, isKeyboardOpen } =
    useKeyboardViewport();

  const [chat, setChat] = useState<ChatSummary | null>(
    () => getCachedChatByIdSync(chatId) ?? null
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    getCachedMessagesSync(chatId)
  );
  const [usersMap, setUsersMap] = useState<Record<string, UserProfile>>(() => {
    const cached = getAllCachedUsersSync();
    return Object.fromEntries(cached.map((u) => [u.uid, u]));
  });

  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);
  const [viewingUsers, setViewingUsers] = useState<ViewingUser[]>([]);
  const [replyTo, setReplyTo] = useState<MessageReplyRef | null>(null);
  const [menuMessage, setMenuMessage] = useState<ChatMessage | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);

  // In-chat search state
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatQuery, setInChatQuery] = useState("");
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  // Pin / favorite state synced with sidebar
  const [prefs, setPrefs] = useState<{ pinned: string[]; favorites: string[] }>({
    pinned: [],
    favorites: [],
  });

  const [lightboxState, setLightboxState] = useState<{
    open: boolean;
    index: number;
  }>({ open: false, index: 0 });
  const [toast, setToast] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const prevCountRef = useRef(0);

  useEffect(() => {
    setChat(getCachedChatByIdSync(chatId) ?? null);
    setMessages(getCachedMessagesSync(chatId));
    setReplyTo(null);
    setInChatSearchOpen(false);
    setInChatQuery("");
    prevCountRef.current = 0;
  }, [chatId]);

  useEffect(() => {
    if (!user?.uid) return;
    setPrefs(readChatPrefs(user.uid));
    return subscribeChatPrefs(user.uid, setPrefs);
  }, [user?.uid]);

  useEffect(() => {
    if (!chatId) return;
    return subscribeToChatMeta(chatId, setChat);
  }, [chatId]);

  useEffect(() => {
    if (!chatId || !user?.uid) return;
    return subscribeToMessages(chatId, user.uid, setMessages);
  }, [chatId, user?.uid]);

  useEffect(() => {
    if (!chat?.participantIds?.length) return;
    void getUsersByIds(chat.participantIds).then((map) =>
      setUsersMap((prev) => ({ ...prev, ...map }))
    );
  }, [chat?.participantIds]);

  const peerUid = useMemo(() => {
    if (!chat || chat.type !== "direct" || !user) return undefined;
    return chat.participantIds.find((id) => id !== user.uid);
  }, [chat, user]);
  const peerUser = peerUid ? usersMap[peerUid] : undefined;
  const peerPresence = useUserPresence(peerUid);

  useEffect(() => {
    if (!chatId || !user?.uid) return;
    const unsubTyping = subscribeTyping(chatId, user.uid, setTypingUsers);
    const unsubViewing = subscribeViewingChat(chatId, user.uid, setViewingUsers);
    const stopViewing = setViewingChat(chatId, user.uid);
    return () => {
      unsubTyping();
      unsubViewing();
      stopViewing();
    };
  }, [chatId, user?.uid]);

  useEffect(() => {
    if (!chatId || !user?.uid || messages.length === 0) return;
    const unreadIds = messages
      .filter((m) => m.senderId !== user.uid && !m.readBy?.[user.uid])
      .map((m) => m.id);
    if (unreadIds.length > 0 || (chat?.unreadCounts?.[user.uid] ?? 0) > 0) {
      void markChatAsRead(chatId, user.uid, unreadIds);
    }
  }, [chat?.unreadCounts, chatId, messages, user?.uid]);

  useEffect(() => {
    if (messages.length !== prevCountRef.current || isKeyboardOpen) {
      scrollEndRef.current?.scrollIntoView({
        behavior: prevCountRef.current === 0 ? "auto" : "smooth",
      });
      prevCountRef.current = messages.length;
    }
  }, [messages.length, isKeyboardOpen, keyboardHeight, viewportHeight]);

  // In-chat search matches
  const searchMatchIds = useMemo(() => {
    const q = inChatQuery.trim().toLowerCase();
    if (!q) return [];
    return messages
      .filter(
        (m) =>
          !m.deletedForEveryone &&
          m.text &&
          m.text.toLowerCase().includes(q)
      )
      .map((m) => m.id);
  }, [inChatQuery, messages]);

  useEffect(() => {
    if (searchMatchIds.length === 0) {
      setActiveMatchIdx(0);
      return;
    }
    const clamped = Math.min(activeMatchIdx, searchMatchIds.length - 1);
    const targetId = searchMatchIds[clamped];
    const el = document.getElementById(`msg-${targetId}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [activeMatchIdx, searchMatchIds]);

  const allSharedMedia = useMemo<MediaAttachment[]>(() => {
    const out: MediaAttachment[] = [];
    for (const m of messages) {
      if (m.deletedForEveryone || !m.media) continue;
      for (const att of m.media) out.push(att);
    }
    return out;
  }, [messages]);

  const handleOpenMediaById = useCallback(
    (mediaId: string) => {
      const idx = allSharedMedia.findIndex((m) => m.id === mediaId);
      setLightboxState({ open: true, index: idx >= 0 ? idx : 0 });
    },
    [allSharedMedia]
  );

  const handleSendText = useCallback(
    async (text: string) => {
      if (!user || !chat) return;
      await sendTextMessage({
        chatId: chat.id,
        senderId: user.uid,
        text,
        participantIds: chat.participantIds,
        replyTo: replyTo ?? undefined,
      });
      setReplyTo(null);
    },
    [chat, replyTo, user]
  );

  const handleSendPhotos = useCallback(
    async (
      files: File[],
      caption: string,
      onProgress: (items: UploadProgressItem[]) => void
    ) => {
      if (!user || !chat) return;
      const progressState: UploadProgressItem[] = files.map((f, i) => ({
        id: `${i}_${f.name}`,
        fileName: f.name,
        progress: 5,
        previewUrl: "",
      }));
      onProgress([...progressState]);

      const uploaded = await Promise.all(
        files.map((file, idx) =>
          uploadChatPhoto({
            chatId: chat.id,
            file,
            caption: idx === 0 ? caption : undefined,
            onProgress: (pct) => {
              progressState[idx] = { ...progressState[idx], progress: pct };
              onProgress([...progressState]);
            },
          })
        )
      );

      await sendImageMessage({
        chatId: chat.id,
        senderId: user.uid,
        media: uploaded,
        caption,
        participantIds: chat.participantIds,
        replyTo: replyTo ?? undefined,
      });
      setReplyTo(null);
    },
    [chat, replyTo, user]
  );

  const handleSendVideo = useCallback(
    async (
      file: File,
      caption: string,
      onProgress: (items: UploadProgressItem[]) => void
    ) => {
      if (!user || !chat) return;
      const itemId = `vid_${file.name}`;
      onProgress([
        {
          id: itemId,
          fileName: file.name,
          progress: 0,
          previewUrl: "",
          statusText: "Video hazırlanıyor...",
        },
      ]);

      const uploaded = await uploadChatVideo({
        chatId: chat.id,
        file,
        caption,
        onStage: (stage, pct) => {
          onProgress([
            {
              id: itemId,
              fileName: file.name,
              progress: pct,
              previewUrl: "",
              statusText:
                stage === "compressing"
                  ? `Video sıkıştırılıyor... %${pct}`
                  : `Video yükleniyor... %${pct}`,
            },
          ]);
        },
      });

      await sendVideoMessage({
        chatId: chat.id,
        senderId: user.uid,
        media: [uploaded],
        caption,
        participantIds: chat.participantIds,
        replyTo: replyTo ?? undefined,
      });
      setReplyTo(null);
    },
    [chat, replyTo, user]
  );

  const handleTypingChange = useCallback(
    (isTyping: boolean) => {
      if (!chatId || !user) return;
      void setTypingHeartbeat(chatId, user.uid, user.displayName, isTyping);
    },
    [chatId, user]
  );

  const handleToggleReaction = useCallback(
    (messageId: string, emoji: string) => {
      if (!user || !chatId) return;
      void toggleReaction(chatId, messageId, emoji, user.uid);
    },
    [chatId, user]
  );

  const handleCopyText = useCallback((text: string) => {
    void navigator.clipboard?.writeText(text);
    setToast("Mesaj kopyalandı");
    window.setTimeout(() => setToast(null), 1600);
  }, []);

  const handleStartCall = useCallback(
    (mode: "audio" | "video") => {
      if (!chat || !peerUser) return;
      void webrtc.startCall({
        chatId: chat.id,
        peer: {
          uid: peerUser.uid,
          displayName: peerUser.displayName,
          photoURL: peerUser.photoURL,
        },
        mode,
      });
    },
    [chat, peerUser, webrtc]
  );

  if (!user) return null;

  const isGroup = chat?.type === "group";
  const theme = getThemePreset(chat?.theme?.id);
  const patternStyle = getPatternStyle(chat?.theme?.pattern);
  const isPinned = prefs.pinned.includes(chatId);
  const isFavorite = prefs.favorites.includes(chatId);

  const headerTitle = isGroup
    ? chat?.name || "Grup Sohbeti"
    : peerUser?.displayName || "Sohbet";
  const headerPhoto = isGroup ? chat?.photoURL : peerUser?.photoURL;

  const statusText = (() => {
    if (typingUsers.length > 0) {
      if (isGroup) {
        const names = typingUsers.map((t) => t.displayName.split(" ")[0]);
        return `${names.join(", ")} yazıyor...`;
      }
      return "yazıyor...";
    }
    if (!isGroup && viewingUsers.length > 0) {
      return "Sohbeti şu an görüntülüyor";
    }
    if (isGroup) {
      return `${chat?.participantIds.length ?? 0} üye`;
    }
    return formatLastSeen(peerPresence.online, peerPresence.lastSeen);
  })();

  const activeSearchMessageId =
    searchMatchIds.length > 0 ? searchMatchIds[activeMatchIdx] : undefined;

  return (
    <div
      className={`fixed inset-x-0 top-0 h-[var(--app-height,100dvh)] md:static md:h-full flex flex-col min-h-0 overflow-hidden overscroll-none z-20 md:z-auto ${theme.wallpaperClass}`}
    >
      {/* Top Chat Header (#161717) */}
      <header className="relative z-20 flex items-center justify-between gap-2 px-3 sm:px-4 h-[60px] border-b border-[#262727] bg-[#161717] safe-top shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => router.push("/messages")}
            aria-label="Sohbet listesi"
            className="md:hidden p-2 -ml-1 rounded-full text-[#aebac1] hover:text-[#e9edef] hover:bg-[#222525]"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="flex items-center gap-3 min-w-0 text-left hover:opacity-90 transition-opacity"
          >
            <Avatar
              src={headerPhoto}
              name={headerTitle}
              size="md"
              online={!isGroup && peerPresence.online}
            />
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-[#e9edef] truncate">
                {headerTitle}
              </p>
              <p
                className={`text-xs truncate flex items-center gap-1 ${
                  typingUsers.length > 0 || (!isGroup && viewingUsers.length > 0)
                    ? "text-[#25d366] font-medium"
                    : "text-[#8696a0]"
                }`}
              >
                {!isGroup &&
                viewingUsers.length > 0 &&
                typingUsers.length === 0 ? (
                  <Eye className="w-3 h-3 shrink-0" />
                ) : null}
                <span className="truncate">{statusText}</span>
              </p>
            </div>
          </button>
        </div>

        {/* Right Actions: Video Call, Audio Call, In-Chat Search, 3-Dot Menu */}
        <div className="flex items-center gap-1 shrink-0 relative">
          {!isGroup && peerUser ? (
            <>
              <button
                type="button"
                onClick={() => handleStartCall("video")}
                aria-label="Görüntülü Arama"
                title="Görüntülü Arama"
                className="w-9 h-9 rounded-full text-[#aebac1] hover:text-[#25d366] hover:bg-[#222525] flex items-center justify-center transition-colors"
              >
                <Video className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => handleStartCall("audio")}
                aria-label="Sesli Arama"
                title="Sesli Arama"
                className="w-9 h-9 rounded-full text-[#aebac1] hover:text-[#25d366] hover:bg-[#222525] flex items-center justify-center transition-colors"
              >
                <Phone className="w-[18px] h-[18px]" />
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={() => {
              setInChatSearchOpen((v) => !v);
              setInChatQuery("");
              setActiveMatchIdx(0);
            }}
            aria-label="Sohbet içi arama"
            title="Sohbette ara"
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
              inChatSearchOpen
                ? "bg-[#222525] text-[#25d366]"
                : "text-[#aebac1] hover:text-[#e9edef] hover:bg-[#222525]"
            }`}
          >
            <Search className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={() => setHeaderMenuOpen((v) => !v)}
            aria-label="Sohbet menüsü"
            title="Diğer seçenekler"
            className="w-9 h-9 rounded-full text-[#aebac1] hover:text-[#e9edef] hover:bg-[#222525] flex items-center justify-center transition-colors"
          >
            <MoreVertical className="w-[18px] h-[18px]" />
          </button>

          {headerMenuOpen ? (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setHeaderMenuOpen(false)}
              />
              <div className="absolute right-0 top-11 z-40 w-52 py-1.5 rounded-xl bg-[#222525] border border-[#323535] shadow-2xl animate-fade-in">
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    setProfileOpen(true);
                  }}
                  className="w-full px-4 py-2.5 text-left text-sm text-[#e9edef] hover:bg-[#2a2c2c] flex items-center gap-2.5"
                >
                  <Info className="w-4 h-4 text-[#8696a0]" />
                  <span>{isGroup ? "Grup bilgisi & medya" : "Kişi bilgisi & medya"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    setCustomizeOpen(true);
                  }}
                  className="w-full px-4 py-2.5 text-left text-sm text-[#e9edef] hover:bg-[#2a2c2c] flex items-center gap-2.5"
                >
                  <Palette className="w-4 h-4 text-[#8696a0]" />
                  <span>Sohbet teması</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPrefs(togglePinnedChat(user.uid, chatId));
                    setHeaderMenuOpen(false);
                  }}
                  className="w-full px-4 py-2.5 text-left text-sm text-[#e9edef] hover:bg-[#2a2c2c] flex items-center gap-2.5"
                >
                  <Pin className="w-4 h-4 text-[#8696a0]" />
                  <span>{isPinned ? "Sabitlemeyi kaldır" : "Sohbeti sabitle"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPrefs(toggleFavoriteChat(user.uid, chatId));
                    setHeaderMenuOpen(false);
                  }}
                  className="w-full px-4 py-2.5 text-left text-sm text-[#e9edef] hover:bg-[#2a2c2c] flex items-center gap-2.5"
                >
                  <Star className="w-4 h-4 text-[#25d366]" />
                  <span>{isFavorite ? "Favorilerden çıkar" : "Favorilere ekle"}</span>
                </button>
              </div>
            </>
          ) : null}
        </div>
      </header>

      {/* Inline In-Chat Search Strip */}
      {inChatSearchOpen ? (
        <div className="relative z-10 flex items-center gap-2 px-4 py-2 bg-[#161717] border-b border-[#262727] animate-fade-in">
          <Search className="w-4 h-4 text-[#8696a0] shrink-0" />
          <input
            type="text"
            autoFocus
            value={inChatQuery}
            onChange={(e) => {
              setInChatQuery(e.target.value);
              setActiveMatchIdx(0);
            }}
            placeholder="Sohbette mesaj ara..."
            className="flex-1 bg-transparent text-sm text-[#e9edef] placeholder:text-[#8696a0] focus:outline-none"
          />
          {inChatQuery.trim() ? (
            <span className="text-xs text-[#8696a0] shrink-0">
              {searchMatchIds.length === 0
                ? "0 sonuç"
                : `${activeMatchIdx + 1} / ${searchMatchIds.length}`}
            </span>
          ) : null}
          {searchMatchIds.length > 1 ? (
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setActiveMatchIdx((i) =>
                    i <= 0 ? searchMatchIds.length - 1 : i - 1
                  )
                }
                aria-label="Önceki sonuç"
                className="p-1 rounded-full text-[#aebac1] hover:bg-[#222525]"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveMatchIdx((i) =>
                    i >= searchMatchIds.length - 1 ? 0 : i + 1
                  )
                }
                aria-label="Sonraki sonuç"
                className="p-1 rounded-full text-[#aebac1] hover:bg-[#222525]"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setInChatSearchOpen(false);
              setInChatQuery("");
            }}
            aria-label="Aramayı kapat"
            className="p-1 rounded-full text-[#8696a0] hover:text-[#e9edef] hover:bg-[#222525]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      {/* Message Stream */}
      <div
        style={patternStyle}
        className="relative z-10 flex-1 overflow-y-auto py-3 space-y-0.5 scroll-smooth"
      >
        {/* Encryption Notice */}
        <div className="flex justify-center px-4 mb-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#161717]/90 border border-[#262727] text-[11px] text-[#8696a0]">
            <Lock className="w-3 h-3 text-[#25d366] shrink-0" />
            <span>Mesajlar AES-256-GCM ile şifrelenerek iletilir.</span>
          </div>
        </div>

        {messages.map((msg, idx) => {
          const prev = idx > 0 ? messages[idx - 1] : null;
          const next = idx < messages.length - 1 ? messages[idx + 1] : null;

          const showTimeHeader =
            !prev || msg.createdAt - prev.createdAt >= TIME_HEADER_GAP_MS;

          const isFirstInBlock =
            showTimeHeader ||
            !prev ||
            prev.senderId !== msg.senderId ||
            prev.type === "system" ||
            prev.type === "call" ||
            msg.createdAt - prev.createdAt > GROUP_WINDOW_MS;

          const isLastInBlock =
            !next ||
            next.senderId !== msg.senderId ||
            next.type === "system" ||
            next.type === "call" ||
            next.createdAt - msg.createdAt > GROUP_WINDOW_MS;

          return (
            <React.Fragment key={msg.id}>
              {showTimeHeader ? (
                <div className="flex justify-center my-3">
                  <span className="px-3 py-1 rounded-lg bg-[#161717]/90 border border-[#262727] text-[11px] font-medium text-[#8696a0] shadow-sm">
                    {formatTimeHeader(msg.createdAt)}
                  </span>
                </div>
              ) : null}

              <ChatBubble
                message={msg}
                isOwn={msg.senderId === user.uid}
                isGroup={Boolean(isGroup)}
                isFirstInBlock={isFirstInBlock}
                isLastInBlock={isLastInBlock}
                sender={usersMap[msg.senderId]}
                theme={theme}
                currentUid={user.uid}
                participantCount={chat?.participantIds.length ?? 2}
                highlightQuery={inChatSearchOpen ? inChatQuery : undefined}
                isActiveSearchMatch={activeSearchMessageId === msg.id}
                onOpenMenu={setMenuMessage}
                onToggleReaction={handleToggleReaction}
                onOpenMedia={handleOpenMediaById}
              />
            </React.Fragment>
          );
        })}

        {/* Typing Bubble Indicator */}
        {typingUsers.length > 0 ? (
          <div className="px-4 sm:px-6 lg:px-10 pt-2 flex items-center gap-2">
            <div className="px-3.5 py-2 rounded-lg bg-[#222525] inline-flex items-center gap-2 text-xs text-[#aebac1] shadow-sm">
              <span className="flex gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#25d366] animate-bounce [animation-delay:0ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#25d366] animate-bounce [animation-delay:120ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#25d366] animate-bounce [animation-delay:240ms]" />
              </span>
              <span>
                {isGroup
                  ? `${typingUsers.map((t) => t.displayName.split(" ")[0]).join(", ")} yazıyor...`
                  : "Yazıyor..."}
              </span>
            </div>
          </div>
        ) : null}

        <div ref={scrollEndRef} />
      </div>

      {/* Toast Notification */}
      {toast ? (
        <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-[#222525] border border-[#323636] text-xs font-medium text-[#e9edef] shadow-lg animate-fade-in">
          {toast}
        </div>
      ) : null}

      {/* Composer Input */}
      <ChatInput
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        onSendText={handleSendText}
        onSendPhotos={handleSendPhotos}
        onSendVideo={handleSendVideo}
        onTypingChange={handleTypingChange}
      />

      {/* Message Context Menu Sheet */}
      <ChatMessageMenu
        message={menuMessage}
        currentUid={user.uid}
        isGroup={Boolean(isGroup)}
        usersMap={usersMap}
        onClose={() => setMenuMessage(null)}
        onReact={(emoji) => {
          if (menuMessage) handleToggleReaction(menuMessage.id, emoji);
        }}
        onReply={(msg) =>
          setReplyTo({
            messageId: msg.id,
            senderId: msg.senderId,
            senderName:
              msg.senderId === user.uid
                ? "Sen"
                : usersMap[msg.senderId]?.displayName ?? "Kullanıcı",
            preview:
              msg.text ||
              (msg.type === "video"
                ? "🎬 Video"
                : msg.type === "image"
                  ? "📷 Fotoğraf"
                  : "Mesaj"),
            type: msg.type,
          })
        }
        onCopy={handleCopyText}
        onDeleteForMe={(id) => void deleteMessageForMe(chatId, id, user.uid)}
        onDeleteForEveryone={(id) => void deleteMessageForEveryone(chatId, id)}
      />

      {/* Shared Chat Theme Customization Sheet */}
      {chat ? (
        <ChatCustomizeSheet
          open={customizeOpen}
          onClose={() => setCustomizeOpen(false)}
          currentTheme={chat.theme}
          onSaveTheme={(nextTheme) =>
            updateChatTheme(chat.id, { ...nextTheme, updatedBy: user.uid })
          }
        />
      ) : null}

      {/* Chat Profile / Group Info & Media Gallery Sheet */}
      {chat ? (
        <ChatProfileSheet
          open={profileOpen}
          onClose={() => setProfileOpen(false)}
          chat={chat}
          currentUser={user}
          peerUser={peerUser}
          usersMap={usersMap}
          sharedMedia={allSharedMedia}
          onOpenMedia={handleOpenMediaById}
          onStartCall={!isGroup && peerUser ? handleStartCall : undefined}
          onLeftGroup={() => router.replace("/messages")}
        />
      ) : null}

      {/* Full-screen Zoomable Media Lightbox */}
      <MediaLightbox
        items={allSharedMedia}
        initialIndex={lightboxState.index}
        open={lightboxState.open}
        onClose={() => setLightboxState((s) => ({ ...s, open: false }))}
      />
    </div>
  );
}
