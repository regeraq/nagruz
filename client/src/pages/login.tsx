import { useState } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AccessPanel, PasswordField } from "@/components/access-panel";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { useSiteAccess } from "@/hooks/useSiteAccess";

const loginSchema = z.object({
  email: z.string().email("Введите корректный email"),
  password: z.string().min(1, "Пароль обязателен"),
});

type LoginForm = z.infer<typeof loginSchema>;

export default function Login() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { access } = useSiteAccess();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginForm) => {
    setIsLoading(true);
    setError(null);

    try {
      // Get CSRF token first (required for login)
      const csrfResponse = await fetch("/api/csrf-token", { credentials: "include" });
      const csrfData = await csrfResponse.json();
      const csrfToken = csrfData.token;

      // Login immediately after getting token
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfToken,
        },
        credentials: "include",
        body: JSON.stringify(data),
      });

      const result = await response.json();

      if (!response.ok) {
        // Более понятные сообщения об ошибках
        let errorMessage = result.message || "Ошибка при входе";

        if (response.status === 401) {
          if (errorMessage.includes("пароль") || errorMessage.includes("password")) {
            errorMessage = "Неверный email или пароль. Проверьте правильность введенных данных.";
          } else if (errorMessage.includes("найден") || errorMessage.includes("not found")) {
            errorMessage = "Аккаунт с таким email не найден. Проверьте email или зарегистрируйтесь.";
          } else {
            errorMessage = "Неверный email или пароль.";
          }
        } else if (response.status === 403) {
          errorMessage = "Ваш аккаунт заблокирован. Обратитесь в поддержку.";
        } else if (response.status === 429) {
          errorMessage = "Слишком много попыток входа. Попробуйте позже.";
        }

        setError(errorMessage);
        return;
      }

      await queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
      setLocation("/profile");

      // Show toast after redirect
      toast({
        title: "Успешно",
        description: "Вход выполнен успешно",
      });
    } catch (err) {
      setError("Произошла ошибка при входе");
      console.error("Login error:", err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AccessPanel title="Вход в VoltKeeper" description="Войдите, чтобы посмотреть свои заказы и предложения.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertDescription className="text-sm">{error}</AlertDescription>
          </Alert>
        )}

        <div className="space-y-2">
          <Label htmlFor="email" className="text-sm">Электронная почта</Label>
          <Input
            id="email"
            type="email"
            placeholder="name@company.ru"
            {...register("email")}
            aria-invalid={!!errors.email}
            disabled={isLoading}
            className={`h-11 sm:h-12 ${errors.email ? "border-destructive" : ""}`}
            autoComplete="email"
          />
          {errors.email && (
            <p role="alert" className="text-xs sm:text-sm text-destructive flex items-center gap-1">
              <span>•</span>
              {errors.email.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="password" className="text-sm">Пароль</Label>
          <PasswordField
            id="password"
            {...register("password")}
            aria-invalid={!!errors.password}
            disabled={isLoading}
            className={`h-11 sm:h-12 ${errors.password ? "border-destructive" : ""}`}
            autoComplete="current-password"
          />
          {errors.password && (
            <p role="alert" className="text-xs sm:text-sm text-destructive flex items-center gap-1">
              <span>•</span>
              {errors.password.message}
            </p>
          )}
        </div>

        <Button type="submit" className="w-full h-11 sm:h-12 text-sm sm:text-base" disabled={isLoading}>
          {isLoading ? "Вход..." : "Войти"}
        </Button>

        {access.registrationEnabled ? (
          <div className="text-center text-sm">
            <span className="text-muted-foreground">Нет аккаунта? </span>
            <button
              type="button"
              onClick={() => setLocation("/register")}
              className="text-primary hover:underline font-medium"
            >
              Зарегистрироваться
            </button>
          </div>
        ) : (
          <p className="text-center text-sm text-muted-foreground">
            Регистрация новых пользователей временно закрыта.
          </p>
        )}
      </form>
    </AccessPanel>
  );
}

