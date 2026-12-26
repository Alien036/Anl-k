"use client";

import React from "react";
import Link from "next/link";
import { Lock, MessageSquarePlus, Users } from "lucide-react";

export default function MessagesIndexPage() {
  return (
    <div className="flex-1 flex flex-col items-center justify-between p-8 text-center anlik-chat-wallpaper">
      <div />

      <div className="relative z-10 max-w-md space-y-5">
        <div className="mx-auto w-20 h-20 rounded-3xl bg-[#161717] border border-[#262727] shadow-2xl flex items-center justify-center">
          <div className="w-12 h-12 rounded-2xl bg-[#25d366] flex items-center justify-center text-[#111b21] font-extrabold text-2xl shadow-lg shadow-[#25d366]/20">
            A
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-2xl font-bold tracking-tight text-[#e9edef]">
            Anlık
          </h2>
          <p className="text-sm text-[#8696a0] leading-relaxed">
            Bir sohbet seçin veya yeni konuşma başlatın.
          </p>
        </div>

        <div className="flex items-center justify-center gap-2.5 pt-1">
          <Link
            href="/messages/new-group"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#222525] hover:bg-[#2a2c2c] border border-[#2f3232] text-xs font-semibold text-[#e9edef] transition-colors"
          >
            <Users className="w-4 h-4 text-[#25d366]" />
            <span>Yeni Grup Oluştur</span>
          </Link>
          <Link
            href="/calls"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#144d37] hover:bg-[#195f44] text-xs font-semibold text-[#e9edef] transition-colors"
          >
            <MessageSquarePlus className="w-4 h-4 text-[#25d366]" />
            <span>Arama Geçmişi</span>
          </Link>
        </div>
      </div>

      <div className="relative z-10 flex items-center gap-1.5 text-xs text-[#8696a0]">
        <Lock className="w-3.5 h-3.5 text-[#25d366]" />
        <span>Kişisel mesajlarınız AES-256-GCM ile şifrelenerek korunur</span>
      </div>
    </div>
  );
}
