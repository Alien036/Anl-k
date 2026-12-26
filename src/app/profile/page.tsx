"use client";

import React, { useEffect, useRef, useState } from "react";
import { AtSign, Camera, Check, Copy, Users } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Header } from "@/components/layout/Header";
import { Avatar } from "@/components/ui/Avatar";
import { ImageCropModal } from "@/components/ui/ImageCropModal";
import { useApp } from "@/context/AppContext";
import {
  searchUsers,
  switchDemoAccount,
  updateUserProfile,
  uploadUserProfilePhoto,
} from "@/services/authService";
import { validateImageFile } from "@/lib/cloudinary";
import { isDemoMode } from "@/lib/firebase";
import type { CompressedImageResult } from "@/lib/imageCompress";
import type { UserProfile } from "@/types/chat";

export default function ProfilePage() {
  const { user } = useApp();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [statusText, setStatusText] = useState("");
  const [bio, setBio] = useState("");
  const [photoURL, setPhotoURL] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [demoUsers, setDemoUsers] = useState<UserProfile[]>([]);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName);
    setUsername(user.username);
    setStatusText(user.statusText);
    setBio(user.bio);
    setPhotoURL(user.photoURL);
  }, [user]);

  useEffect(() => {
    if (!isDemoMode) return;
    void searchUsers("").then(setDemoUsers);
  }, [user?.uid]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      validateImageFile(file);
      setCropSrc(URL.createObjectURL(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Görsel seçilemedi.");
    }
    e.target.value = "";
  };

  const handleCropComplete = async (res: CompressedImageResult) => {
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropSrc(null);
    if (!user) return;
    setUploadingPhoto(true);
    setUploadPercent(0);
    setError(null);
    try {
      const url = await uploadUserProfilePhoto(
        user.uid,
        { compressed: res },
        setUploadPercent
      );
      setPhotoURL(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Profil fotoğrafı yüklenemedi."
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setSaving(true);
    try {
      await updateUserProfile(user.uid, {
        displayName: displayName.trim(),
        username: username.trim().toLowerCase().replace(/^@/, ""),
        statusText: statusText.trim(),
        bio: bio.trim(),
        photoURL,
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Güncelleme başarısız.");
    } finally {
      setSaving(false);
    }
  };

  const handleCopyHandle = () => {
    if (!user) return;
    void navigator.clipboard?.writeText(`@${user.username}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <AppShell>
      <Header title="Profil" subtitle={user ? `@${user.username}` : undefined} />

      <div className="flex-1 overflow-y-auto pb-24 md:pb-8">
        <div className="max-w-xl mx-auto p-4 sm:p-6 space-y-6">
          {/* Avatar Card */}
          <div className="flex flex-col items-center gap-3 p-6 rounded-3xl bg-zinc-900/70 border border-zinc-800/80">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="relative group"
            >
              <Avatar
                src={photoURL}
                name={displayName || "Anlık"}
                size="2xl"
                online
              />
              <span className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-indigo-500 group-hover:bg-indigo-400 text-white flex items-center justify-center ring-4 ring-zinc-900 shadow-lg">
                <Camera className="w-4 h-4" />
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="text-center">
              {uploadingPhoto ? (
                <p className="text-xs text-indigo-400 mb-1">
                  Fotoğraf yükleniyor... %{uploadPercent}
                </p>
              ) : null}
              <h2 className="text-lg font-bold text-white">{displayName}</h2>
              <button
                type="button"
                onClick={handleCopyHandle}
                className="inline-flex items-center gap-1.5 mt-1 px-3 py-1 rounded-full bg-zinc-800/80 hover:bg-zinc-800 text-xs text-indigo-300 transition-colors"
              >
                <span>@{username}</span>
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
              </button>
            </div>
          </div>

          {/* Profile Form */}
          <form
            onSubmit={handleSave}
            className="space-y-4 p-5 rounded-3xl bg-zinc-900/70 border border-zinc-800/80"
          >
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">
                Görünen Ad
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">
                Kullanıcı Adı
              </label>
              <div className="relative">
                <AtSign className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-2xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">Durum</label>
              <input
                type="text"
                value={statusText}
                onChange={(e) => setStatusText(e.target.value)}
                placeholder="Örn. Müsait, Toplantıda..."
                className="w-full px-4 py-3 rounded-2xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">
                Biyografi
              </label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl bg-zinc-950 border border-zinc-800 text-sm text-white resize-none focus:outline-none focus:border-indigo-500"
              />
            </div>

            {error ? (
              <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-2xl bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>
                {saving
                  ? "Kaydediliyor..."
                  : savedNotice
                    ? "Profil Güncellendi!"
                    : "Değişiklikleri Kaydet"}
              </span>
            </button>
          </form>

          {/* Demo Account Switcher */}
          {isDemoMode && demoUsers.length > 0 ? (
            <div className="p-5 rounded-3xl bg-zinc-900/70 border border-indigo-500/25 space-y-3">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-400" />
                <h3 className="text-sm font-semibold text-white">
                  Demo Hesap Değiştirici
                </h3>
              </div>
              <p className="text-xs text-zinc-400">
                Farklı bir kullanıcı olarak mesajlaşma, okundu bilgisi ve grup rollerini test etmek için tek dokunuşla hesap değiştirin.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {demoUsers.map((du) => {
                  const active = du.uid === user?.uid;
                  return (
                    <button
                      key={du.uid}
                      type="button"
                      onClick={() => void switchDemoAccount(du.uid)}
                      className={`flex items-center gap-2.5 p-2.5 rounded-2xl border text-left transition-colors ${
                        active
                          ? "bg-indigo-500/15 border-indigo-500/50"
                          : "bg-zinc-950/70 border-zinc-800 hover:border-zinc-700"
                      }`}
                    >
                      <Avatar src={du.photoURL} name={du.displayName} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-white truncate">
                          {du.displayName}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          @{du.username}
                        </p>
                      </div>
                      {active ? (
                        <span className="text-[10px] font-semibold text-indigo-300">
                          Aktif
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <ImageCropModal
        imageSrc={cropSrc}
        onCancel={() => {
          if (cropSrc) URL.revokeObjectURL(cropSrc);
          setCropSrc(null);
        }}
        onComplete={(res) => void handleCropComplete(res)}
      />
    </AppShell>
  );
}
