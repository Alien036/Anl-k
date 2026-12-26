"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AtSign,
  Camera,
  Check,
  Loader2,
  LogOut,
  Sparkles,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { ImageCropModal } from "@/components/ui/ImageCropModal";
import {
  isUsernameAvailable,
  normalizeUsername,
  signOut,
  updateUserProfile,
  uploadUserProfilePhoto,
  validateUsernameFormat,
} from "@/services/authService";
import { validateImageFile } from "@/lib/cloudinary";
import { getTurkishFirebaseError } from "@/lib/firebaseErrors";
import { useApp } from "@/context/AppContext";
import type { CompressedImageResult } from "@/lib/imageCompress";

export default function OnboardingPage() {
  const { user, authLoading } = useApp();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [statusText, setStatusText] = useState("Anlık kullanıyor");
  const [photoURL, setPhotoURL] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [cropSrc, setCropSrc] = useState<string | null>(null);

  const [usernameStatus, setUsernameStatus] = useState<
    "idle" | "checking" | "available" | "taken" | "invalid"
  >("idle");
  const [usernameHint, setUsernameHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (user.onboardingComplete) {
      router.replace("/messages");
      return;
    }
    setDisplayName((prev) => prev || user.displayName || "");
    setUsername(
      (prev) =>
        prev ||
        user.username ||
        normalizeUsername(user.displayName || user.email.split("@")[0] || "")
    );
    setBio((prev) => prev || user.bio || "");
    setPhotoURL((prev) => prev || user.photoURL || "");
  }, [authLoading, router, user]);

  useEffect(() => {
    const clean = normalizeUsername(username);
    if (!clean) {
      setUsernameStatus("idle");
      setUsernameHint(null);
      return;
    }
    const formatErr = validateUsernameFormat(clean);
    if (formatErr) {
      setUsernameStatus("invalid");
      setUsernameHint(formatErr);
      return;
    }

    let cancelled = false;
    setUsernameStatus("checking");
    setUsernameHint("Kontrol ediliyor...");

    const timer = window.setTimeout(() => {
      void isUsernameAvailable(clean, user?.uid)
        .then((ok) => {
          if (cancelled) return;
          setUsernameStatus(ok ? "available" : "taken");
          setUsernameHint(
            ok ? `@${clean} kullanılabilir` : "Bu kullanıcı adı zaten alınmış."
          );
        })
        .catch(() => {
          if (!cancelled) {
            setUsernameStatus("idle");
            setUsernameHint(null);
          }
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username, user?.uid]);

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

  const handleCropDone = async (res: CompressedImageResult) => {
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
      setError(getTurkishFirebaseError(err, "Profil fotoğrafı yüklenemedi."));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);

    const cleanName = displayName.trim();
    if (cleanName.length < 2) {
      setError("Görünen ad en az 2 karakter olmalıdır.");
      return;
    }

    const cleanUsername = normalizeUsername(username);
    const formatErr = validateUsernameFormat(cleanUsername);
    if (formatErr) {
      setError(formatErr);
      return;
    }

    setSaving(true);
    try {
      await updateUserProfile(user.uid, {
        displayName: cleanName,
        username: cleanUsername,
        bio: bio.trim(),
        statusText: statusText.trim() || "Anlık kullanıyor",
        photoURL,
        onboardingComplete: true,
      });
      router.replace("/messages");
    } catch (err) {
      setError(getTurkishFirebaseError(err, "Profil kaydedilemedi."));
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    router.replace("/login");
  };

  if (authLoading || !user) return null;

  const submitDisabled =
    saving ||
    uploadingPhoto ||
    usernameStatus === "checking" ||
    usernameStatus === "taken" ||
    usernameStatus === "invalid" ||
    !displayName.trim() ||
    normalizeUsername(username).length < 3;

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-5 bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.16),_transparent_55%),#09090b]">
      <div className="w-full max-w-md bg-zinc-900/85 border border-zinc-800 rounded-3xl p-6 space-y-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-400">
              <Sparkles className="w-3.5 h-3.5" />
              <span>İlk Kurulum</span>
            </div>
            <h1 className="text-xl font-bold text-white">
              Profilinizi Tamamlayın
            </h1>
            <p className="text-xs text-zinc-400">
              Görünen adınızı ve benzersiz{" "}
              <span className="text-zinc-200">@kullaniciadi</span> bilginizi belirleyin.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            title="Çıkış Yap"
            className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => fileRef.current?.click()}
              className="relative group disabled:opacity-60"
            >
              <Avatar src={photoURL} name={displayName || "A"} size="2xl" />
              <span className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-indigo-500 group-hover:bg-indigo-400 text-white flex items-center justify-center ring-4 ring-zinc-900 shadow-lg transition-colors">
                {uploadingPhoto ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <span className="text-[11px] text-zinc-400">
              {uploadingPhoto
                ? `Fotoğraf yükleniyor... %${uploadPercent}`
                : "Profil fotoğrafı ekle (isteğe bağlı, kırpma destekli)"}
            </span>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-300">
              Görünen Ad <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={50}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Örn. Mehmet Kaya"
              className="w-full px-4 py-3 rounded-2xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-300">
              Kullanıcı Adı <span className="text-rose-400">*</span>
            </label>
            <div className="relative">
              <AtSign className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                maxLength={24}
                value={username}
                onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                placeholder="kullaniciadi"
                className="w-full pl-10 pr-28 py-3 rounded-2xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
              {usernameStatus !== "idle" ? (
                <span
                  className={`absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] font-medium ${
                    usernameStatus === "available"
                      ? "text-emerald-400"
                      : usernameStatus === "checking"
                        ? "text-zinc-400"
                        : "text-rose-400"
                  }`}
                >
                  {usernameStatus === "available"
                    ? "Müsait"
                    : usernameStatus === "checking"
                      ? "Kontrol..."
                      : usernameStatus === "taken"
                        ? "Alınmış"
                        : "Geçersiz"}
                </span>
              ) : null}
            </div>
            {usernameHint ? (
              <p
                className={`text-[11px] px-1 ${
                  usernameStatus === "available"
                    ? "text-emerald-400"
                    : usernameStatus === "checking"
                      ? "text-zinc-400"
                      : "text-rose-400"
                }`}
              >
                {usernameHint}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-300">
              Durum (isteğe bağlı)
            </label>
            <input
              type="text"
              maxLength={60}
              value={statusText}
              onChange={(e) => setStatusText(e.target.value)}
              placeholder="Örn. Müsait"
              className="w-full px-4 py-3 rounded-2xl bg-zinc-950 border border-zinc-800 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-300">
              Biyografi (isteğe bağlı)
            </label>
            <textarea
              rows={2}
              maxLength={160}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Kendinizden kısaca bahsedin..."
              className="w-full px-4 py-2.5 rounded-2xl bg-zinc-950 border border-zinc-800 text-sm text-white resize-none focus:outline-none focus:border-indigo-500"
            />
          </div>

          {error ? (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2.5">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitDisabled}
            className="w-full py-3 rounded-2xl bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            <span>{saving ? "Kaydediliyor..." : "Profili Kaydet ve Başla"}</span>
          </button>
        </form>
      </div>

      <ImageCropModal
        imageSrc={cropSrc}
        onCancel={() => {
          if (cropSrc) URL.revokeObjectURL(cropSrc);
          setCropSrc(null);
        }}
        onComplete={(res) => void handleCropDone(res)}
      />
    </div>
  );
}
