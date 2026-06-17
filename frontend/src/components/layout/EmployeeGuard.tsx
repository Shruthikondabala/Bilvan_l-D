"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getStoredUser } from "@/lib/auth";

export function EmployeeGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  useEffect(() => {
    const user = getStoredUser();
    if (!user) { router.replace("/auth"); return; }
    if (user.role !== "employee") { router.replace("/auth"); return; }
    // Redirect to onboarding if they registered but haven't completed it
    if (localStorage.getItem("onboarding_pending") === "true") {
      router.replace("/onboarding");
    }
  }, [router]);

  return <>{children}</>;
}
