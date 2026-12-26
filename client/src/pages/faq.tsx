import { useState } from "react";
import { Link } from "wouter";
import { Search } from "lucide-react";
import { PublicIntro } from "@/components/public-intro";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSiteContent } from "@/hooks/useSiteContent";

export default function FAQ() {
  const { t, faq } = useSiteContent();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const matches = faq("faq_items").filter(({ category, question, answer }) =>
    [category, question, answer].some(text => text.toLowerCase().includes(needle)),
  );
  const categories = Array.from(new Set(matches.map(item => item.category)));

  return (
    <main className="vk-info vk-public vk-faq">
      <PublicIntro crumb={t("faq_crumb")} badge={t("faq_badge")} title={t("faq_title")} lead={t("faq_subtitle")} />
      <div className="vk-split vk-search">
        <p role="status">Найдено вопросов <strong>{matches.length}</strong></p>
        <div className="relative">
          <Search size={18} className="absolute left-4 top-4 text-muted-foreground" />
          <Input type="search" className="pl-12 h-12" aria-label="Поиск по вопросам и ответам"
            placeholder="Найти ответ" value={query} onChange={event => setQuery(event.target.value)} />
        </div>
      </div>
      {!matches.length && needle && <div className="flex items-center flex-wrap gap-4 mb-8">
        Попробуйте другое слово.<Button variant="outline" onClick={() => setQuery("")}>Сбросить поиск</Button>
      </div>}
      {categories.map(category => (
        <section key={category} className="vk-split">
          <h2>{category}</h2>
          <Accordion type="single" collapsible>
            {matches.filter(item => item.category === category).map(item => (
              <AccordionItem key={item.question} value={item.question}>
                <AccordionTrigger className="text-left gap-4 text-base sm:text-lg">{item.question}</AccordionTrigger>
                <AccordionContent className="text-muted-foreground text-base leading-relaxed whitespace-pre-line">{item.answer}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>
      ))}
      <section className="vk-split">
        <h2>{t("faq_cta_title")}</h2>
        <div>
          <p className="mb-5 text-muted-foreground">{t("faq_cta_text")}</p>
          <Button size="lg" asChild><Link href="/contacts#contact">{t("faq_cta_button")}</Link></Button>
        </div>
      </section>
    </main>
  );
}
