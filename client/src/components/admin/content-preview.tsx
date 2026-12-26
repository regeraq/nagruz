import { useState } from "react";
import { createPortal } from "react-dom";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ContentPreview } from "@/hooks/useSiteContent";
import type { ContentChanges } from "@shared/content-workspace";
import { Navigation } from "@/components/navigation";
import Home from "@/pages/home";
import About from "@/pages/about";
import FAQ from "@/pages/faq";
import Contacts from "@/pages/contacts";
import NotFound from "@/pages/not-found";
import Privacy from "@/pages/privacy-policy";
import Processing from "@/pages/data-processing-policy";
import Offer from "@/pages/public-offer";

const pages: Record<string, React.ComponentType> = {
  about: About, faq: FAQ, contacts: Contacts, errors: NotFound, privacy: Privacy,
  processing: Processing, offer: Offer,
};

export function Preview({ page, content, close }: {
  page: string; content: ContentChanges; close: () => void;
}) {
  const [mobile, setMobile] = useState(window.innerWidth < 768);
  const [target, setTarget] = useState<HTMLElement>();
  const [legal, setLegal] = useState("privacy");
  const Page = pages[page === "legal" ? legal : page] || Home;
  return <Dialog open onOpenChange={open => { if (!open) close(); }}>
    <DialogContent className="w-[96vw] max-w-none p-3 sm:p-5">
      <div className="flex items-center flex-wrap gap-2 pr-7">
        <DialogTitle className="mr-auto">Предпросмотр</DialogTitle>
        {page === "legal" && <select className="bg-background text-sm" aria-label="Документ" value={legal} onChange={event => setLegal(event.target.value)}>
          <option value="privacy">Конфиденциальность</option>
          <option value="processing">Обработка данных</option>
          <option value="offer">Оферта</option>
        </select>}
        <Button size="sm" aria-pressed={!mobile} variant={mobile ? "outline" : "default"} onClick={() => setMobile(false)}>Компьютер</Button>
        <Button size="sm" aria-pressed={mobile} variant={mobile ? "default" : "outline"} onClick={() => setMobile(true)}>Смартфон</Button>
      </div>
      <DialogDescription>Макет с текущими правками. Ссылки и отправка форм отключены.</DialogDescription>
      <div className="overflow-auto min-w-0 bg-muted">
        <iframe title="Предпросмотр страницы" className="mx-auto h-[68dvh]" width={mobile ? 390 : 1280}
          onLoad={event => {
            const frame = event.currentTarget.contentDocument;
            if (!frame) return;
            frame.documentElement.className = document.documentElement.className;
            frame.documentElement.lang = "ru";
            document.querySelectorAll('style, link[rel="stylesheet"]').forEach(node => frame.head.append(node.cloneNode(true)));
            frame.body.inert = true;
            setTarget(frame.body);
          }} />
        {target && createPortal(<ContentPreview.Provider value={content}>
          {Page !== Home && <Navigation />}
          <Page />
        </ContentPreview.Provider>, target)}
      </div>
    </DialogContent>
  </Dialog>;
}
