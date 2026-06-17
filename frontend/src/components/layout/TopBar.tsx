"use client";

import { useRouter } from "next/navigation";
import { clearUser, getStoredUser } from "@/lib/auth";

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
    <header className="h-11 bg-gray-200 border-b border-gray-300 flex items-center px-4 justify-between">
      <span className="font-semibold text-gray-800 text-sm">
        Bilvantis L&D &nbsp;|&nbsp; <span className="capitalize">{role}</span>
      </span>
      <div className="flex items-center gap-3">
        <span className="text-xs text-gray-600">{user?.name}</span>
        <button
          onClick={handleSignOut}
          className="text-xs text-gray-500 hover:text-gray-800 underline"
        >
          Sign out
        </button>
      </div>
    </header>
  );
}
