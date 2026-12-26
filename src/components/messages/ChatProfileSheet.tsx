"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  Copy,
  Crown,
  Image as ImageIcon,
  Link2,
  LogOut,
  Phone,
  Play,
  RefreshCw,
  Shield,
  UserMinus,
  UserPlus,
  Video,
} from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Avatar } from "@/components/ui/Avatar";
import { ImageCropModal } from "@/components/ui/ImageCropModal";
import {
  addGroupMembers,
  canManageGroup,
  leaveGroup,
  regenerateGroupInviteCode,
  removeGroupMember,
  setGroupMemberRole,
  updateGroupInfo,
} from "@/services/groupService";
import { searchUsers } from "@/services/authService";
import { uploadAvatarBlob } from "@/services/mediaService";
import {
  getCloudinaryVideoPosterUrl,
  optimizeCloudinaryUrl,
  validateImageFile,
} from "@/lib/cloudinary";
import type { CompressedImageResult } from "@/lib/imageCompress";
import type { ChatSummary, MediaAttachment, UserProfile } from "@/types/chat";

interface ChatProfileSheetProps {
  open: boolean;
  onClose: () => void;
  chat: ChatSummary;
  currentUser: UserProfile;
  peerUser?: UserProfile;
  usersMap: Record<string, UserProfile>;
  sharedMedia: MediaAttachment[];
  onOpenMedia: (mediaId: string) => void;
  onStartCall?: (mode: "audio" | "video") => void;
  onLeftGroup?: () => void;
}

