"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, Check, KeyRound, Search, Users } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Avatar } from "@/components/ui/Avatar";
import { ImageCropModal } from "@/components/ui/ImageCropModal";
import { searchUsers } from "@/services/authService";
import { createGroup, joinGroupByInviteCode } from "@/services/groupService";
import { uploadAvatarBlob } from "@/services/mediaService";
import { optimizeCloudinaryUrl, validateImageFile } from "@/lib/cloudinary";
import type { CompressedImageResult } from "@/lib/imageCompress";
import type { ChatSummary, UserProfile } from "@/types/chat";

interface GroupCreateModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  onCreated: (chat: ChatSummary) => void;
  inline?: boolean;
}

export function GroupCreateModal({
  open,
  onClose,
  currentUser,
  onCreated,
  inline = false,
}: GroupCreateModalProps) {
  const [tab, setTab] = useState<"create" | "join">("create");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [photoURL, setPhotoURL] = useState("");
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inviteCode, setInviteCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open && !inline) return;
    void searchUsers(searchTerm, currentUser.uid).then(setUsers);
  }, [currentUser.uid, inline, open, searchTerm]);

  const toggleUser = (uid: string) => {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleCropComplete = async (res: CompressedImageResult) => {
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropSrc(null);
    setError(null);
    try {
      const url = await uploadAvatarBlob({
        pathPrefix: `groups/new_${currentUser.uid}`,
        compressed: res,
      });
      setPhotoURL(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Grup fotoğrafı yüklenemedi."
      );
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Lütfen bir grup adı girin.");
      return;
    }
    setSubmitting(true);
    try {
      const chat = await createGroup({
        name,
        description,
        photoURL: photoURL || undefined,
        creatorId: currentUser.uid,
        creatorName: currentUser.displayName,
        memberIds: selectedIds,
      });
      onCreated(chat);
      setName("");
      setDescription("");
      setPhotoURL("");
      setSelectedIds([]);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Grup oluşturulamadı.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const chat = await joinGroupByInviteCode(
        inviteCode,
        currentUser.uid,
        currentUser.displayName
      );
      onCreated(chat);
      setInviteCode("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gruba katılınamadı.");
    } finally {
      setSubmitting(false);
    }
  };

  const content = (
    <div className="p-5 space-y-5">
      <div className="grid grid-cols-2 p-1 rounded-2xl bg-zinc-950 border border-zinc-800">
        <button
          type="button"
          onClick={() => {
            setTab("create");
            setError(null);
          }}
          className={`py-2 text-xs font-semibold rounded-xl transition-colors ${
            tab === "create"
              ? "bg-indigo-500 text-white"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Yeni Grup Kur
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("join");
            setError(null);
          }}
          className={`py-2 text-xs font-semibold rounded-xl transition-colors ${
            tab === "join"
              ? "bg-indigo-500 text-white"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          Davet Koduyla Katıl
        </button>
      </div>

      {tab === "join" ? (
        <form onSubmit={handleJoin} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-400">
              Grup Davet Kodu
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="Örn. ANLIK2026"
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-zinc-950 border border-zinc-800 text-sm font-mono tracking-wider text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {error ? (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-2xl bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 text-sm font-semibold text-white transition-colors"
          >
            {submitting ? "Katılınıyor..." : "Gruba Katıl"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleCreate} className="space-y-4">
          {/* Group Photo + Name */}
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="relative w-16 h-16 rounded-full bg-zinc-950 border border-zinc-800 hover:border-indigo-500 flex items-center justify-center overflow-hidden shrink-0"
            >
              {photoURL ? (
                <img
                  src={optimizeCloudinaryUrl(photoURL, { width: 200, crop: "fill" })}
                  alt="Grup"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Camera className="w-6 h-6 text-zinc-400" />
              )}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setError(null);
                  try {
                    validateImageFile(f);
                    setCropSrc(URL.createObjectURL(f));
                  } catch (err) {
                    setError(
                      err instanceof Error ? err.message : "Görsel seçilemedi."
                    );
                  }
                }
                e.target.value = "";
              }}
              className="hidden"
            />
            <div className="flex-1 space-y-2">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Grup adı (ör. Hafta Sonu Planı)"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Açıklama (isteğe bağlı)"
                className="w-full px-3.5 py-2 rounded-2xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Member Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">
                Üyeleri Seç ({selectedIds.length})
              </span>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Kişi ara..."
                className="w-full pl-9 pr-3 py-2 rounded-2xl bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="max-h-52 overflow-y-auto space-y-1 pr-1">
              {users.map((u) => {
                const picked = selectedIds.includes(u.uid);
                return (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => toggleUser(u.uid)}
                    className={`w-full flex items-center justify-between p-2.5 rounded-2xl border transition-colors ${
                      picked
                        ? "bg-indigo-500/15 border-indigo-500/45"
                        : "bg-zinc-950/60 border-zinc-800/70 hover:bg-zinc-900"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar src={u.photoURL} name={u.displayName} size="sm" />
                      <div className="text-left min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {u.displayName}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          @{u.username}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                        picked
                          ? "bg-indigo-500 border-indigo-500 text-white"
                          : "border-zinc-700"
                      }`}
                    >
                      {picked ? <Check className="w-3 h-3" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {error ? (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting || !name.trim()}
            className="w-full py-3 rounded-2xl bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors"
          >
            <Users className="w-4 h-4" />
            <span>{submitting ? "Oluşturuluyor..." : "Grubu Oluştur"}</span>
          </button>
        </form>
      )}
    </div>
  );

  if (inline) {
    return (
      <>
        {content}
        <ImageCropModal
          imageSrc={cropSrc}
          title="Grup Fotoğrafını Kırp"
          onCancel={() => {
            if (cropSrc) URL.revokeObjectURL(cropSrc);
            setCropSrc(null);
          }}
          onComplete={(res) => void handleCropComplete(res)}
        />
      </>
    );
  }

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        title="Grup Sohbeti"
        subtitle="Yeni grup oluştur veya davet kodu ile katıl"
      >
        {content}
      </BottomSheet>
      <ImageCropModal
        imageSrc={cropSrc}
        title="Grup Fotoğrafını Kırp"
        onCancel={() => {
          if (cropSrc) URL.revokeObjectURL(cropSrc);
          setCropSrc(null);
        }}
        onComplete={(res) => void handleCropComplete(res)}
      />
    </>
  );
}
