"use client";

import React from "react";

interface HeaderProps {
  title: string;
  subtitle?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
}

export function Header({ title, subtitle, left, right }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-3 px-4 h-16 border-b border-zinc-800/70 bg-zinc-950/85 backdrop-blur-xl safe-top shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        {left}
        <div className="min-w-0">
          <h1 className="text-lg font-bold tracking-tight text-zinc-100 truncate">
            {title}
          </h1>
          {subtitle ? (
            <p className="text-xs text-zinc-400 truncate">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {right ? <div className="flex items-center gap-1.5 shrink-0">{right}</div> : null}
    </header>
  );
}
