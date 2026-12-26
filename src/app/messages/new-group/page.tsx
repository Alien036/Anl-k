"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { GroupCreateModal } from "@/components/messages/GroupCreateModal";
import { useApp } from "@/context/AppContext";

export default function NewGroupPage() {
  const { user } = useApp();
  const router = useRouter();

  if (!user) return null;

  return (
    <div className="flex flex-col h-full bg-zinc-950">
      <Header
        title="Yeni Grup"
        subtitle="Grup oluştur veya davet koduyla katıl"
        left={
          <button
            type="button"
            onClick={() => router.push("/messages")}
            aria-label="Geri"
            className="p-2 -ml-2 rounded-full text-zinc-300 hover:text-white hover:bg-zinc-900"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        }
      />

      <div className="flex-1 overflow-y-auto">
        <div className="max-w-lg mx-auto">
          <GroupCreateModal
            open
            inline
            onClose={() => router.push("/messages")}
            currentUser={user}
            onCreated={(chat) => router.replace(`/messages/${chat.id}`)}
          />
        </div>
      </div>
    </div>
  );
}