export function ChatProfileSheet({
  open,
  onClose,
  chat,
  currentUser,
  peerUser,
  usersMap,
  sharedMedia,
  onOpenMedia,
  onStartCall,
  onLeftGroup,
}: ChatProfileSheetProps) {
  const [tab, setTab] = useState<"info" | "media">("info");
  const [editingGroup, setEditingGroup] = useState(false);
  const [groupName, setGroupName] = useState(chat.name ?? "");
  const [groupDesc, setGroupDesc] = useState(chat.description ?? "");
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [addingMember, setAddingMember] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [candidates, setCandidates] = useState<UserProfile[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const isGroup = chat.type === "group";
  const isAdmin = canManageGroup(chat, currentUser.uid);

  const membersList = useMemo(() => {
    return chat.participantIds.map((uid) => ({
      uid,
      profile: usersMap[uid],
      role: chat.members?.[uid]?.role ?? "member",
    }));
  }, [chat.members, chat.participantIds, usersMap]);

  const handleOpenAddMember = async () => {
    setAddingMember(true);
    const all = await searchUsers("", currentUser.uid);
    setCandidates(all.filter((u) => !chat.participantIds.includes(u.uid)));
  };

  const handleSaveGroupMeta = async () => {
    if (!groupName.trim()) return;
    await updateGroupInfo(
      chat.id,
      { name: groupName, description: groupDesc },
      currentUser.displayName
    );
    setEditingGroup(false);
  };

  const handleGroupPhotoCrop = async (res: CompressedImageResult) => {
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropSrc(null);
    const url = await uploadAvatarBlob({
      pathPrefix: `groups/${chat.id}`,
      compressed: res,
    });
    await updateGroupInfo(chat.id, { photoURL: url }, currentUser.displayName);
  };

  const handleCopyInvite = () => {
    if (!chat.inviteCode) return;
    void navigator.clipboard?.writeText(chat.inviteCode);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const filteredCandidates = candidates.filter((u) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q)
    );
  });

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        title={isGroup ? "Grup Bilgisi" : "Sohbet Profili"}
        subtitle={
          isGroup
            ? `${chat.participantIds.length} üye`
            : peerUser
              ? `@${peerUser.username}`
              : undefined
        }
      >
        {/* Tab Switcher */}
        <div className="px-4 pt-3">
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-zinc-950 border border-zinc-800">
            <button
              type="button"
              onClick={() => setTab("info")}
              className={`py-2 text-xs font-semibold rounded-xl transition-colors ${
                tab === "info"
                  ? "bg-indigo-500 text-white"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {isGroup ? "Genel & Üyeler" : "Profil"}
            </button>
            <button
              type="button"
              onClick={() => setTab("media")}
              className={`py-2 text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-1.5 ${
                tab === "media"
                  ? "bg-indigo-500 text-white"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Medya Galerisi ({sharedMedia.length})</span>
            </button>
          </div>
        </div>

        {tab === "media" ? (
          <div className="p-4">
            {sharedMedia.length === 0 ? (
              <div className="py-14 text-center space-y-2">
                <ImageIcon className="w-8 h-8 text-zinc-600 mx-auto" />
                <p className="text-sm text-zinc-400">
                  Bu sohbette henüz paylaşılan fotoğraf veya video yok.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {sharedMedia.map((m) => {
                  const isVideo =
                    m.type === "video" || m.mimeType?.startsWith("video/");
                  const thumbSrc = isVideo
                    ? m.thumbnailUrl ||
                      m.thumbDataUrl ||
                      getCloudinaryVideoPosterUrl(m.url)
                    : optimizeCloudinaryUrl(m.url, { width: 400, crop: "fill" });
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenMedia(m.id);
                      }}
                      className="relative aspect-square rounded-xl overflow-hidden bg-zinc-950 ring-1 ring-white/10 hover:opacity-90 transition-opacity"
                    >
                      {thumbSrc ? (
                        <img
                          src={thumbSrc}
                          alt={m.caption || "Medya"}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-zinc-900">
                          <Video className="w-6 h-6 text-zinc-500" />
                        </div>
                      )}
                      {isVideo ? (
                        <span className="absolute inset-0 bg-black/25 flex items-center justify-center">
                          <span className="w-8 h-8 rounded-full bg-black/70 text-white flex items-center justify-center">
                            <Play className="w-3.5 h-3.5 fill-white translate-x-0.5" />
                          </span>
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="p-5 space-y-5">
            {/* Avatar & Header */}
            <div className="flex flex-col items-center text-center gap-2.5">
              <div className="relative">
                <Avatar
                  src={isGroup ? chat.photoURL : peerUser?.photoURL}
                  name={isGroup ? chat.name || "Grup" : peerUser?.displayName || "Kullanıcı"}
                  size="2xl"
                />
                {isGroup && isAdmin ? (
                  <>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-indigo-500 hover:bg-indigo-400 text-white flex items-center justify-center ring-4 ring-zinc-900"
                    >
                      <Camera className="w-4 h-4" />
                    </button>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          try {
                            validateImageFile(f);
                            setCropSrc(URL.createObjectURL(f));
                          } catch (err) {
                            window.alert(
                              err instanceof Error
                                ? err.message
                                : "Görsel seçilemedi."
                            );
                          }
                        }
                        e.target.value = "";
                      }}
                      className="hidden"
                    />
                  </>
                ) : null}
              </div>

              {isGroup && editingGroup ? (
                <div className="w-full space-y-2.5 pt-1">
                  <input
                    type="text"
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder="Grup adı"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                  <textarea
                    rows={2}
                    value={groupDesc}
                    onChange={(e) => setGroupDesc(e.target.value)}
                    placeholder="Grup açıklaması"
                    className="w-full px-3.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white resize-none focus:outline-none focus:border-indigo-500"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingGroup(false)}
                      className="flex-1 py-2 rounded-xl bg-zinc-800 text-xs font-medium text-zinc-300"
                    >
                      İptal
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveGroupMeta()}
                      className="flex-1 py-2 rounded-xl bg-indigo-500 text-xs font-semibold text-white"
                    >
                      Kaydet
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <h3 className="text-lg font-bold text-white">
                    {isGroup ? chat.name : peerUser?.displayName}
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {isGroup
                      ? chat.description || "Açıklama eklenmemiş"
                      : peerUser?.bio || peerUser?.statusText || "Anlık kullanıcısı"}
                  </p>
                  {isGroup && isAdmin ? (
                    <button
                      type="button"
                      onClick={() => {
                        setGroupName(chat.name ?? "");
                        setGroupDesc(chat.description ?? "");
                        setEditingGroup(true);
                      }}
                      className="mt-2 px-3 py-1 rounded-full bg-zinc-800 hover:bg-zinc-700 text-[11px] font-medium text-indigo-300"
                    >
                      Grup Bilgisini Düzenle
                    </button>
                  ) : null}
                </div>
              )}

              {/* Direct Chat Quick Call Buttons */}
              {!isGroup && onStartCall ? (
                <div className="flex gap-3 pt-2 w-full">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onStartCall("audio");
                    }}
                    className="flex-1 py-2.5 rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white flex items-center justify-center gap-2"
                  >
                    <Phone className="w-4 h-4 text-emerald-400" />
                    <span>Sesli Ara</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onStartCall("video");
                    }}
                    className="flex-1 py-2.5 rounded-2xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/30 text-xs font-semibold text-indigo-200 flex items-center justify-center gap-2"
                  >
                    <Video className="w-4 h-4" />
                    <span>Görüntülü Ara</span>
                  </button>
                </div>
              ) : null}
            </div>

            {/* Group Invite Code */}
            {isGroup && chat.inviteCode ? (
              <div className="p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Link2 className="w-4 h-4 text-indigo-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-zinc-400">Grup Davet Kodu</p>
                    <p className="text-sm font-mono font-bold text-white tracking-wider">
                      {chat.inviteCode}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 flex items-center gap-1"
                  >
                    {copiedCode ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedCode ? "Kopyalandı" : "Kopyala"}</span>
                  </button>
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => void regenerateGroupInviteCode(chat.id)}
                      title="Kodu Yenile"
                      className="p-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* Group Members Management */}
            {isGroup ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                    Üyeler ({membersList.length})
                  </p>
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => void handleOpenAddMember()}
                      className="px-2.5 py-1 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 text-xs font-medium flex items-center gap-1"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Üye Ekle</span>
                    </button>
                  ) : null}
                </div>

                {addingMember ? (
                  <div className="p-3 rounded-2xl bg-zinc-950 border border-indigo-500/30 space-y-2.5">
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Kullanıcı adı veya isim ara..."
                      className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:outline-none focus:border-indigo-500"
                    />
                    <div className="max-h-36 overflow-y-auto space-y-1">
                      {filteredCandidates.length === 0 ? (
                        <p className="text-xs text-zinc-500 text-center py-2">
                          Eklenebilecek kullanıcı bulunamadı.
                        </p>
                      ) : (
                        filteredCandidates.map((u) => (
                          <div
                            key={u.uid}
                            className="flex items-center justify-between p-2 rounded-xl hover:bg-zinc-900"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Avatar
                                src={u.photoURL}
                                name={u.displayName}
                                size="xs"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-white truncate">
                                  {u.displayName}
                                </p>
                                <p className="text-[10px] text-zinc-400 truncate">
                                  @{u.username}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                await addGroupMembers(
                                  chat.id,
                                  [u.uid],
                                  currentUser.displayName,
                                  [u.displayName]
                                );
                                setCandidates((prev) =>
                                  prev.filter((c) => c.uid !== u.uid)
                                );
                              }}
                              className="px-2.5 py-1 rounded-lg bg-indigo-500 text-[11px] font-semibold text-white"
                            >
                              Ekle
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setAddingMember(false)}
                      className="w-full py-1.5 rounded-xl bg-zinc-800 text-xs text-zinc-300"
                    >
                      Kapat
                    </button>
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  {membersList.map(({ uid, profile, role }) => {
                    const isSelf = uid === currentUser.uid;
                    const name = profile?.displayName ?? uid;
                    return (
                      <div
                        key={uid}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-zinc-950/70 border border-zinc-800/70"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            src={profile?.photoURL}
                            name={name}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-zinc-100 truncate">
                              {name} {isSelf ? "(Sen)" : ""}
                            </p>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              {role === "founder" ? (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-400">
                                  <Crown className="w-3 h-3" /> Kurucu
                                </span>
                              ) : role === "admin" ? (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-indigo-400">
                                  <Shield className="w-3 h-3" /> Yönetici
                                </span>
                              ) : (
                                <span className="text-[10px] text-zinc-500">Üye</span>
                              )}
                            </div>
                          </div>
                        </div>

                        {isAdmin && !isSelf && role !== "founder" ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                void setGroupMemberRole(
                                  chat.id,
                                  uid,
                                  role === "admin" ? "member" : "admin",
                                  name
                                )
                              }
                              title={
                                role === "admin"
                                  ? "Yöneticiliği Kaldır"
                                  : "Yönetici Yap"
                              }
                              className="p-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-indigo-300"
                            >
                              <Shield className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void removeGroupMember(
                                  chat.id,
                                  uid,
                                  currentUser.displayName,
                                  name
                                )
                              }
                              title="Gruptan Çıkar"
                              className="p-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    await leaveGroup(
                      chat.id,
                      currentUser.uid,
                      currentUser.displayName
                    );
                    onClose();
                    onLeftGroup?.();
                  }}
                  className="w-full py-3 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-400 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Gruptan Ayrıl</span>
                </button>
              </div>
            ) : null}
          </div>
        )}
      </BottomSheet>

      <ImageCropModal
        imageSrc={cropSrc}
        title="Grup Fotoğrafını Kırp"
        onCancel={() => {
          if (cropSrc) URL.revokeObjectURL(cropSrc);
          setCropSrc(null);
        }}
        onComplete={(res) => void handleGroupPhotoCrop(res)}
      />
    </>
  );
}
