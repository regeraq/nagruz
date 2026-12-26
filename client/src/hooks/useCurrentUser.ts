import { useQuery } from "@tanstack/react-query";
import { clearLegacyTokens } from "@/lib/auth";

export interface UserData {
  id: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  avatar?: string | null;
  phone?: string | null;
  role: string;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  isBlocked?: boolean;
  lastLoginAt?: string | null;
  updatedAt?: string | null;
  createdAt: string;
}

export function useCurrentUser(enabled = true) {
  return useQuery<UserData | null>({
    queryKey: ["/api/auth/me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me", { credentials: "include" });
      if (res.status === 401) {
        clearLegacyTokens();
        return null;
      }
      if (!res.ok) throw new Error(`Не удалось загрузить профиль (${res.status})`);
      return (await res.json()).user ?? null;
    },
    enabled,
    retry: false,
    staleTime: 60_000,
  });
}
