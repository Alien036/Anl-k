"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/context/AppContext";

export default function HomePage() {
  const { user, authLoading } = useApp();
  const router = useRouter();

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
    } else if (!user.onboardingComplete) {
      router.replace("/onboarding");
    } else {
      router.replace("/messages");
    }
  }, [authLoading, router, user]);

  return (
    <div className="h-[100dvh] flex flex-col items-center justify-center bg-zinc-950 gap-3">
      <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-sky-500 flex items-center justify-center text-white font-extrabold text-2xl shadow-xl shadow-indigo-500/25">
        A
      </div>
      <p className="text-sm text-zinc-400">Anlık başlatılıyor...</p>
    </div>
  );
}
