"use client";

import React, { Suspense } from "react";
import { usePathname } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { ChatListPanel } from "@/components/messages/ChatListPanel";

export default function MessagesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isListRoute = pathname === "/messages";

  return (
    <AppShell>
      <div className="flex-1 flex min-h-0 overflow-hidden bg-[#0d1111]">
        {/* Column 2: Persistent Chat List Panel (340px-380px on md+, full-width on mobile /messages) */}
        <aside
          className={`${
            isListRoute ? "flex w-full" : "hidden"
          } md:flex md:w-[340px] lg:w-[380px] md:shrink-0 flex-col bg-[#161717] border-r border-[#262727] min-h-0`}
        >
          <Suspense fallback={<div className="flex-1 bg-[#161717]" />}>
            <ChatListPanel />
          </Suspense>
        </aside>

        {/* Column 3: Main Chat Area */}
        <section
          className={`${
            isListRoute ? "hidden md:flex" : "flex"
          } flex-1 flex-col min-w-0 min-h-0 overflow-hidden bg-[#0d1111]`}
        >
          {children}
        </section>
      </div>
    </AppShell>
  );
}
