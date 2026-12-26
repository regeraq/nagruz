import { useEffect, useState } from "react";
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
  const [frameElement, setFrameElement] = useState<HTMLIFrameElement | null>(null);
  const [legal, setLegal] = useState("privacy");
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  useEffect(() => {
    const element = viewport;
    if (!element) return;
    const observer = new ResizeObserver(() => setViewportWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, [viewport]);
  const width = mobile ? 390 : 1280;
  const height = mobile ? 844 : 900;
  const scale = viewportWidth ? Math.min(1, viewportWidth / width) : 1;
  function prepareFrame(element: HTMLIFrameElement | null) {
    const frame = element?.contentDocument;
    if (!frame?.body || !frame.head) return;
    frame.documentElement.className = document.documentElement.className;
    frame.documentElement.lang = "ru";
    if (!frame.head.querySelector("[data-vk-preview-style]")) {
      const base = frame.createElement("base");
      base.href = window.location.origin + "/";
      base.dataset.vkPreviewStyle = "true";
      frame.head.append(base);
      document.querySelectorAll('style, link[rel="stylesheet"]').forEach(node => frame.head.append(node.cloneNode(true)));
    }
    frame.body.inert = true;
    setTarget(frame.body);
  }
  useEffect(() => {
    if (!frameElement) return;
    const loaded = () => prepareFrame(frameElement);
    frameElement.addEventListener("load", loaded);
    loaded();
    return () => frameElement.removeEventListener("load", loaded);
  }, [frameElement]);
  const Page = pages[page === "legal" ? legal : page] || Home;
  return <Dialog open onOpenChange={open => { if (!open) close(); }}>
    <DialogContent className="vk-cms-preview">
      <div className="vk-cms-preview-controls">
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
      <div ref={setViewport} className="vk-cms-preview-viewport">
        <div className="vk-cms-preview-stage" style={{width: width * scale, height: height * scale}}>
        <iframe title="Предпросмотр страницы" className="vk-cms-preview-frame" width={width} height={height} style={{transform: `scale(${scale})`}}
          ref={setFrameElement} srcDoc={"<!doctype html><html lang=\"ru\"><head></head><body></body></html>"} onLoad={() => prepareFrame(frameElement)} />
        {target && createPortal(<ContentPreview.Provider value={content}>
          {Page !== Home && <Navigation />}
          <Page />
        </ContentPreview.Provider>, target)}
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}
