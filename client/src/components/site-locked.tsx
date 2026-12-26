import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AccessPanel, PasswordField } from "@/components/access-panel";
import { ArrowRight } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { SITE_ACCESS_QUERY_KEY } from "@/hooks/useSiteAccess";

/**
 * Заглушка закрытого сайта: только вход, без навигации, каталога и регистрации.
 * Показывается, пока в админке включён режим «Доступ к сайту → закрыт».
 */
export function SiteLocked({ notice }: { notice: string }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    document.title = "Вход в VoltKeeper";
    document.documentElement.classList.toggle("dark", localStorage.getItem("theme") !== "light");
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      const csrfRes = await fetch("/api/csrf-token", { credentials: "include" });
      const csrfData = await csrfRes.json().catch(() => ({}));

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfData?.token || "",
        },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });
      const result = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 401) setError("Неверный email или пароль.");
        else if (res.status === 403) setError("Этот аккаунт заблокирован.");
        else if (res.status === 429) setError("Слишком много попыток. Попробуйте позже.");
        else setError(result?.message || "Не удалось войти.");
        return;
      }

      await queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
      await queryClient.invalidateQueries({ queryKey: SITE_ACCESS_QUERY_KEY });
    } catch {
      setError("Сервер недоступен. Попробуйте позже.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <AccessPanel locked title="Вход в VoltKeeper" description={notice}>
      <form onSubmit={onSubmit} className="space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertDescription className="text-sm">{error}</AlertDescription>
          </Alert>
        )}

        <div className="space-y-2">
          <Label htmlFor="locked-email" className="text-sm">Электронная почта</Label>
          <Input
            id="locked-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={isLoading}
            className="h-12"
            autoComplete="email"
            placeholder="name@company.ru"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="locked-password" className="text-sm">Пароль</Label>
          <PasswordField
            id="locked-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={isLoading}
            className="h-12 pr-12"
            autoComplete="current-password"
          />
        </div>

        <Button type="submit" className="w-full h-12" disabled={isLoading}>
          {isLoading ? "Вход…" : <>Войти <ArrowRight size={16} className="ml-2" /></>}
        </Button>

      </form>
    </AccessPanel>
  );
}
