import { useState, useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { apiRequest } from "@/lib/queryClient";
import { PublicIntro } from "@/components/public-intro";
import { Phone, Mail, MapPin, Send, Clock, Loader2, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { useSiteContent } from "@/hooks/useSiteContent";

export default function Contacts() {
  const { t, map: contentSaved } = useSiteContent();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    company: "",
    message: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [consentPersonalData, setConsentPersonalData] = useState(false);
  const [consentDataProcessing, setConsentDataProcessing] = useState(false);

  const { data: user } = useCurrentUser();

  // Публичные настройки сайта (email/phone/address + SEO + 152-ФЗ)
  const { data: settingsData } = useQuery<any>({
    queryKey: ['/api/settings'],
    queryFn: async () => {
      const res = await fetch("/api/settings");
      if (!res.ok) return { success: true, settings: [] };
      return res.json();
    },
    staleTime: 5 * 60 * 1000,
  });

  // Список контактов (соцсети, доп. email/телефоны, мессенджеры)
  const { data: siteContactsData } = useQuery<any>({
    queryKey: ['/api/site-contacts'],
    queryFn: async () => {
      const res = await fetch("/api/site-contacts");
      if (!res.ok) return { success: true, contacts: [] };
      return res.json();
    },
    staleTime: 5 * 60 * 1000,
  });

  const settingMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of (settingsData?.settings || []) as Array<{ key: string; value?: string }>) {
      if (s?.key && s.value != null) m.set(s.key, String(s.value));
    }
    return m;
  }, [settingsData]);

  const extraContacts = useMemo(() => {
    const list = (siteContactsData?.contacts || []) as Array<{
      id: string; type: string; value: string; label?: string | null; order?: number | null;
    }>;
    return [...list].sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [siteContactsData]);

  const contactPhone = settingMap.get("contact_phone") || "";
  const contactEmail = settingMap.get("contact_email") || "";
  const contactAddress = settingMap.get("contact_address") || "";
  const contactTelegram = settingMap.get("contact_telegram") || "";
  const workingHoursMain = contentSaved.get("contacts_working_hours") || settingMap.get("contact_working_hours") || t("contacts_working_hours");
  const introText = t("contacts_intro");
  const mapCaption = t("contacts_map_caption");

  const phoneHref = contactPhone ? `tel:${contactPhone.replace(/[^+\d]/g, "")}` : undefined;
  const emailHref = contactEmail ? `mailto:${contactEmail}` : undefined;

  function normalizeTelegram(raw: string): { handle: string; url: string } | null {
    const v = raw.trim();
    if (!v) return null;
    if (v.startsWith("http://") || v.startsWith("https://")) {
      return { handle: v.replace(/^https?:\/\/(t\.me|telegram\.me)\//i, "@").replace(/\/$/, "") || v, url: v };
    }
    const h = v.startsWith("@") ? v : `@${v.replace(/^t\.me\//, "")}`;
    return { handle: h, url: `https://t.me/${h.replace(/^@/, "")}` };
  }

  function renderContactLink(type: string, value: string): { href: string; display: string } {
    const t = (type || "").toLowerCase();
    if (t === "email") return { href: `mailto:${value}`, display: value };
    if (t === "phone") return { href: `tel:${value.replace(/[^+\d]/g, "")}`, display: value };
    if (t === "telegram") {
      const tg = normalizeTelegram(value);
      return tg ? { href: tg.url, display: tg.handle } : { href: value, display: value };
    }
    if (t === "address") return { href: `https://yandex.ru/maps/?text=${encodeURIComponent(value)}`, display: value };
    if (value.startsWith("http://") || value.startsWith("https://")) return { href: "", display: value };
    return { href: value, display: value };
  }

  function iconForType(type: string) {
    const t = (type || "").toLowerCase();
    if (t === "email") return Mail;
    if (t === "phone") return Phone;
    if (t === "address") return MapPin;
    if (t === "telegram") return Send;
    return MessageCircle;
  }

  useEffect(() => {
    if (!user) return;
    setFormData(prev => ({
      ...prev,
      name: prev.name || [user.firstName, user.lastName].filter(Boolean).join(" "),
      email: prev.email || user.email,
      phone: prev.phone || user.phone || "",
    }));
  }, [user?.id]);

  useEffect(() => {
    if (window.location.hash === "#contact") {
      document.getElementById("contact")?.scrollIntoView();
    }
  }, [settingsData, siteContactsData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!consentPersonalData || !consentDataProcessing) {
      toast({
        title: "Ошибка",
        description: "Необходимо дать согласие на обработку персональных данных",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    setSubmitSuccess(false);

    try {
      const response = await apiRequest("POST", "/api/contact", {
        ...formData,
        consentPersonalData: true,
      });
      const payload = (await response.json().catch(() => ({}))) as { success?: boolean; message?: string };

      if (response.ok && payload.success) {
        toast({
          title: "Спасибо!",
          description: "Заявка принята. Мы свяжемся с вами в ближайшее время.",
          variant: "default",
        });
        setFormData({
          name: [user?.firstName, user?.lastName].filter(Boolean).join(" "),
          email: user?.email || "",
          phone: user?.phone || "",
          company: "",
          message: "",
        });
        setConsentPersonalData(false);
        setConsentDataProcessing(false);
        setSubmitSuccess(true);
        queryClient.invalidateQueries({ queryKey: ["/api/contact"] });
      }
    } catch (error: any) {
      toast({
        title: "Ошибка",
        description: error.message || "Не удалось отправить заявку. Попробуйте позже.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="vk-info vk-public vk-contacts">
      <PublicIntro crumb={t("contacts_crumb")} badge={t("contacts_badge")} title={t("contacts_title")} lead={introText} />
      <div className="vk-split">
        <aside>
          {phoneHref && <div>
            <h2><Phone /> {t("contacts_phone_title")}</h2>
            <a href={phoneHref}>{contactPhone} <small>{t("contacts_phone_action")}</small></a>
          </div>}
          {emailHref && <div>
            <h2><Mail /> {t("contacts_email_title")}</h2>
            <a href={emailHref}>{contactEmail} <small>{t("contacts_email_action")}</small></a>
            <p>{t("contacts_email_hint")}</p>
          </div>}
          {contactAddress && <div>
            <h2><MapPin /> {t("contacts_address_title")}</h2>
            <a href={`https://yandex.ru/maps/?text=${encodeURIComponent(contactAddress)}`} target="_blank" rel="noopener noreferrer">
              {contactAddress} <small>{t("contacts_map_action")}</small>
            </a>
            {mapCaption && <p>{mapCaption}</p>}
          </div>}
          <div>
            <h2><Clock /> {t("contacts_hours_title")}</h2>
            <p>{workingHoursMain}</p>
          </div>
          {(extraContacts.length > 0 || contactTelegram) && (
            <div className="space-y-3 sm:space-y-4">
              <h2>{t("contacts_extra_title")}</h2>
              {contactTelegram && !extraContacts.some((c) => (c.type || "").toLowerCase() === "telegram") && (() => {
                const tg = normalizeTelegram(contactTelegram);
                return tg ? (
                  <div className="flex items-center gap-3">
                    <Send className="h-4 w-4 sm:h-5 sm:w-5 text-primary flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="font-medium text-sm sm:text-base">Telegram</p>
                      <a
                        href={tg.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs sm:text-sm text-primary hover:underline break-all"
                      >
                        {tg.handle}
                      </a>
                    </div>
                  </div>
                ) : null;
              })()}

              {extraContacts.map((c) => {
                const Icon = iconForType(c.type);
                const { href, display } = renderContactLink(c.type, c.value);
                const isExternal = href.startsWith("http://") || href.startsWith("https://");
                return (
                  <div key={c.id} className="flex items-center gap-3">
                    <Icon className="h-4 w-4 sm:h-5 sm:w-5 text-primary flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="font-medium text-sm sm:text-base">{c.label || c.type}</p>
                      <a
                        href={href || undefined}
                        target={isExternal ? "_blank" : undefined}
                        rel={isExternal ? "noopener noreferrer" : undefined}
                        className="text-xs sm:text-sm text-primary hover:underline break-all"
                      >
                        {display}
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        <section id="contact">
          <h2 className="mb-6">{t("contacts_form_title")}</h2>
          {submitSuccess && (
            <Alert className="mb-4">
              <AlertDescription className="text-xs sm:text-sm">
                Заявка принята. Мы свяжемся с вами в ближайшее время.
              </AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
            <div className="grid sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <Label htmlFor="name" className="text-xs sm:text-sm">Имя *</Label>
                <Input
                  id="name" minLength={2} autoComplete="name"
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                  placeholder="Ваше имя"
                  required
                  data-testid="input-contact-name"
                  className="h-11 sm:h-12 text-sm mt-1.5 sm:mt-2"
                />
              </div>
              <div>
                <Label htmlFor="email" className="text-xs sm:text-sm">Электронная почта *</Label>
                <Input
                  id="email" autoComplete="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({...formData, email: e.target.value})}
                  placeholder="name@company.ru"
                  required
                  data-testid="input-contact-email"
                  className="h-11 sm:h-12 text-sm mt-1.5 sm:mt-2"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <Label htmlFor="phone" className="text-xs sm:text-sm">Телефон *</Label>
                <Input
                  id="phone" type="tel" minLength={10} autoComplete="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData({...formData, phone: e.target.value})}
                  placeholder="+7 (XXX) XXX-XX-XX"
                  required
                  data-testid="input-contact-phone"
                  className="h-11 sm:h-12 text-sm mt-1.5 sm:mt-2"
                />
              </div>
              <div>
                <Label htmlFor="company" className="text-xs sm:text-sm">Компания</Label>
                <Input
                  id="company" autoComplete="organization"
                  value={formData.company}
                  onChange={(e) => setFormData({...formData, company: e.target.value})}
                  placeholder="Название компании"
                  data-testid="input-contact-company"
                  className="h-11 sm:h-12 text-sm mt-1.5 sm:mt-2"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="message" className="text-xs sm:text-sm">Сообщение *</Label>
              <Textarea
                id="message" minLength={10}
                value={formData.message}
                onChange={(e) => setFormData({...formData, message: e.target.value})}
                placeholder="Опишите задачу или вопрос, минимум 10 символов"
                required
                rows={5}
                data-testid="textarea-contact-message"
                className="text-sm mt-1.5 sm:mt-2 min-h-[120px] sm:min-h-[140px]"
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-start gap-2">
                <Checkbox
                  id="consent-personal-data-contacts"
                  checked={consentPersonalData}
                  onCheckedChange={(checked) => setConsentPersonalData(checked === true)}
                  className="mt-1"
                  required
                />
                <Label htmlFor="consent-personal-data-contacts" className="text-xs sm:text-sm leading-relaxed cursor-pointer">
                  Я даю согласие на обработку персональных данных *
                </Label>
              </div>
              <div className="flex items-start gap-2">
                <Checkbox
                  id="consent-data-processing-contacts"
                  checked={consentDataProcessing}
                  onCheckedChange={(checked) => setConsentDataProcessing(checked === true)}
                  className="mt-1"
                  required
                />
                <Label htmlFor="consent-data-processing-contacts" className="text-xs sm:text-sm leading-relaxed cursor-pointer">
                  Я принимаю условия{" "}
                  <a href="/data-processing-policy" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                    Политики обработки персональных данных
                  </a>{" "}
                  и{" "}
                  <a href="/privacy-policy" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                    Политики конфиденциальности
                  </a> *
                </Label>
              </div>
            </div>

            <Button
              type="submit"
              disabled={isSubmitting || !consentPersonalData || !consentDataProcessing}
              data-testid="button-submit-contact"
              className="w-full h-11 sm:h-12 text-sm sm:text-base"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Отправка...
                </>
              ) : (
                <>
                  <Send className="mr-2 h-4 w-4" />
                  {t("contacts_form_submit")}
                </>
              )}
            </Button>
          </form>
        </section>
      </div>
    </main>
  );
}
