import { ArrowRight } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { useSiteContent } from "@/hooks/useSiteContent";

export default function NotFound() {
  const { t } = useSiteContent();
  return (
    <main className="vk-info vk-missing">
      <strong>{t("error_404_code")}</strong>
      <div>
        <h1>{t("error_404_title")}</h1>
        <p>{t("error_404_text")}</p>
        <Button size="lg" asChild><Link href="/">{t("error_404_button")} <ArrowRight /></Link></Button>
      </div>
    </main>
  );
}
