"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getStoredUser, roleHomePath } from "@/lib/auth";

export default function RootPage() {
  const router = useRouter();
  useEffect(() => {
    const user = getStoredUser();
    if (user) router.replace(roleHomePath(user.role));
    else router.replace("/auth");
  }, []);
  return null;
}
