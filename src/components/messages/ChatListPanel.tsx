"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  CheckCheck,
  ChevronDown,
  Image as ImageIcon,
  LogOut,
  MessageSquarePlus,
  MoreVertical,
  Phone,
  Pin,
  Search,
  Settings,
  Star,
  Users,
  Video,
  X,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { GroupCreateModal } from "@/components/messages/GroupCreateModal";
import { useApp } from "@/context/AppContext";
import { useUserPresence } from "@/lib/hooks/usePresence";
import { getUsersByIds, searchUsers, signOut } from "@/services/authService";
import {
  getOrCreateDirectChat,
  prefetchChatMessages,
} from "@/services/messageService";
import { prefetchChat, prefetchTopChats } from "@/lib/chatPrefetch";
import { getAllCachedUsersSync } from "@/lib/chatCache";
import {
  readChatPrefs,
  subscribeChatPrefs,
  toggleFavoriteChat,
  togglePinnedChat,
} from "@/lib/chatPreferences";
import { formatRelativeTime } from "@/lib/formatTime";
import type { ChatSummary, UserProfile } from "@/types/chat";

type FilterTab = "all" | "unread" | "favorites" | "groups";

function ChatListRow({
  chat,
  currentUid,
  peerUser,
  active,
  isPinned,
  isFavorite,
  onTogglePin,
  onToggleFavorite,
}: {
  chat: ChatSummary;
  currentUid: string;
  peerUser?: UserProfile;
  active: boolean;
  isPinned: boolean;
  isFavorite: boolean;
  onTogglePin: () => void;
  onToggleFavorite: () => void;
}) {
  const [rowMenuOpen, setRowMenuOpen] = useState(false);
  const peerPresence = useUserPresence(
    chat.type === "direct" ? peerUser?.uid : undefined
  );
  const unread = chat.unreadCounts?.[currentUid] ?? 0;
  const title =
    chat.type === "group"
      ? chat.name || "Grup Sohbeti"
      : peerUser?.displayName || "Kullanıcı";
  const avatar = chat.type === "group" ? chat.photoURL : peerUser?.photoURL;
  const isOutgoingLast = chat.lastMessageSenderId === currentUid;
  const peerUnread =
    chat.type === "direct" && peerUser
      ? (chat.unreadCounts?.[peerUser.uid] ?? 0)
      : 0;
  const outgoingRead = isOutgoingLast && peerUnread === 0;

  return (
    <div className="relative group">
      <Link
        href={`/messages/${chat.id}`}
        onMouseEnter={() => prefetchChat(chat.id, prefetchChatMessages)}
        onTouchStart={() => prefetchChat(chat.id, prefetchChatMessages)}
        onContextMenu={(e) => {
          e.preventDefault();
          setRowMenuOpen((v) => !v);
        }}
        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
          active ? "bg-[#2a2c2c]" : "hover:bg-[#202222]"
        }`}
      >
        <Avatar
          src={avatar}
          name={title}
          size="lg"
          online={chat.type === "direct" ? peerPresence.online : false}
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[15px] font-medium text-[#e9edef] truncate flex items-center gap-1.5">
              {chat.type === "group" ? (
                <Users className="w-3.5 h-3.5 text-[#8696a0] shrink-0" />
              ) : null}
              <span className="truncate">{title}</span>
              {isFavorite ? (
                <Star className="w-3 h-3 text-[#25d366] fill-[#25d366] shrink-0" />
              ) : null}
            </p>
            <span
              className={`text-[11px] shrink-0 ${
                unread > 0 ? "text-[#25d366] font-semibold" : "text-[#8696a0]"
              }`}
            >
              {formatRelativeTime(chat.lastMessageAt || chat.createdAt)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 mt-0.5">
            <p
              className={`text-[13px] truncate flex items-center gap-1 ${
                unread > 0 ? "text-[#e9edef] font-medium" : "text-[#8696a0]"
              }`}
            >
              {isOutgoingLast && chat.lastMessageType !== "system" ? (
                <CheckCheck
                  className={`w-4 h-4 shrink-0 ${
                    outgoingRead ? "text-[#53bdeb]" : "text-[#8696a0]"
                  }`}
                />
              ) : null}
              {chat.lastMessageType === "image" ? (
                <ImageIcon className="w-3.5 h-3.5 text-[#8696a0] shrink-0" />
              ) : chat.lastMessageType === "video" ? (
                <Video className="w-3.5 h-3.5 text-[#8696a0] shrink-0" />
              ) : chat.lastMessageType === "call" ? (
                <Phone className="w-3.5 h-3.5 text-[#8696a0] shrink-0" />
              ) : null}
              <span className="truncate">
                {chat.lastMessageText || "Henüz mesaj yok"}
              </span>
            </p>

            <div className="flex items-center gap-1.5 shrink-0">
              {isPinned ? (
                <Pin className="w-3.5 h-3.5 text-[#8696a0] rotate-45" />
              ) : null}
              {unread > 0 ? (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#25d366] text-[#111b21] text-[11px] font-bold flex items-center justify-center">
                  {unread > 99 ? "99+" : unread}
                </span>
              ) : null}
              <button
                type="button"
                aria-label="Sohbet menüsü"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setRowMenuOpen((v) => !v);
                }}
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 rounded-full text-[#8696a0] hover:text-[#e9edef] hover:bg-[#323636] transition-opacity"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </Link>

      {rowMenuOpen ? (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setRowMenuOpen(false)}
          />
          <div className="absolute right-3 top-12 z-40 w-48 py-1.5 rounded-xl bg-[#222525] border border-[#323535] shadow-2xl animate-fade-in">
            <button
              type="button"
              onClick={() => {
                onTogglePin();
                setRowMenuOpen(false);
              }}
              className="w-full px-3.5 py-2 text-left text-xs text-[#e9edef] hover:bg-[#2a2c2c] flex items-center gap-2.5"
            >
              <Pin className="w-3.5 h-3.5 text-[#8696a0]" />
              <span>{isPinned ? "Sabitlemeyi kaldır" : "Sohbeti sabitle"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleFavorite();
                setRowMenuOpen(false);
              }}
              className="w-full px-3.5 py-2 text-left text-xs text-[#e9edef] hover:bg-[#2a2c2c] flex items-center gap-2.5"
            >
              <Star className="w-3.5 h-3.5 text-[#25d366]" />
              <span>
                {isFavorite ? "Favorilerden çıkar" : "Favorilere ekle"}
              </span>
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}

export function ChatListPanel() {
  const { user, chats } = useApp();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterTab>("all");
  const [usersMap, setUsersMap] = useState<Record<string, UserProfile>>(() => {
    const cached = getAllCachedUsersSync();
    return Object.fromEntries(cached.map((u) => [u.uid, u]));
  });
  const [prefs, setPrefs] = useState<{ pinned: string[]; favorites: string[] }>({
    pinned: [],
    favorites: [],
  });

  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [userResults, setUserResults] = useState<UserProfile[]>([]);
  const [inlineContactMatches, setInlineContactMatches] = useState<UserProfile[]>([]);

  const headerMenuRef = useRef<HTMLDivElement | null>(null);

  // Sync ?filter=groups from left icon rail
  useEffect(() => {
    const param = searchParams.get("filter");
    if (param === "groups") {
      setActiveFilter("groups");
    }
  }, [searchParams]);

  // Load pinned & favorite prefs
  useEffect(() => {
    if (!user?.uid) return;
    setPrefs(readChatPrefs(user.uid));
    return subscribeChatPrefs(user.uid, setPrefs);
  }, [user?.uid]);

  // Hydrate peer profiles for chats
  useEffect(() => {
    const allIds = chats.flatMap((c) => c.participantIds);
    if (allIds.length === 0) return;
    void getUsersByIds(allIds).then((map) =>
      setUsersMap((prev) => ({ ...prev, ...map }))
    );
  }, [chats]);

  // Background prefetch top 5 chats during browser idle time
  useEffect(() => {
    if (chats.length > 0) {
      prefetchTopChats(chats, prefetchChatMessages, 5);
    }
  }, [chats]);

  // Live user search when typing into the main rounded pill search bar
  useEffect(() => {
    if (!user?.uid) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setInlineContactMatches([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void searchUsers(trimmed, user.uid).then((list) => {
        if (!cancelled) setInlineContactMatches(list.slice(0, 6));
      });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, user?.uid]);

  // User search inside "New Direct Chat" sheet
  useEffect(() => {
    if (!newChatOpen || !user) return;
    void searchUsers(userSearch, user.uid).then(setUserResults);
  }, [newChatOpen, user, userSearch]);

  const unreadChatCount = useMemo(() => {
    if (!user?.uid) return 0;
    return chats.filter((c) => (c.unreadCounts?.[user.uid] ?? 0) > 0).length;
  }, [chats, user?.uid]);

  const groupCount = useMemo(
    () => chats.filter((c) => c.type === "group").length,
    [chats]
  );

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matches = chats.filter((chat) => {
      if (activeFilter === "unread") {
        if ((chat.unreadCounts?.[user?.uid ?? ""] ?? 0) <= 0) return false;
      } else if (activeFilter === "favorites") {
        if (!prefs.favorites.includes(chat.id)) return false;
      } else if (activeFilter === "groups") {
        if (chat.type !== "group") return false;
      }

      if (!q) return true;
      if (chat.type === "group") {
        return (
          chat.name?.toLowerCase().includes(q) ||
          chat.lastMessageText?.toLowerCase().includes(q)
        );
      }
      const otherUid = chat.participantIds.find((id) => id !== user?.uid);
      const other = otherUid ? usersMap[otherUid] : undefined;
      return (
        other?.displayName.toLowerCase().includes(q) ||
        other?.username.toLowerCase().includes(q) ||
        chat.lastMessageText?.toLowerCase().includes(q)
      );
    });

    // Sort pinned chats above unpinned while preserving recency within each bucket
    return [...matches].sort((a, b) => {
      const aPinned = prefs.pinned.includes(a.id) ? 1 : 0;
      const bPinned = prefs.pinned.includes(b.id) ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      return (b.lastMessageAt || b.createdAt) - (a.lastMessageAt || a.createdAt);
    });
  }, [activeFilter, chats, prefs.favorites, prefs.pinned, searchQuery, user?.uid, usersMap]);

  const handleStartDirectChat = async (target: UserProfile) => {
    if (!user) return;
    const chat = await getOrCreateDirectChat(user.uid, target.uid);
    setNewChatOpen(false);
    setSearchQuery("");
    router.push(`/messages/${chat.id}`);
  };

  if (!user) return null;

  const filterPills: { id: FilterTab; label: string; count?: number }[] = [
    { id: "all", label: "Tümü" },
    { id: "unread", label: "Okunmamış", count: unreadChatCount },
    { id: "favorites", label: "Favoriler" },
    { id: "groups", label: "Gruplar", count: groupCount },
  ];

  return (
    <div className="flex flex-col h-full bg-[#161717]">
      {/* Top Header */}
      <div className="px-4 pt-3.5 pb-2.5 space-y-3 safe-top shrink-0">
        <div className="flex items-center justify-between">
          <h1 className="text-[22px] font-bold tracking-tight text-[#e9edef]">
            Sohbetler
          </h1>

          <div className="flex items-center gap-2 relative" ref={headerMenuRef}>
            <button
              type="button"
              onClick={() => setNewChatOpen(true)}
              aria-label="Yeni Sohbet veya Grup"
              title="Yeni Sohbet"
              className="w-9 h-9 rounded-full bg-[#25d366] hover:bg-[#20bd5a] text-[#111b21] flex items-center justify-center shadow-md shadow-[#25d366]/15 transition-colors"
            >
              <MessageSquarePlus className="w-[18px] h-[18px]" strokeWidth={2.2} />
            </button>

            <button
              type="button"
              onClick={() => setHeaderMenuOpen((v) => !v)}
              aria-label="Menü"
              title="Menü"
              className="w-9 h-9 rounded-full text-[#aebac1] hover:text-[#e9edef] hover:bg-[#222525] flex items-center justify-center transition-colors"
            >
              <MoreVertical className="w-5 h-5" />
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
                      setNewChatOpen(true);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm text-[#e9edef] hover:bg-[#2a2c2c] flex items-center gap-2.5"
                  >
                    <MessageSquarePlus className="w-4 h-4 text-[#25d366]" />
                    <span>Yeni sohbet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      setNewGroupOpen(true);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm text-[#e9edef] hover:bg-[#2a2c2c] flex items-center gap-2.5"
                  >
                    <Users className="w-4 h-4 text-[#25d366]" />
                    <span>Yeni grup / Katıl</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      router.push("/settings");
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm text-[#e9edef] hover:bg-[#2a2c2c] flex items-center gap-2.5"
                  >
                    <Settings className="w-4 h-4 text-[#8696a0]" />
                    <span>Ayarlar</span>
                  </button>
                  <div className="my-1 border-t border-[#2f3232]" />
                  <button
                    type="button"
                    onClick={async () => {
                      setHeaderMenuOpen(false);
                      await signOut();
                      router.replace("/login");
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm text-rose-400 hover:bg-[#2a2c2c] flex items-center gap-2.5"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Çıkış yap</span>
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>

        {/* Rounded Pill Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#8696a0] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Aratın veya yeni sohbet başlatın"
            className="w-full pl-10 pr-9 py-2 rounded-full bg-[#222525] border border-transparent focus:border-[#25d366]/60 text-sm text-[#e9edef] placeholder:text-[#8696a0] focus:outline-none transition-colors"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Aramayı temizle"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8696a0] hover:text-[#e9edef]"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}
        </div>

        {/* Horizontal Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {filterPills.map((pill) => {
            const isActive = activeFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  setActiveFilter(pill.id);
                  if (pill.id !== "groups" && searchParams.get("filter") === "groups") {
                    router.replace("/messages");
                  }
                }}
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                  isActive
                    ? "bg-[#103529] text-[#25d366] ring-1 ring-[#1f5c47]"
                    : "bg-[#222525] text-[#aebac1] hover:bg-[#2a2c2c]"
                }`}
              >
                <span>{pill.label}</span>
                {pill.count && pill.count > 0 ? (
                  <span
                    className={`text-[11px] font-semibold ${
                      isActive ? "text-[#25d366]" : "text-[#8696a0]"
                    }`}
                  >
                    {pill.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chat List */}
      <div className="flex-1 overflow-y-auto px-2 pb-24 md:pb-3 space-y-0.5">
        {filteredChats.length === 0 && inlineContactMatches.length === 0 ? (
          <div className="py-16 px-4 text-center space-y-3">
            <p className="text-sm font-medium text-[#8696a0]">
              {searchQuery
                ? "Aramanızla eşleşen sohbet veya kişi yok"
                : activeFilter === "unread"
                  ? "Okunmamış sohbetiniz yok"
                  : activeFilter === "favorites"
                    ? "Henüz favori sohbet eklenmedi"
                    : activeFilter === "groups"
                      ? "Henüz bir grubunuz yok"
                      : "Henüz sohbetiniz yok"}
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() =>
                  activeFilter === "groups"
                    ? setNewGroupOpen(true)
                    : setNewChatOpen(true)
                }
                className="px-4 py-2 rounded-full bg-[#25d366] hover:bg-[#20bd5a] text-xs font-semibold text-[#111b21] transition-colors"
              >
                {activeFilter === "groups"
                  ? "Yeni Grup Oluştur"
                  : "Yeni Sohbet Başlat"}
              </button>
            </div>
          </div>
        ) : (
          <>
            {filteredChats.map((chat) => {
              const otherUid =
                chat.type === "direct"
                  ? chat.participantIds.find((id) => id !== user.uid)
                  : undefined;
              return (
                <ChatListRow
                  key={chat.id}
                  chat={chat}
                  currentUid={user.uid}
                  peerUser={otherUid ? usersMap[otherUid] : undefined}
                  active={pathname === `/messages/${chat.id}`}
                  isPinned={prefs.pinned.includes(chat.id)}
                  isFavorite={prefs.favorites.includes(chat.id)}
                  onTogglePin={() => setPrefs(togglePinnedChat(user.uid, chat.id))}
                  onToggleFavorite={() =>
                    setPrefs(toggleFavoriteChat(user.uid, chat.id))
                  }
                />
              );
            })}

            {/* Live user search matches directly under search bar */}
            {searchQuery.trim() && inlineContactMatches.length > 0 ? (
              <div className="pt-3 mt-2 border-t border-[#262727]">
                <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#25d366]">
                  Kişiler
                </p>
                {inlineContactMatches.map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => void handleStartDirectChat(u)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[#202222] text-left transition-colors"
                  >
                    <Avatar src={u.photoURL} name={u.displayName} size="lg" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-medium text-[#e9edef] truncate">
                        {u.displayName}
                      </p>
                      <p className="text-xs text-[#8696a0] truncate">
                        @{u.username} {u.statusText ? `• ${u.statusText}` : ""}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* New Direct Chat User Search Sheet */}
      <BottomSheet
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        title="Yeni Sohbet"
        subtitle="Kullanıcı adı (@) veya isim ile kişi ara"
      >
        <div className="p-4 space-y-3">
          <button
            type="button"
            onClick={() => {
              setNewChatOpen(false);
              setNewGroupOpen(true);
            }}
            className="w-full flex items-center gap-3 p-3 rounded-2xl bg-[#103529]/60 hover:bg-[#103529] border border-[#1f5c47] text-left transition-colors"
          >
            <span className="w-10 h-10 rounded-full bg-[#25d366] text-[#111b21] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[#e9edef]">
                Yeni Grup Oluştur veya Katıl
              </p>
              <p className="text-xs text-[#8696a0]">
                Arkadaşlarınla grup sohbeti başlat ya da davet kodu gir
              </p>
            </div>
          </button>

          <div className="relative">
            <Search className="w-4 h-4 text-[#8696a0] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="@kullaniciadi veya ad soyad..."
              className="w-full pl-10 pr-4 py-2.5 rounded-full bg-[#161717] border border-[#262727] text-sm text-[#e9edef] placeholder:text-[#8696a0] focus:outline-none focus:border-[#25d366]"
            />
          </div>

          <div className="space-y-1 max-h-72 overflow-y-auto">
            {userResults.length === 0 ? (
              <p className="text-xs text-[#8696a0] text-center py-8">
                Kullanıcı bulunamadı.
              </p>
            ) : (
              userResults.map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => void handleStartDirectChat(u)}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-[#2a2c2c] text-left transition-colors"
                >
                  <Avatar src={u.photoURL} name={u.displayName} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#e9edef] truncate">
                      {u.displayName}
                    </p>
                    <p className="text-xs text-[#8696a0] truncate">
                      @{u.username} {u.statusText ? `• ${u.statusText}` : ""}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </BottomSheet>

      {/* Group Create / Join Modal */}
      <GroupCreateModal
        open={newGroupOpen}
        onClose={() => setNewGroupOpen(false)}
        currentUser={user}
        onCreated={(chat) => router.push(`/messages/${chat.id}`)}
      />
    </div>
  );
}
