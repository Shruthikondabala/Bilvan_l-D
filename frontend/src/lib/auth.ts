import { api } from "./api";

export interface AuthUser {
  access_token: string;
  role: "admin" | "trainer" | "employee";
  name: string;
  email: string;
}

export async function emailLogin(email: string, name?: string): Promise<AuthUser> {
  const res = await api.post("/auth/login", { email, name });
  return res.data;
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem("auth_user");
  return raw ? JSON.parse(raw) : null;
}

export function storeUser(user: AuthUser) {
  localStorage.setItem("auth_user", JSON.stringify(user));
  localStorage.setItem("access_token", user.access_token);
}

export function clearUser() {
  localStorage.removeItem("auth_user");
  localStorage.removeItem("access_token");
}

export function roleHomePath(role: string): string {
  if (role === "admin") return "/admin";
  if (role === "trainer") return "/trainer";
  return "/employee";
}
