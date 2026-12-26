import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";

export function CookieBanner() {
  const [, setLocation] = useLocation();
  const [isVisible, setIsVisible] = useState(false);
  const [settings, setSettings] = useState<any>(null);

  useEffect(() => {
    // Check if user has already consented
    const consent = localStorage.getItem("cookie-consent");
    if (consent) {
      return; // Don't show banner if consent already given
    }

    // Fetch cookie settings
    fetch("/api/cookie-settings")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.settings?.enabled) {
          setSettings(data.settings);
          setIsVisible(true);
        }
      })
      .catch((error) => {
        console.error("Error fetching cookie settings:", error);
        // Show default banner if API fails
        setIsVisible(true);
        setSettings({
          message: "Мы используем cookies для улучшения работы сайта",
          acceptButtonText: "Принять",
          declineButtonText: "Отклонить",
        });
      });
  }, []);

  const handleAccept = () => {
    localStorage.setItem("cookie-consent", "accepted");
    localStorage.setItem("cookie-consent-date", new Date().toISOString());
    // Сигнал для опциональной аналитики (если появится): грузить только после accept.
    window.dispatchEvent(new CustomEvent("cookie-consent-changed", { detail: "accepted" }));
    setIsVisible(false);
  };

  const handleDecline = () => {
    localStorage.setItem("cookie-consent", "declined");
    localStorage.setItem("cookie-consent-date", new Date().toISOString());
    // Отклонение запрещает опциональные cookies/аналитику. Технические cookies
    // (сессия HttpOnly, CSRF) остаются — без них сайт не работает.
    window.dispatchEvent(new CustomEvent("cookie-consent-changed", { detail: "declined" }));
    setIsVisible(false);
  };

  if (!isVisible || !settings) {
    return null;
  }

  return (
    <div className="fixed bottom-0 inset-x-0 z-50 bg-background border-t border-border p-4 max-h-[45dvh] overflow-auto pb-[max(16px,env(safe-area-inset-bottom))]">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex-1">
          <p className="text-sm text-muted-foreground">
            {settings.message || "Мы используем необходимые cookies для работы сайта (сессия, защита форм). Опциональные cookies и аналитика подключаются только после вашего согласия."}
          </p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs">
            <button
              onClick={() => setLocation("/privacy-policy")}
              className="text-primary hover:underline"
            >
              Политика конфиденциальности
            </button>
            <button
              onClick={() => setLocation("/data-processing-policy")}
              className="text-primary hover:underline"
            >
              Политика обработки персональных данных
            </button>
            <button
              onClick={() => setLocation("/public-offer")}
              className="text-primary hover:underline"
            >
              Публичная оферта
            </button>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleDecline}
          >
            {settings.declineButtonText || "Отклонить"}
          </Button>
          <Button
            size="sm"
            onClick={handleAccept}
          >
            {settings.acceptButtonText || "Принять"}
          </Button>
        </div>
      </div>
    </div>
  );
}




