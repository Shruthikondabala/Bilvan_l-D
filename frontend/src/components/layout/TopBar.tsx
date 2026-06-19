"use client";

import { useRouter } from "next/navigation";
import { clearUser, getStoredUser } from "@/lib/auth";
import { LogOut, GraduationCap } from "lucide-react";

interface TopBarProps {
  role: string;
}

export function TopBar({ role }: TopBarProps) {
  const router = useRouter();
  const user = getStoredUser();

  function handleSignOut() {
    clearUser();
    router.push("/auth");
  }

  return (
    <header className="app-topbar h-16 shrink-0 flex items-center px-5 sm:px-7 justify-between border-b border-white/10 z-50 relative">
      {/* Brand */}
      <div className="flex items-center gap-3">
        <div className="brand-mark w-9 h-9 rounded-[10px] flex items-center justify-center">
          <GraduationCap size={17} className="text-white" />
        </div>
        <div className="flex items-center gap-2">
          <span className="font-extrabold text-white text-base tracking-tight">L&amp;D Platform</span>
          <span className="text-blue-200/40 text-sm mx-1 hidden sm:inline">|</span>
          <span className="text-blue-100/75 text-sm font-medium capitalize hidden sm:inline">{role} Portal</span>
        </div>
      </div>

      {/* User + Sign out */}
      <div className="flex items-center gap-3">
        {user?.name && (
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-white/10 rounded-full flex items-center justify-center border-2 border-white/35 text-white text-sm font-bold">
              {user.name.charAt(0).toUpperCase()}
            </div>
            <span className="text-sm text-white/90 font-semibold hidden sm:block">{user.name}</span>
          </div>
        )}
        <button
          onClick={handleSignOut}
          className="flex items-center gap-1.5 text-sm text-white/80 hover:text-white border border-white/25 hover:border-white/50 hover:bg-white/10 px-3.5 py-2 rounded-lg transition-all"
        >
          <LogOut size={13} />
          Sign out
        </button>
      </div>
    </header>
  );
}
