import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadStack } from "@/components/load-stack";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { SITE_ACCESS_QUERY_KEY } from "@/hooks/useSiteAccess";

/**
 * Заглушка закрытого сайта: только вход, без навигации, каталога и регистрации.
 * Показывается, пока в админке включён режим «Доступ к сайту → закрыт».
 */
export function SiteLocked({ notice }: { notice: string }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
    <main className="vk-login">
      <div className="vk-cover" aria-hidden="true">
        <div className="vk-brand"><img src="/favicon-96.png" width="36" height="36" alt="" />VoltKeeper</div>
        <div className="vk-exhibit"><LoadStack /></div>
        <p>Нагрузочные устройства<br />для генераторов и ИБП</p>
      </div>
      <section>
        <div className="vk-caption">Личный кабинет</div>
        <h1>Вход в VoltKeeper</h1>
        <p className="text-muted-foreground mb-8">{notice}</p>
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
              <div className="relative">
              <Input
                id="locked-password"
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isLoading}
                className="h-12 pr-12"
                autoComplete="current-password"
              />
              <button type="button" className="absolute right-0 top-0 h-12 w-12 grid place-items-center text-muted-foreground hover:text-foreground"
                aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"} onClick={() => setShowPassword(!showPassword)}>
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
              </div>
            </div>

            <Button type="submit" className="w-full h-12" disabled={isLoading}>
              {isLoading ? "Вход…" : <>Войти <ArrowRight size={16} className="ml-2" /></>}
            </Button>

          </form>
      </section>
    </main>
  );
}
