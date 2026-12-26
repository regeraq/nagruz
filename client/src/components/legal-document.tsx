import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

const documents = [
  ["/public-offer", "Публичная оферта"],
  ["/privacy-policy", "Конфиденциальность"],
  ["/data-processing-policy", "Обработка данных"],
];

export function LegalDocument({ title, children }: { title: string; children: ReactNode }) {
  const [location] = useLocation();
  return (
    <main className="vk-info vk-public vk-legal">
      <h1>{title}</h1>
      <div className="vk-split">
        <nav aria-label="Правовые документы">
          {documents.map(([href, label]) => (
            <Link key={href} href={href} aria-current={location === href ? "page" : undefined}>{label}</Link>
          ))}
          <Button variant="outline" onClick={() => window.print()}><Printer /> Распечатать</Button>
        </nav>
        <article>{children}</article>
      </div>
    </main>
  );
}
