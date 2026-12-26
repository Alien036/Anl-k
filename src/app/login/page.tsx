"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import {
  resolveGoogleRedirectResult,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from "@/services/authService";
import { getTurkishFirebaseError } from "@/lib/firebaseErrors";
import { isDemoMode } from "@/lib/firebase";
import { useApp } from "@/context/AppContext";

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export default function LoginPage() {
  const { user, authLoading } = useApp();
  const router = useRouter();

  const [mode, setMode] = useState<"login" | "register" | "reset">("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkingRedirect, setCheckingRedirect] = useState(true);

  useEffect(() => {
    let active = true;
    void resolveGoogleRedirectResult()
      .then((profile) => {
        if (!active) return;
        if (profile) {
          router.replace(
            profile.onboardingComplete ? "/messages" : "/onboarding"
          );
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(getTurkishFirebaseError(err, "Google girişi tamamlanamadı."));
      })
      .finally(() => {
        if (active) setCheckingRedirect(false);
      });

    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!authLoading && user) {
      router.replace(user.onboardingComplete ? "/messages" : "/onboarding");
    }
  }, [authLoading, router, user]);

  const switchMode = (next: "login" | "register" | "reset") => {
    setMode(next);
    setError(null);
    setInfo(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);

    try {
      if (mode === "reset") {
        await sendPasswordReset(email);
        setInfo(
          "Şifre sıfırlama bağlantısı e-posta adresinize gönderildi. Lütfen gelen kutunuzu (ve spam klasörünü) kontrol edin."
        );
        return;
      }

      if (mode === "register") {
        if (!displayName.trim()) {
          throw new Error("Lütfen adınızı ve soyadınızı girin.");
        }
        if (password.length < 6) {
          throw new Error("Şifre en az 6 karakter uzunluğunda olmalıdır.");
        }
        const profile = await signUpWithEmail(email, password, displayName);
        router.replace(profile.onboardingComplete ? "/messages" : "/onboarding");
        return;
      }

      const profile = await signInWithEmail(email, password);
      router.replace(profile.onboardingComplete ? "/messages" : "/onboarding");
    } catch (err) {
      setError(getTurkishFirebaseError(err, "İşlem tamamlanamadı."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const profile = await signInWithGoogle();
      if (profile) {
        router.replace(profile.onboardingComplete ? "/messages" : "/onboarding");
      }
      // If profile is null, signInWithRedirect has initiated navigation
    } catch (err) {
      setError(getTurkishFirebaseError(err, "Google ile giriş başarısız."));
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center p-5 bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.18),_transparent_55%),#09090b]">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-3">
          <div className="mx-auto w-16 h-16 rounded-3xl bg-gradient-to-br from-indigo-500 via-violet-500 to-sky-500 flex items-center justify-center text-white font-extrabold text-3xl shadow-2xl shadow-indigo-500/30">
            A
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">
              Anlık
            </h1>
            <p className="text-sm text-zinc-400 mt-1">
              Ultra hızlı, şifreli mesajlaşma ve görüntülü arama
            </p>
          </div>
        </div>

        <div className="bg-zinc-900/80 border border-zinc-800/90 backdrop-blur-xl rounded-3xl p-6 space-y-5 shadow-2xl">
          {mode === "reset" ? (
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => switchMode("login")}
                className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white mb-1 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Giriş ekranına dön</span>
              </button>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-400" />
                <span>Şifre Sıfırlama</span>
              </h2>
              <p className="text-xs text-zinc-400">
                Kayıtlı e-posta adresinizi girin, size sıfırlama bağlantısı gönderelim.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 p-1 rounded-2xl bg-zinc-950 border border-zinc-800">
              <button
                type="button"
                onClick={() => switchMode("login")}
                className={`py-2 text-xs font-semibold rounded-xl transition-colors ${
                  mode === "login"
                    ? "bg-indigo-500 text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Giriş Yap
              </button>
              <button
                type="button"
                onClick={() => switchMode("register")}
                className={`py-2 text-xs font-semibold rounded-xl transition-colors ${
                  mode === "register"
                    ? "bg-indigo-500 text-white"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Kayıt Ol
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "register" ? (
              <div className="relative">
                <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ad Soyad"
                  className="w-full pl-10 pr-4 py-3 rounded-2xl bg-zinc-950 border border-zinc-800 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
                />
              </div>
            ) : null}

            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="E-posta adresi"
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-zinc-950 border border-zinc-800 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            {mode !== "reset" ? (
              <div className="space-y-1.5">
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    autoComplete={
                      mode === "register" ? "new-password" : "current-password"
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === "register" ? "Şifre (en az 6 karakter)" : "Şifre"
                    }
                    className="w-full pl-10 pr-11 py-3 rounded-2xl bg-zinc-950 border border-zinc-800 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-zinc-300"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {mode === "login" ? (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => switchMode("reset")}
                      className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors"
                    >
                      Şifremi unuttum
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {error ? (
              <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2.5 leading-relaxed">
                {error}
              </p>
            ) : null}

            {info ? (
              <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-2.5 flex items-start gap-2 leading-relaxed">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{info}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 disabled:opacity-60 text-sm font-semibold text-white flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/25 transition-all active:scale-[0.99]"
            >
              <span>
                {submitting
                  ? "İşleniyor..."
                  : mode === "reset"
                    ? "Sıfırlama Bağlantısı Gönder"
                    : mode === "login"
                      ? "Giriş Yap"
                      : "Hesap Oluştur"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {mode !== "reset" ? (
            <>
              <div className="relative flex items-center py-1">
                <div className="flex-1 border-t border-zinc-800" />
                <span className="px-3 text-[11px] text-zinc-500">veya</span>
                <div className="flex-1 border-t border-zinc-800" />
              </div>

              <button
                type="button"
                onClick={() => void handleGoogle()}
                disabled={submitting || checkingRedirect}
                className="w-full py-3 rounded-2xl bg-zinc-950 hover:bg-zinc-800 disabled:opacity-60 border border-zinc-800 text-sm font-medium text-zinc-100 flex items-center justify-center gap-2.5 transition-colors"
              >
                {checkingRedirect ? (
                  <span>Google oturumu kontrol ediliyor...</span>
                ) : isDemoMode ? (
                  <>
                    <Sparkles className="w-4 h-4 text-indigo-400" />
                    <span>Demo Hesabı ile Hemen Başla</span>
                  </>
                ) : (
                  <>
                    <GoogleIcon />
                    <span>Google ile Giriş Yap</span>
                  </>
                )}
              </button>
            </>
          ) : null}
        </div>

        <p className="text-center text-xs text-zinc-500 flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>AES-256-GCM şifreleme & Cache-First mimari</span>
        </p>
      </div>
    </div>
  );
}
