"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { MessageSquareText, Phone, Settings, Users } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { InstallPwaButton } from "@/components/pwa/InstallPwaButton";
import { useApp } from "@/context/AppContext";

export function BottomNav() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, totalUnread } = useApp();

  const isInsideChatThread =
    pathname.startsWith("/messages/") && pathname !== "/messages/new-group";
  const isGroupsTab =
    pathname === "/messages/new-group" ||
    (pathname.startsWith("/messages") && searchParams.get("filter") === "groups");
  const isChatsActive = pathname.startsWith("/messages") && !isGroupsTab;
  const isCallsActive = pathname.startsWith("/calls");
  const isSettingsActive = pathname.startsWith("/settings");
  const isProfileActive = pathname.startsWith("/profile");

  return (
    <nav
      aria-label="Ana navigasyon"
      className={`${
        isInsideChatThread ? "hidden md:flex" : "flex"
      } fixed md:static bottom-0 inset-x-0 z-30 md:w-14 md:shrink-0 md:flex-col md:justify-between bg-[#161717] border-t md:border-t-0 md:border-r border-[#262727] safe-bottom`}
    >
      {/* Desktop Top Icons (56px Rail) */}
      <div className="hidden md:flex flex-col items-center gap-2 pt-3">
        <Link
          href="/messages"
          title="Sohbetler"
          aria-label="Sohbetler"
          className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
            isChatsActive
              ? "bg-[#2a2c2c] text-[#25d366]"
              : "text-[#aebac1] hover:bg-[#222525] hover:text-[#e9edef]"
          }`}
        >
          <MessageSquareText className="w-5 h-5" strokeWidth={isChatsActive ? 2.2 : 1.8} />
          {totalUnread > 0 ? (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#25d366] text-[#111b21] text-[10px] font-bold flex items-center justify-center ring-2 ring-[#161717]">
              {totalUnread > 99 ? "99+" : totalUnread}
            </span>
          ) : null}
        </Link>

        <Link
          href="/calls"
          title="Aramalar"
          aria-label="Aramalar"
          className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
            isCallsActive
              ? "bg-[#2a2c2c] text-[#25d366]"
              : "text-[#aebac1] hover:bg-[#222525] hover:text-[#e9edef]"
          }`}
        >
          <Phone className="w-5 h-5" strokeWidth={isCallsActive ? 2.2 : 1.8} />
        </Link>

        <Link
          href="/messages?filter=groups"
          title="Gruplar"
          aria-label="Gruplar"
          className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
            isGroupsTab
              ? "bg-[#2a2c2c] text-[#25d366]"
              : "text-[#aebac1] hover:bg-[#222525] hover:text-[#e9edef]"
          }`}
        >
          <Users className="w-5 h-5" strokeWidth={isGroupsTab ? 2.2 : 1.8} />
        </Link>
      </div>

      {/* Desktop Bottom Icons (Install PWA + Settings + User Profile Avatar) */}
      <div className="hidden md:flex flex-col items-center gap-3 pb-3.5">
        <InstallPwaButton variant="icon" />

        <Link
          href="/settings"
          title="Ayarlar"
          aria-label="Ayarlar"
          className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
            isSettingsActive
              ? "bg-[#2a2c2c] text-[#25d366]"
              : "text-[#aebac1] hover:bg-[#222525] hover:text-[#e9edef]"
          }`}
        >
          <Settings className="w-5 h-5" strokeWidth={isSettingsActive ? 2.2 : 1.8} />
        </Link>

        <Link
          href="/profile"
          title={user ? `${user.displayName} (@${user.username})` : "Profil"}
          aria-label="Profil"
          className={`p-0.5 rounded-full transition-all ${
            isProfileActive
              ? "ring-2 ring-[#25d366]"
              : "hover:ring-2 hover:ring-[#3a3d3d]"
          }`}
        >
          <Avatar
            src={user?.photoURL}
            name={user?.displayName || "Profil"}
            size="sm"
          />
        </Link>
      </div>

      {/* Mobile Bottom Navigation Bar (< md) */}
      <div className="flex md:hidden flex-1 items-center justify-around px-2 py-1.5">
        <Link
          href="/messages"
          className={`relative flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-2xl transition-colors ${
            isChatsActive ? "text-[#25d366]" : "text-[#8696a0]"
          }`}
        >
          <div className="relative">
            <MessageSquareText className="w-5 h-5" strokeWidth={isChatsActive ? 2.3 : 1.8} />
            {totalUnread > 0 ? (
              <span className="absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#25d366] text-[#111b21] text-[10px] font-bold flex items-center justify-center ring-2 ring-[#161717]">
                {totalUnread > 99 ? "99+" : totalUnread}
              </span>
            ) : null}
          </div>
          <span className="text-[10px] font-medium">Sohbetler</span>
        </Link>

        <Link
          href="/calls"
          className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-2xl transition-colors ${
            isCallsActive ? "text-[#25d366]" : "text-[#8696a0]"
          }`}
        >
          <Phone className="w-5 h-5" strokeWidth={isCallsActive ? 2.3 : 1.8} />
          <span className="text-[10px] font-medium">Aramalar</span>
        </Link>

        <Link
          href="/messages?filter=groups"
          className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-2xl transition-colors ${
            isGroupsTab ? "text-[#25d366]" : "text-[#8696a0]"
          }`}
        >
          <Users className="w-5 h-5" strokeWidth={isGroupsTab ? 2.3 : 1.8} />
          <span className="text-[10px] font-medium">Gruplar</span>
        </Link>

        <Link
          href="/profile"
          className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-2xl transition-colors ${
            isProfileActive ? "text-[#25d366]" : "text-[#8696a0]"
          }`}
        >
          <Avatar
            src={user?.photoURL}
            name={user?.displayName || "Profil"}
            size="xs"
            className={isProfileActive ? "ring-2 ring-[#25d366] rounded-full" : ""}
          />
          <span className="text-[10px] font-medium">Profil</span>
        </Link>

        <Link
          href="/settings"
          className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-2xl transition-colors ${
            isSettingsActive ? "text-[#25d366]" : "text-[#8696a0]"
          }`}
        >
          <Settings className="w-5 h-5" strokeWidth={isSettingsActive ? 2.3 : 1.8} />
          <span className="text-[10px] font-medium">Ayarlar</span>
        </Link>
      </div>
    </nav>
  );
}
