import { HomeSections } from "@/components/home-sections";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useCatalog } from "@/hooks/useCatalog";
import { MAX_CONTACT_BYTES, MAX_CONTACT_FILES } from "@shared/schema";
import { useState, useEffect, useMemo } from "react";
import { LoadStack } from "@/components/load-stack";
import { 
  Zap, Shield, Gauge, Cable, FileCheck,
  Factory, Battery, Cpu, CheckCircle2, ArrowRight,
  Phone, Mail, MapPin, Upload, X, Loader2, Send, ArrowUp, ShoppingCart
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Navigation } from "@/components/navigation";
import { PowerGauge } from "@/components/power-gauge";
import {
  insertContactSubmissionSchema,
  type InsertContactSubmission,
  type Product,
  type ProductAdvantage,
} from "@shared/schema";
import { parseSpecGroups, type ProductSpecGroups } from "@shared/specs";
import { getAdvantageIcon } from "@/lib/product-advantages";
import { apiRequest, getQueryFn } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { PaymentModal } from "@/components/payment-modal";
import { Checkbox } from "@/components/ui/checkbox";
import { useSiteContent } from "@/hooks/useSiteContent";

const navLinkDefs = [
  { key: "nav_home", id: "hero" },
  { key: "nav_specifications", id: "specifications" },
  { key: "nav_gallery", id: "gallery" },
  { key: "nav_applications", id: "applications" },
  { key: "nav_documentation", id: "documentation" },
  { key: "nav_contacts", id: "contact" },
];

function scrollToSection(id: string) {
  const section = document.getElementById(id);
  if (!section) return;
  section.focus({ preventScroll: true });
  section.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
}

const devices = {
  "nu-100": {
    name: "НУ-100",
    power: "100 кВт",
    steps: "20 ступеней",
    voltage: "AC/DC",
    minVoltage: "230-400 В / 110-220 В",
    maxPower: "100 кВт",
    frequency: "50 Гц",
    phases: "3",
    cosφ: "0.99",
    cooling: "Воздушное принудительное",
    description: "Профессиональное нагрузочное устройство для тестирования дизель-генераторов, газопоршневых и газотурбинных установок, ИБП и аккумуляторных батарей",
    powerRange: "50–100 кВт",
    acVoltage: "230–400 В",
    dcVoltage: "110–220 В"
  },
  "nu-200": {
    name: "НУ-200",
    power: "200 кВт",
    steps: "40 ступеней",
    voltage: "AC/DC",
    minVoltage: "230-400 В / 110-220 В",
    maxPower: "200 кВт",
    frequency: "50 Гц",
    phases: "3",
    cosφ: "0.99",
    cooling: "Воздушное принудительное",
    description: "Мощное нагрузочное устройство для тестирования дизель-генераторов, газопоршневых и газотурбинных установок, ИБП и аккумуляторных батарей повышенной мощности",
    powerRange: "100–200 кВт",
    acVoltage: "230–400 В",
    dcVoltage: "110–220 В"
  },
  "nu-30": {
    name: "НУ-30",
    power: "30 кВт",
    steps: "6 ступеней",
    voltage: "AC/DC",
    minVoltage: "230-400 В / 110-220 В",
    maxPower: "30 кВт",
    frequency: "50 Гц",
    phases: "3",
    cosφ: "0.99",
    cooling: "Воздушное принудительное",
    description: "Компактное нагрузочное устройство для тестирования генераторов, ИБП и источников питания мощностью до 30 кВт",
    powerRange: "15–30 кВт",
    acVoltage: "230–400 В",
    dcVoltage: "110–220 В"
  }
};

export default function Home() {
  const { t, lines, pairs, stats, preview, sectionVisible, sectionOrder } = useSiteContent();
  const navLinks = navLinkDefs.filter(link => sectionVisible(link.id)).sort((a,b)=>sectionOrder.indexOf(a.id)-sectionOrder.indexOf(b.id)).map((link) => ({ id: link.id, label: t(link.key) }));

  // Initialize from URL parameter or default to first available device
  const [selectedDevice, setSelectedDeviceState] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const deviceParam = params.get("device");
    return deviceParam || "nu-100"; // Default fallback
  });

  // Wrapper to update both state and URL
  const setSelectedDevice = (device: string) => {
    setSelectedDeviceState(device);
    if (preview) return;
    const params = new URLSearchParams(window.location.search);
    params.set("device", device);
    window.history.replaceState(history.state, "", "?" + params + window.location.hash);
  };

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [consentPersonalData, setConsentPersonalData] = useState(false);
  const [consentDataProcessing, setConsentDataProcessing] = useState(false);

  // === PRODUCTS AND IMAGES STATE ===
  const { data: products = [], isLoading: isLoadingProducts, isError: catalogFailed, refetch: reloadCatalog } = useCatalog();
  const { data: gallery, isLoading: isLoadingImages } = useQuery({
    queryKey: ["/api/products", selectedDevice, "images"],
    enabled: products.some(product => product.id === selectedDevice),
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/products/${encodeURIComponent(selectedDevice)}/images`, { signal });
      if (!response.ok) throw new Error("Галерея недоступна");
      return (await response.json()).images ?? [];
    },
  });


  // Current product helper
  const currentProduct = products.find(p => p.id === selectedDevice) || null;
  const productImages = useMemo(() => {
  const extractValidImages = (imagesData: any): string[] => {
    let images: string[] = [];
    
    if (!imagesData) return [];
    
    // Handle string (JSON or single URL)
    if (typeof imagesData === 'string') {
      const trimmed = imagesData.trim();
      if (trimmed.startsWith('[')) {
        try {
          const parsed = JSON.parse(trimmed);
          images = Array.isArray(parsed) ? parsed : [parsed];
        } catch {
          images = trimmed ? [trimmed] : [];
        }
      } else if (trimmed) {
        images = [trimmed];
      }
    } else if (Array.isArray(imagesData)) {
      images = imagesData;
    }
    
    // Filter valid URLs
    return images.filter((img: any) => {
      if (!img || typeof img !== 'string') return false;
      const s = img.trim();
      return s.length > 0 && (s.startsWith('http') || s.startsWith('data:') || s.startsWith('/'));
    }).map((img: string) => img.trim());
  };
    const images = extractValidImages(gallery);
    if (images.length) return images;
    return Array.from(new Set([...extractValidImages(currentProduct?.imageUrl), ...extractValidImages(currentProduct?.images)]));
  }, [gallery, currentProduct]);

  /**
   * Преимущества выбранного товара.
   * Если у товара заданы свои — используем их; иначе возвращаем `null`,
   * чтобы показать дефолтный (захардкоженный) блок из этой же страницы.
   * API (GET /api/products) возвращает advantages уже распарсенными в массив,
   * но на всякий случай (кэш, старые версии) поддерживаем и JSON-строку.
   */
  const productAdvantages = useMemo<ProductAdvantage[] | null>(() => {
    if (!currentProduct) return null;
    const raw = (currentProduct as { advantages?: unknown }).advantages;
    let arr: unknown = raw;
    if (typeof arr === "string" && arr.trim()) {
      try {
        arr = JSON.parse(arr);
      } catch {
        return null;
      }
    }
    if (!Array.isArray(arr) || arr.length === 0) return null;
    const normalized = arr
      .map((item): ProductAdvantage | null => {
        if (!item || typeof item !== "object") return null;
        const obj = item as { title?: unknown; description?: unknown; icon?: unknown };
        const title = typeof obj.title === "string" ? obj.title.trim() : "";
        const description =
          typeof obj.description === "string" ? obj.description.trim() : "";
        if (!title || !description) return null;
        const icon =
          typeof obj.icon === "string" && obj.icon.trim() ? obj.icon.trim() : null;
        return { title, description, icon };
      })
      .filter((v): v is ProductAdvantage => v !== null);
    return normalized.length > 0 ? normalized : null;
  }, [currentProduct]);

  const { data: settingsData = {} as any } = useQuery({
    queryKey: ['/api/settings'],
    queryFn: getQueryFn({ on401: "returnNull" }),
  });

  // Extract contact settings
  const contactEmail = settingsData?.settings?.find((s: any) => s.key === 'contact_email')?.value || '';
  const contactPhone = settingsData?.settings?.find((s: any) => s.key === 'contact_phone')?.value || '';
  const contactAddress = settingsData?.settings?.find((s: any) => s.key === 'contact_address')?.value || '';
  const fileUploadEnabled = settingsData?.settings?.find((s: any) => s.key === 'enable_file_upload')?.value !== 'false';
  const contactTelegramRaw = settingsData?.settings?.find((s: any) => s.key === 'contact_telegram')?.value || '';
  const telegramInfo = (() => {
    const v = (contactTelegramRaw || '').trim();
    if (!v) return null;
    if (v.startsWith('http://') || v.startsWith('https://')) {
      const handle = v.replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '@').replace(/\/$/, '') || v;
      return { handle, url: v };
    }
    const handle = v.startsWith('@') ? v : `@${v.replace(/^t\.me\//, '')}`;
    return { handle, url: `https://t.me/${handle.replace(/^@/, '')}` };
  })();

  // Get available products (active only)
  const availableProducts = [...products].sort((a,b) => a.name.localeCompare(b.name, "ru", { numeric:true }));
  const availableDeviceIds = availableProducts.map((p: Product) => p.id);

  // Get device info from products or fallback to hardcoded devices
  const currentProductForDevice = useMemo(() => {
    return products.find((p: Product) => p.id === selectedDevice);
  }, [products, selectedDevice]);

  // Парсим богатую структуру характеристик из поля specifications.
  // Если JSON — используем её и при рендере секции, и при отображении мощности.
  const specGroups: ProductSpecGroups | null = useMemo(
    () => parseSpecGroups(currentProductForDevice?.specifications),
    [currentProductForDevice?.specifications],
  );

  const device = useMemo(() => {
    if (currentProductForDevice) {
      // Если есть богатая структура — берём мощность/напряжение из неё,
      // иначе парсим старую текстовую (первая строка = мощность, вторая = ступени).
      const findRow = (labels: string[]): string | undefined => {
        if (!specGroups) return undefined;
        for (const tab of specGroups.tabs) {
          for (const block of tab.blocks) {
            for (const row of block.rows) {
              const lbl = row.label.toLowerCase();
              if (labels.some(l => lbl.includes(l))) return row.value || undefined;
            }
          }
        }
        return undefined;
      };

      const rawSpec = currentProductForDevice.specifications || "";
      const isJsonSpec = rawSpec.trim().startsWith("{");
      const fallbackFirstLine = !isJsonSpec ? rawSpec.split(/\r?\n|,/)[0]?.trim() : "";
      const fallbackSecondLine = !isJsonSpec ? rawSpec.split(/\r?\n|,/)[1]?.trim() : "";

      const power = findRow(["мощность"]) || fallbackFirstLine || "—";
      const steps = findRow(["ступен"]) || fallbackSecondLine || "—";
      const acVoltage = findRow(["напряжение ac", "переменного тока", "230", "400"]) || "230–400 В";
      const dcVoltage = findRow(["напряжение dc", "постоянного тока", "110", "220"]) || "110–220 В";

      return {
        name: currentProductForDevice.name,
        power,
        steps,
        voltage: "AC/DC",
        minVoltage: "230-400 В / 110-220 В",
        maxPower: power,
        frequency: findRow(["частота"]) || "50 Гц",
        phases: findRow(["фаз"]) || "3",
        cosφ: findRow(["cos", "коэффициент мощност"]) || "0.99",
        cooling: findRow(["охлажден"]) || "Воздушное принудительное",
        description: currentProductForDevice.description || "",
        powerRange: power,
        acVoltage,
        dcVoltage,
      };
    }
    return (devices[selectedDevice as keyof typeof devices] || devices["nu-100"]);
  }, [currentProductForDevice, selectedDevice, specGroups]);

  /*
   * Раньше здесь переписывались <title> и description под выбранное устройство.
   * Из-за этого главная попадала в поиск как «НУ-100 — Нагрузочное устройство
   * 100 кВт» без названия компании, а сниппет менялся вместе с карточкой.
   * Теги главной теперь задаёт usePageTitle из shared/page-meta.ts.
   */

  // Auto-switch to first available device if current is not available
  useEffect(() => {
    if (availableProducts.length > 0 && !availableDeviceIds.includes(selectedDevice)) {
      setSelectedDevice(availableDeviceIds[0]);
    }
  }, [availableProducts, availableDeviceIds, selectedDevice]);

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 500);
    };
    window.addEventListener("scroll", handleScroll);
    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  const scrollToTop = () => {
    scrollToSection("hero");
  };

  const { toast } = useToast();

  const { data: user } = useCurrentUser();
  const defaults = useMemo(() => ({
    name: [user?.firstName, user?.lastName].filter(Boolean).join(" "),
    email: user?.email || "",
    phone: user?.phone || "",
  }), [user?.firstName, user?.lastName, user?.email, user?.phone]);

  const form = useForm<InsertContactSubmission>({
    resolver: zodResolver(insertContactSubmissionSchema),
    defaultValues: {
      ...defaults,
      company: "",
      message: "",
      fileName: null,
      fileData: null,
    },
  });

  useEffect(() => {
    for (const field of ["name", "email", "phone"] as const) {
      if (!form.getFieldState(field).isDirty) form.setValue(field, defaults[field]);
    }
  }, [defaults, form]);

  const contactMutation = useMutation({
    mutationFn: async (data: InsertContactSubmission) => {
      const files = await Promise.all(selectedFiles.map(file => new Promise<{
        fileName: string; fileData: string; fileSize: number; mimeType: string;
      }>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = reader.onabort = () => reject(new Error("Не удалось прочитать файл. Выберите его заново."));
        reader.onload = () => resolve({
          fileName: file.name, fileData: String(reader.result), fileSize: file.size, mimeType: file.type,
        });
        reader.readAsDataURL(file);
      })));
      const res = await apiRequest("POST", "/api/contact", { ...data, productId: currentProduct?.id, files, consentPersonalData: true });
      return await res.json();
    },
    onSuccess: (response: any) => {
      toast({
        title: response?.filesFailed ? "Проверьте вложения" : "Заявка принята",
        description: response?.message || "Мы свяжемся с вами в ближайшее время.",
        variant: "default",
      });
      queueMicrotask(() => {
        form.reset({ ...defaults, message: "", company: "" });
        setSelectedFiles([]);
        setConsentPersonalData(false);
        setConsentDataProcessing(false);
      });
    },
    onError: (error: any) => {
      if (error.message && error.message.startsWith("401")) {
        toast({
          title: "Авторизация требуется",
          description: "Пожалуйста, авторизуйтесь для отправки заявок",
          variant: "default",
        });
      } else {
        toast({
          title: "Ошибка отправки",
          description: error.message || "Произошла ошибка. Попробуйте позже.",
          variant: "destructive",
        });
      }
    },
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const MAX_FILE_SIZE = MAX_CONTACT_BYTES;
    const MAX_TOTAL_SIZE = MAX_CONTACT_BYTES;
    if (files.length + selectedFiles.length > MAX_CONTACT_FILES) {
      toast({ title: "Можно выбрать до 20 файлов", variant: "destructive" });
      e.target.value = "";
      return;
    }
    const ALLOWED_TYPES = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ];

    // Validate each file
    const validFiles: File[] = [];
    let totalSize = selectedFiles.reduce((sum, f) => sum + f.size, 0);

    for (const file of files) {
      // Check individual file size
      if (file.size > MAX_FILE_SIZE) {
        toast({
          title: "Файл слишком большой",
          description: `Файл "${file.name}" превышает максимальный размер 10 МБ`,
          variant: "destructive",
        });
        continue;
      }

      // Check total size
      if (totalSize + file.size > MAX_TOTAL_SIZE) {
        toast({
          title: "Превышен общий размер",
          description: `Общий размер всех файлов не должен превышать 10 МБ`,
          variant: "destructive",
        });
        break;
      }

      // Check MIME type
      if (!ALLOWED_TYPES.includes(file.type)) {
        toast({
          title: "Недопустимый формат",
          description: `Файл "${file.name}" имеет недопустимый формат. Разрешены: PDF, DOC, DOCX, XLS, XLSX`,
          variant: "destructive",
        });
        continue;
      }

      // Check for duplicate names
      if (selectedFiles.some(f => f.name === file.name)) {
        toast({
          title: "Дубликат файла",
          description: `Файл "${file.name}" уже добавлен`,
          variant: "destructive",
        });
        continue;
      }

      validFiles.push(file);
      totalSize += file.size;
    }

    if (validFiles.length) setSelectedFiles([...selectedFiles, ...validFiles]);
    e.target.value = "";
  };

  const removeFile = (index: number) => {
    setSelectedFiles(files => files.filter((_, i) => i !== index));
  };

  const onSubmit = (data: InsertContactSubmission) => {
    if (!consentPersonalData || !consentDataProcessing) {
      toast({
        title: "Ошибка",
        description: "Необходимо дать согласие на обработку персональных данных",
        variant: "destructive",
      });
      return;
    }
    contactMutation.mutate(data);
  };

  // Ошибки показываем только после первой попытки отправки, иначе подсказки
  // выскакивают уже на первом введённом символе.
  const setField = (field: "name" | "phone" | "email" | "company" | "message", value: string) => {
    form.setValue(field, value, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
  };

  const fieldError = (field: "name" | "phone" | "email" | "company" | "message") => {
    const message = form.formState.errors[field]?.message;
    if (!message) return null;
    return (
      <p className="text-xs text-destructive mt-1.5" data-testid={`error-${field}`}>
        {String(message)}
      </p>
    );
  };

  const proposal = (name: string) => "Прошу направить коммерческое предложение и спецификацию на " + name + ".";
  const requestOffer = () => {
    if (!form.getValues("message")?.trim()) setField("message", proposal(device.name));
    scrollToSection("contact");
  };

  useEffect(() => {
    if (preview || !currentProduct || isLoadingImages) return;
    const target = window.location.hash.slice(1);
    if (!target || !sectionOrder.includes(target)) return;
    const params = new URLSearchParams(location.search);
    if (params.get("inquiry") === "1" && !form.getValues("message")) {
      form.setValue("message", proposal(currentProduct.name));
      params.delete("inquiry");
      history.replaceState(history.state, "", "/?" + params + location.hash);
    }
    const frame = requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView({behavior:"instant"}));
    return () => cancelAnimationFrame(frame);
  }, [currentProduct?.id, isLoadingImages, form, preview, sectionOrder]);

  const chooseDevice = (id: string) => {
    const next = products.find(p=>p.id === id);
    if (next && form.getValues("message") === proposal(device.name)) setField("message", proposal(next.name));
    history.replaceState(history.state, "", location.pathname + location.search);
    setSelectedDevice(id);
  };

  const handleBuyClick = () => {
    const product = products?.find(p => p.id === selectedDevice);
    if (product) {
      setSelectedProduct(product);
      setPaymentModalOpen(true);
    }
  };


  const stages = Number(/^\s*(\d+)\s*(?:ступ|$)/i.exec(device.steps)?.[1]);
  const hasScale = stages > 0 && stages <= 64;
  const price = currentProduct && Number(currentProduct.price);
  const technical = [
    ["Мощность", device.power, "power"],
    ["Регулировка", device.steps, "steps"],
    ["Тип тока", device.voltage, "voltage"],
  ];
  return (
    <div className="vk-catalog min-h-screen">
      <Navigation 
        selectedDevice={selectedDevice} 
        onDeviceChange={id => { chooseDevice(id); scrollToTop(); }}
        hasGallery={productImages.length > 0}
        availableDeviceIds={availableDeviceIds}
      />
      
      {showScrollTop && (
        <button
          onClick={scrollToTop}
          className="fixed bottom-6 right-6 z-40 w-11 h-11 bg-card border rounded-lg flex items-center justify-center hover:bg-muted transition-colors"
          data-testid="button-scroll-top-floating"
          aria-label="Вернуться в начало"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
      )}

      <section tabIndex={-1} id="hero" className="vk-hero vk-studio max-w-7xl mx-auto px-4 sm:px-8">
        {catalogFailed ? <div role="alert">Каталог недоступен. <Button variant="outline" onClick={() => reloadCatalog()}>Повторить</Button></div>
        : !currentProduct ? <p role="status">{isLoadingProducts ? "Загрузка каталога…" : "Сейчас нет доступных моделей"}</p>
        : <div className="vk-showcase">
          <ModelView key={currentProduct.id} name={device.name} sku={currentProduct.sku || device.name}
            photo={productImages[0]} stages={hasScale ? stages : undefined} />
          <div className="vk-intro">
            <div className="sr-only" data-testid="badge-new-equipment">{t("home_hero_badge")}</div>
            <h1 data-testid="heading-hero">{device.name}</h1>
            <p className="mt-4 text-lg text-muted-foreground leading-relaxed" data-testid="text-hero-description">
              {!device.description || /^(Professional|Powerful|Compact) load device$/.test(device.description) ? "Нагрузочное устройство для испытаний генераторов и источников бесперебойного питания" : device.description}
            </p>
            {availableProducts.length>1 && <div className="vk-models" role="group" aria-label="Выбор модели">
              {availableProducts.map(product=><button type="button" key={product.id}
                aria-pressed={product.id===selectedDevice} onClick={()=>chooseDevice(product.id)}>{product.name}</button>)}
            </div>}
          </div>
          <div className="vk-summary">
            <dl>
              {technical.map(([label, value, key]) => (
                <div key={key} data-testid={"kpi-" + key}>
                  <dt>{label}</dt>
                  <dd data-testid={"text-" + key}>{value}</dd>
                </div>
              ))}
            </dl>
            {sectionVisible("specifications") && <button className="vk-detail-link" onClick={()=>scrollToSection("specifications")} data-testid="button-hero-cta-secondary">
              {t("home_hero_cta_secondary")} <ArrowRight size={18} />
            </button>}
            <div className="vk-price" data-stock={currentProduct.stock > 0}>
              <div>
                {!!price && price > 0 && <p>{price.toLocaleString("ru-RU")} ₽</p>}
                <span>{currentProduct.stock > 0 ? "В наличии" : "Нет в наличии"}</span>
              </div>
            </div>
            <div className="vk-decision">
              <Button size="lg" onClick={requestOffer} data-testid="button-hero-cta-primary">{t("home_hero_cta")} <ArrowRight /></Button>
              <Button size="lg" variant="outline" disabled={currentProduct.stock <= 0} onClick={handleBuyClick} data-testid="button-hero-buy"><ShoppingCart className="mr-2 w-4 h-4"/>{t("home_hero_buy")}</Button>
            </div>
          </div>
        </div>}
      </section>

      <HomeSections>
      <section tabIndex={-1} id="purpose" className="py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
          <div className="grid md:grid-cols-2 gap-8 sm:gap-10 md:gap-12 items-center">
            <div>
              <div className="vk-caption mb-4" data-testid="badge-purpose-section">
                {t("home_purpose_badge")}
              </div>
              <h2 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-semibold mb-4 sm:mb-6" data-testid="heading-purpose">
                {t("home_purpose_title")}
              </h2>
              <p className="text-base sm:text-lg text-muted-foreground mb-4 sm:mb-6 leading-relaxed" data-testid="text-purpose-1">
                {t("home_purpose_p1")}
              </p>
              <p className="text-base sm:text-lg text-muted-foreground mb-6 sm:mb-8 leading-relaxed" data-testid="text-purpose-2">
                {t("home_purpose_p2")}
              </p>
              
              <div className="space-y-3">
                <h3 className="text-sm font-semibold  text-muted-foreground mb-4" data-testid="heading-parameters">
                  {t("home_purpose_params_heading")}
                </h3>
                {lines("home_purpose_params").map((label, idx) => {
                  const icons = [Gauge, Zap, Cable, Cpu];
                  const param = { icon: icons[idx % icons.length], label };
                  return (
                  <div 
                    key={idx} 
                    className="flex items-center gap-3 text-foreground"
                    data-testid={`param-${idx}`}
                  >
                    <div className="text-muted-foreground">
                      <param.icon className="h-4 w-4" />
                    </div>
                    <span className="font-medium">{param.label}</span>
                  </div>
                  );
                })}
              </div>
            </div>
            
            <div className="w-full flex justify-center">
              <PowerGauge power={device.power} />
            </div>
          </div>
        </div>
      </section>

      <section tabIndex={-1} id="benefits" className="py-16 lg:py-24 bg-muted/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
          <div className="vk-section-head">
            <div className="vk-caption mb-4" data-testid="badge-benefits-section">
              {t("home_benefits_badge")}
            </div>
            <h2 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-semibold mb-4" data-testid="heading-benefits">
              {t("home_benefits_title")}
            </h2>
            <p className="text-base sm:text-lg text-muted-foreground max-w-3xl mx-auto px-2" data-testid="text-benefits-desc">
              {t("home_benefits_subtitle")}
            </p>
          </div>
          
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 md:gap-6">
            {(
              productAdvantages ?? pairs("home_advantages").map((p, i) => ({
                icon: ["Gauge", "Cable", "Zap", "Cpu", "Shield", "Thermometer"][i % 6],
                title: p.title,
                description: p.description,
              }))
            ).map((benefit, idx) => {
              const BenefitIcon = getAdvantageIcon(benefit.icon ?? null);
              return (
                <Card
                  key={idx}
                  className="vk-benefit"
                  data-testid={`card-benefit-${idx}`}
                >
                  <CardHeader>
                    {BenefitIcon && (
                      <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                        <BenefitIcon className="h-6 w-6 text-primary" />
                      </div>
                    )}
                    <CardTitle className="text-xl">{benefit.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardDescription className="text-base leading-relaxed">
                      {benefit.description}
                    </CardDescription>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      <section tabIndex={-1} id="specifications" className="py-16 lg:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8">
          <div className="vk-section-head">
            <div className="vk-caption mb-4" data-testid="badge-specs-section">
              {t("home_specs_badge")}
            </div>
            <h2 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-semibold mb-4" data-testid="heading-specifications">
              {specGroups?.heading || t("home_specs_title")}
            </h2>
            <p className="text-base sm:text-lg text-muted-foreground max-w-3xl mx-auto px-2" data-testid="text-specifications-desc">
              {specGroups?.subheading || t("home_specs_subtitle", { device: device.name })}
            </p>
          </div>

          {specGroups && specGroups.tabs.length > 0 ? (
            <Tabs defaultValue={specGroups.tabs[0].id} className="w-full">
              <TabsList
                className="grid w-full mb-6 sm:mb-8 h-auto p-1"
                style={{ gridTemplateColumns: `repeat(${specGroups.tabs.length}, minmax(0, 1fr))` }}
                data-testid="tabs-specifications"
              >
                {specGroups.tabs.map((tab) => (
                  <TabsTrigger key={tab.id} value={tab.id} data-testid={`tab-${tab.id}`} className="text-xs sm:text-sm px-2 sm:px-3 py-2 whitespace-normal">
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>

              {specGroups.tabs.map((tab) => (
                <TabsContent key={tab.id} value={tab.id} className="space-y-4">
                  {tab.blocks.map((block, bIdx) => (
                    <Card key={bIdx}>
                      <CardHeader>
                        <CardTitle>{block.title}</CardTitle>
                        {block.description ? (
                          <CardDescription>{block.description}</CardDescription>
                        ) : null}
                      </CardHeader>
                      <CardContent className="space-y-4">
                        {block.rows.length > 0 && (
                          <div className="space-y-0">
                            {block.rows.map((row, rIdx) => (
                              <div
                                key={rIdx}
                                className="flex flex-col sm:flex-row sm:items-center sm:justify-between py-3 border-b border-border last:border-0"
                                data-testid={`spec-${tab.id}-${bIdx}-${rIdx}`}
                              >
                                <span className="text-sm font-medium text-muted-foreground mb-1 sm:mb-0">
                                  {row.label}
                                </span>
                                <span className="font-mono text-sm font-semibold break-words">
                                  {row.value || "—"}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                        {block.indicators && block.indicators.length > 0 && (
                          <ul className="space-y-2 text-sm pt-2">
                            {block.indicators.map((item, iIdx) => (
                              <li
                                key={iIdx}
                                className="flex items-start gap-2"
                                data-testid={`indicator-${tab.id}-${bIdx}-${iIdx}`}
                              >
                                <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </TabsContent>
              ))}
            </Tabs>
          ) : (
            <Tabs defaultValue="general" className="w-full">
              <TabsList className="grid w-full grid-cols-3 mb-6 sm:mb-8 h-auto p-1" data-testid="tabs-specifications">
                <TabsTrigger value="general" data-testid="tab-general" className="text-xs sm:text-sm px-2 sm:px-3 py-2">Общие</TabsTrigger>
                <TabsTrigger value="ac" data-testid="tab-ac" className="text-xs sm:text-sm px-2 sm:px-3 py-2">Блок AC</TabsTrigger>
                <TabsTrigger value="dc" data-testid="tab-dc" className="text-xs sm:text-sm px-2 sm:px-3 py-2">Блок DC</TabsTrigger>
              </TabsList>

              <TabsContent value="general" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle>Общие параметры</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {[
                      { label: "Суммарная мощность", value: device.powerRange + " ±10%" },
                      { label: "Режим работы", value: "Непрерывный" },
                      { label: "Частота (AC)", value: "50 Гц ±1%" },
                      { label: "Фазность", value: "3 фазы" },
                      { label: "Условия эксплуатации", value: "Улица/помещение, +1...+40 °C" },
                      { label: "Влажность", value: "До 80% при 25 °С" },
                      { label: "Охлаждение", value: "Воздушное принудительное" },
                      { label: "Защита", value: "Перегрев, отсутствие охлаждения, перегрузка, КЗ" },
                    ].map((spec, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between py-3 border-b border-border last:border-0"
                        data-testid={`spec-general-${idx}`}
                      >
                        <span className="text-sm font-medium text-muted-foreground mb-1 sm:mb-0">{spec.label}</span>
                        <span className="font-mono text-sm font-semibold">{spec.value}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Габариты и масса (каждый блок)</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {[
                      { label: "Размеры", value: "1400 × 1100 × 1400 мм" },
                      { label: "Масса", value: "До 350 кг" },
                      { label: "Питание", value: "220 В ±10%" },
                    ].map((spec, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between py-3 border-b border-border last:border-0"
                        data-testid={`spec-dimensions-${idx}`}
                      >
                        <span className="text-sm font-medium text-muted-foreground mb-1 sm:mb-0">{spec.label}</span>
                        <span className="font-mono text-sm font-semibold">{spec.value}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="ac" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle>Блок переменного тока (AC)</CardTitle>
                    <CardDescription>Параметры работы с трёхфазным переменным током</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {[
                      { label: "Напряжение", value: device.acVoltage },
                      { label: "Частота", value: "50 Гц ±1%" },
                      { label: "Коэффициент мощности", value: "cos φ ≥ 0.99" },
                    ].map((spec, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between py-3 border-b border-border last:border-0"
                        data-testid={`spec-ac-${idx}`}
                      >
                        <span className="text-sm font-medium text-muted-foreground mb-1 sm:mb-0">{spec.label}</span>
                        <span className="font-mono text-sm font-semibold">{spec.value}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Индикация параметров AC</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2 text-sm">
                      {[
                        "Линейное и фазное напряжение",
                        "Токи по фазам (A, B, C)",
                        "Активная, реактивная и полная мощность по фазам",
                        "Углы между фазами",
                        "Коэффициент мощности cos φ",
                        "Гармоники 2–63 порядка",
                        "Счётчики активной и реактивной мощности",
                      ].map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2" data-testid={`indicator-ac-${idx}`}>
                          <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="dc" className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle>Блок постоянного тока (DC)</CardTitle>
                    <CardDescription>Параметры работы с постоянным током</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {[
                      { label: "Напряжение", value: "110–220 В" },
                      { label: "Режим работы", value: "Непрерывный" },
                    ].map((spec, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between py-3 border-b border-border last:border-0"
                        data-testid={`spec-dc-${idx}`}
                      >
                        <span className="text-sm font-medium text-muted-foreground mb-1 sm:mb-0">{spec.label}</span>
                        <span className="font-mono text-sm font-semibold">{spec.value}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Индикация параметров DC</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2 text-sm">
                      {[
                        "Напряжение постоянного тока",
                        "Сила тока",
                        "Мощность",
                        "Счётчики потреблённой энергии",
                      ].map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2" data-testid={`indicator-dc-${idx}`}>
                          <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          )}

          <div className="vk-decision mt-10 mx-auto">
            <Button size="lg" onClick={requestOffer}>{t("home_hero_cta")} <ArrowRight /></Button>
            <Button size="lg" variant="outline" disabled={!currentProduct || currentProduct.stock <= 0}
              onClick={handleBuyClick} data-testid="button-specifications-buy">
              <ShoppingCart />{t("home_specs_order", { device: device.name })}
            </Button>
          </div>
        </div>
      </section>

      <section tabIndex={-1} id="delivery" className="py-16 lg:py-24 bg-muted/30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8">
          <div className="vk-section-head">
            <div className="vk-caption mb-4" data-testid="badge-delivery-section">
              {t("home_delivery_badge")}
            </div>
            <h2 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-semibold mb-4" data-testid="heading-delivery">
              {t("home_delivery_title")}
            </h2>
            <p className="text-base sm:text-lg text-muted-foreground max-w-3xl mx-auto px-2" data-testid="text-delivery-desc">
              {t("home_delivery_subtitle")}
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-4 sm:gap-6 md:gap-8">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Cpu className="h-5 w-5 text-primary" />
                  {t("home_delivery_equipment_title")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3">
                  {lines("home_delivery_equipment").map((item, idx) => (
                    <li 
                      key={idx} 
                      className="flex items-start gap-3"
                      data-testid={`delivery-equipment-${idx}`}
                    >
                      <CheckCircle2 className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                      <span className="text-sm">{item}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileCheck className="h-5 w-5 text-primary" />
                  {t("home_delivery_docs_title")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3">
                  {lines("home_delivery_docs").map((item, idx) => (
                    <li 
                      key={idx} 
                      className="flex items-start gap-3"
                      data-testid={`delivery-docs-${idx}`}
                    >
                      <CheckCircle2 className="h-5 w-5 text-primary mt-0.5 flex-shrink-0" />
                      <span className="text-sm">{item}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      <section tabIndex={-1} id="documentation" className="py-16 lg:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8">
          <div className="vk-section-head">
            <div className="vk-caption mb-4" data-testid="badge-docs-section">
              {t("home_docs_badge")}
            </div>
            <h2 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-semibold mb-4" data-testid="heading-documentation">
              {t("home_docs_title")}
            </h2>
            <p className="text-base sm:text-lg text-muted-foreground max-w-3xl mx-auto px-2" data-testid="text-documentation-desc">
              {t("home_docs_subtitle")}
            </p>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 md:gap-6 mb-8 sm:mb-10 md:mb-12">
            {pairs("home_docs_certs").map((cert, idx) => (
              <Card 
                key={idx} 
                className="text-center hover-elevate"
                data-testid={`cert-${idx}`}
              >
                <CardHeader>
                  <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
                    <Shield className="h-8 w-8 text-primary" />
                  </div>
                  <CardTitle className="text-lg">{cert.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription>{cert.description}</CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card className="bg-primary/5 border-primary/20">
            <CardContent className="pt-6">
              <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-semibold mb-2">{t("home_docs_cta_title")}</h3>
                  <p className="text-sm text-muted-foreground">
                    {t("home_docs_cta_text")}
                  </p>
                </div>
                <Button 
                  variant="outline" 
                  data-testid="button-learn-more"
                  onClick={requestOffer}
                >
                  <ArrowRight className="mr-2 h-4 w-4" />
                  {t("home_docs_cta_button")}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {productImages.length > 0 && <section tabIndex={-1} id="gallery" className="py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
          <div className="vk-section-head">
            <div className="vk-caption mb-4" data-testid="badge-gallery-section">
              {t("home_gallery_badge")}
            </div>
            <h2 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-semibold mb-4" data-testid="heading-gallery">
              {t("home_gallery_title", { device: device.name })}
            </h2>
            <p className="text-base sm:text-lg text-muted-foreground max-w-3xl mx-auto px-2" data-testid="text-gallery-desc">
              {t("home_gallery_subtitle")}
            </p>
          </div>

          {/* Loading state */}
          {isLoadingImages && (
            <div className="text-center py-16">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-muted mb-4">
                <Loader2 className="h-8 w-8 text-primary animate-spin" />
              </div>
              <p className="text-muted-foreground">
                {t("home_gallery_loading")}
              </p>
            </div>
          )}

          {/* Images loaded successfully */}
          {!isLoadingImages && Array.isArray(productImages) && productImages.length > 0 && (
            <div className={`grid gap-6 ${
              productImages.length === 1 
                ? "grid-cols-1 max-w-3xl mx-auto" 
                : productImages.length === 2
                ? "grid-cols-1 sm:grid-cols-2 max-w-4xl mx-auto justify-items-center"
                : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
            }`}>
              {productImages.map((imageData: string, idx: number) => {
                if (!imageData || typeof imageData !== 'string') {
                  return null;
                }
                
                const trimmedUrl = imageData.trim();
                if (trimmedUrl.length === 0) {
                  return null;
                }
                
                if (!trimmedUrl.startsWith('http') && !trimmedUrl.startsWith('data:') && !trimmedUrl.startsWith('/')) {
                  return null;
                }
                
                return (
                  <div
                    key={`${currentProduct?.id || 'product'}-image-${idx}`}
                    className="group relative overflow-hidden rounded-xl border border-border hover:border-primary/50 transition-colors duration-300 hover:shadow-lg hover:shadow-primary/10 hover:-translate-y-1"
                    data-testid={`gallery-image-${idx}`}
                  >
                    <div 
                      className="relative flex items-center justify-center bg-white dark:bg-slate-800"
                      style={{ minHeight: '400px', maxHeight: '600px' }}
                    >
                      <img
                        src={trimmedUrl}
                        alt={`${device.name} - Фото ${idx + 1}`}
                        className="object-contain"
                        style={{ 
                          maxWidth: '100%', 
                          maxHeight: '580px',
                          minWidth: '200px',
                          minHeight: '200px',
                          padding: '16px',
                          position: 'relative',
                          zIndex: 10
                        }}
                        onError={(e) => {
                          const target = e.target as HTMLImageElement;
                          target.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='300'%3E%3Crect fill='%23ddd' width='400' height='300'/%3E%3Ctext fill='%23999' font-family='sans-serif' font-size='18' dy='10.5' font-weight='bold' x='50%25' y='50%25' text-anchor='middle'%3EИзображение не найдено%3C/text%3E%3C/svg%3E";
                          target.onerror = null;
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* No images available */}
          {!isLoadingImages && (!Array.isArray(productImages) || productImages.length === 0) && (
            <div className="text-center py-16">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-muted mb-4">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <p className="text-muted-foreground">
                {t("home_gallery_empty")}
              </p>
            </div>
          )}
        </div>
      </section>}

      <section tabIndex={-1} id="applications" className="py-16 lg:py-24 bg-muted/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
          <div className="vk-section-head">
            <div className="vk-caption mb-4" data-testid="badge-apps-section">
              {t("home_apps_badge")}
            </div>
            <h2 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-semibold mb-4" data-testid="heading-applications">
              {t("home_apps_title")}
            </h2>
            <p className="text-base sm:text-lg text-muted-foreground max-w-3xl mx-auto px-2" data-testid="text-applications-desc">
              {t("home_apps_subtitle")}
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 md:gap-8">
            {pairs("home_applications").map((app, idx) => {
              const icons = [Factory, Cpu, Gauge, Shield, Battery, Zap];
              const Icon = icons[idx % icons.length];
              return (
              <div 
                key={idx} 
                className="vk-application"
                data-testid={`app-${idx}`}
              >
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-primary/10 flex items-center justify-center mb-3 sm:mb-4">
                  <Icon className="h-7 w-7 sm:h-8 sm:w-8 text-primary" />
                </div>
                <h3 className="text-base sm:text-lg md:text-xl font-semibold mb-2 sm:mb-3">{app.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {app.description}
                </p>
              </div>
              );
            })}
          </div>
        </div>
      </section>

      <section tabIndex={-1} id="about" className="py-16 lg:py-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 md:px-8 text-center">
          <div className="vk-caption mb-4" data-testid="badge-about-section">
            {t("home_about_badge")}
          </div>
          <h2 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-semibold mb-4 sm:mb-6" data-testid="heading-about">
            {t("home_about_title")}
          </h2>
          <p className="text-base sm:text-lg text-muted-foreground mb-8 sm:mb-10 md:mb-12 leading-relaxed" data-testid="text-about-desc">
            {t("home_about")}
          </p>

          <div className="grid grid-cols-3 gap-4 sm:gap-6 md:gap-8">
            {stats("home_about_stats").map((stat, idx) => (
              <div 
                key={idx} 
                className="p-3 sm:p-4 md:p-6"
                data-testid={`stat-${idx}`}
              >
                <div className="text-3xl sm:text-4xl md:text-5xl font-semibold text-primary mb-1 sm:mb-2">{stat.value}</div>
                <div className="text-xs sm:text-sm text-muted-foreground ">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      </HomeSections>
      <section tabIndex={-1} id="contact" className="py-16 lg:py-24 bg-muted/30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8">
          <div className="vk-section-head">
            <div className="vk-caption mb-4" data-testid="badge-contact-section">
              {t("home_contact_badge")}
            </div>
            <h2 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-semibold mb-3 sm:mb-4" data-testid="heading-contact">
              {t("home_contact_title")}
            </h2>
            <p className="text-sm sm:text-base md:text-base sm:text-lg text-muted-foreground max-w-3xl mx-auto px-2 px-2" data-testid="text-contact-desc">
              {t("home_contact_subtitle")}
            </p>
          </div>

          <div className="grid lg:grid-cols-5 gap-6 sm:gap-8 lg:gap-12">
            <div className="min-w-0 lg:col-span-3">
              <Card>
                <CardContent className="p-4 sm:p-6">
                  <form onSubmit={form.handleSubmit(onSubmit, errors => {
                    const field = Object.keys(errors)[0];
                    document.getElementById("contact-" + field)?.focus();
                  })} className="space-y-4 sm:space-y-6">
                    <div>
                      {currentProduct && <div className="vk-request-model"><span>Модель</span>
                        <select aria-label="Модель для заявки" value={selectedDevice} onChange={event=>chooseDevice(event.target.value)}>
                          {availableProducts.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                      </div>}
                      <Label htmlFor="contact-name" className="text-xs sm:text-sm font-medium">{t("home_contact_name")}</Label>
                      <Input 
                        id="contact-name"
                        placeholder={t("home_contact_name_ph")} 
                        value={form.watch("name")}
                        onChange={(e) => setField("name", e.target.value)}
                        data-testid="input-name"
                        className="mt-1.5 sm:mt-2 h-11 sm:h-12"
                      />
                      {fieldError("name")}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                      <div>
                        <Label htmlFor="contact-phone" className="text-xs sm:text-sm font-medium">{t("home_contact_phone")}</Label>
                        <Input 
                          id="contact-phone"
                          placeholder="+7 (999) 123-45-67" 
                          value={form.watch("phone")}
                          onChange={(e) => setField("phone", e.target.value)}
                          data-testid="input-phone"
                          className="mt-1.5 sm:mt-2 h-11 sm:h-12"
                        />
                        {fieldError("phone")}
                      </div>
                      <div>
                        <Label htmlFor="contact-email" className="text-xs sm:text-sm font-medium">{t("home_contact_email")}</Label>
                        <Input 
                          id="contact-email"
                          type="email"
                          placeholder="ivanov@company.ru" 
                          value={form.watch("email")}
                          onChange={(e) => setField("email", e.target.value)}
                          data-testid="input-email"
                          className="mt-1.5 sm:mt-2 h-11 sm:h-12"
                        />
                        {fieldError("email")}
                      </div>
                    </div>

                    <div>
                      <Label htmlFor="contact-company" className="text-xs sm:text-sm font-medium">{t("home_contact_company")}</Label>
                      <Input 
                        id="contact-company"
                        placeholder={t("home_contact_company_ph")} 
                        value={form.watch("company")}
                        onChange={(e) => setField("company", e.target.value)}
                        data-testid="input-company"
                        className="mt-1.5 sm:mt-2 h-11 sm:h-12"
                      />
                      {fieldError("company")}
                    </div>

                    <div>
                      <Label htmlFor="contact-message" className="text-xs sm:text-sm font-medium">{t("home_contact_message")}</Label>
                      <Textarea 
                        id="contact-message"
                        placeholder={t("home_contact_message_ph")}
                        className="min-h-[120px] sm:min-h-32 resize-none mt-1.5 sm:mt-2 text-sm"
                        value={form.watch("message")}
                        onChange={(e) => setField("message", e.target.value)}
                        data-testid="input-message"
                      />
                      {fieldError("message")}
                    </div>

                    {fileUploadEnabled && (
                    <div>
                      <Label className="text-xs sm:text-sm">{t("home_contact_files")}</Label>
                      <label
                        htmlFor="file-upload"
                        className="mt-1.5 sm:mt-2 flex flex-col items-center justify-center w-full h-24 sm:h-32 border-2 border-dashed border-border rounded-lg cursor-pointer hover-elevate transition-colors"
                        data-testid="file-drop-zone"
                      >
                        <Upload className="h-6 w-6 sm:h-8 sm:w-8 text-muted-foreground mb-1.5 sm:mb-2" />
                        <span className="text-xs sm:text-sm text-muted-foreground">
                          {t("home_contact_files_hint")}
                        </span>
                        <span className="text-xs text-muted-foreground mt-1">
                          {t("home_contact_files_limits").replace(/50 МБ/g, "10 МБ")}
                        </span>
                        <input
                          disabled={contactMutation.isPending}
                          id="file-upload"
                          type="file"
                          className="hidden"
                          onChange={handleFileSelect}
                          accept=".pdf,.doc,.docx,.xls,.xlsx"
                          multiple
                          data-testid="input-file-upload"
                        />
                      </label>
                      {selectedFiles.length > 0 && (
                        <div className="mt-2 space-y-2">
                          {selectedFiles.map((file, index) => (
                            <div key={index} className="flex items-center justify-between p-3 bg-muted rounded-lg" data-testid={`file-selected-${index}`}>
                              <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                                <FileCheck className="h-4 w-4 sm:h-5 sm:w-5 text-primary flex-shrink-0" />
                                <div className="min-w-0 flex-1">
                                  <span className="text-xs sm:text-sm font-medium truncate block" data-testid={`text-file-name-${index}`}>
                                    {file.name}
                                  </span>
                                  <span className="text-xs text-muted-foreground">
                                    {(file.size / 1024 / 1024).toFixed(2)} МБ
                                  </span>
                                </div>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => removeFile(index)}
                                data-testid={`button-remove-file-${index}`}
                                className="h-8 w-8 flex-shrink-0"
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    )}

                    <div className="space-y-3 pt-3 sm:pt-4 border-t border-border">
                      <div className="flex items-start gap-2">
                        <Checkbox
                          id="consent-personal-data-home"
                          checked={consentPersonalData}
                          onCheckedChange={(checked) => setConsentPersonalData(checked === true)}
                          className="mt-0.5"
                          data-testid="checkbox-consent-personal-data"
                        />
                        <Label htmlFor="consent-personal-data-home" className="text-xs sm:text-sm leading-relaxed cursor-pointer">
                          {t("home_contact_consent_pd")}
                        </Label>
                      </div>
                      <div className="flex items-start gap-2">
                        <Checkbox
                          id="consent-data-processing-home"
                          checked={consentDataProcessing}
                          onCheckedChange={(checked) => setConsentDataProcessing(checked === true)}
                          className="mt-0.5"
                          data-testid="checkbox-consent-data-processing"
                        />
                        <Label htmlFor="consent-data-processing-home" className="text-xs sm:text-sm leading-relaxed cursor-pointer">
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
                      className="w-full h-11 sm:h-12 text-sm sm:text-base"
                      data-testid="button-submit-contact"
                      disabled={contactMutation.isPending || !consentPersonalData || !consentDataProcessing}
                    >
                      {contactMutation.isPending ? (
                        <>
                          <Loader2 className="mr-2 h-4 sm:h-5 w-4 sm:w-5 animate-spin" />
                          {t("home_contact_sending")}
                        </>
                      ) : (
                        t("home_contact_submit")
                      )}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>

            <div className="lg:col-span-2 space-y-4 sm:space-y-6">
              {(contactPhone || contactEmail || telegramInfo || contactAddress) && (
              <Card>
                <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-4">
                  <CardTitle className="text-base sm:text-lg">{t("home_contact_info_title")}</CardTitle>
                </CardHeader>
                <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0 space-y-3 sm:space-y-4">
                  {contactPhone && (
                  <div className="flex items-start gap-2.5 sm:gap-3" data-testid="contact-phone">
                    <Phone className="h-4 w-4 sm:h-5 sm:w-5 text-primary mt-0.5 flex-shrink-0" />
                    <div>
                      <div className="text-xs sm:text-sm font-medium">{t("home_contact_phone_label")}</div>
                      <a href={`tel:${contactPhone.replace(/\D/g, '')}`} className="text-xs sm:text-sm text-muted-foreground hover:text-primary" data-testid="text-phone">{contactPhone}</a>
                    </div>
                  </div>
                  )}
                  {contactEmail && (
                  <div className="flex items-start gap-2.5 sm:gap-3" data-testid="contact-email">
                    <Mail className="h-4 w-4 sm:h-5 sm:w-5 text-primary mt-0.5 flex-shrink-0" />
                    <div>
                      <div className="text-xs sm:text-sm font-medium">{t("home_contact_email_label")}</div>
                      <a href={`mailto:${contactEmail}`} className="text-xs sm:text-sm text-muted-foreground hover:text-primary break-all" data-testid="text-email">{contactEmail}</a>
                    </div>
                  </div>
                  )}
                  {telegramInfo && (
                    <>
                      <div className="flex items-start gap-2.5 sm:gap-3" data-testid="contact-telegram">
                        <Send className="h-4 w-4 sm:h-5 sm:w-5 text-primary mt-0.5 flex-shrink-0" />
                        <div>
                          <div className="text-xs sm:text-sm font-medium">{t("home_contact_telegram_label")}</div>
                          <a
                            href={telegramInfo.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs sm:text-sm text-primary hover:underline break-all"
                            data-testid="link-telegram"
                          >
                            {telegramInfo.handle}
                          </a>
                        </div>
                      </div>
                    </>
                  )}
                  {contactAddress && (
                  <div className="flex items-start gap-2.5 sm:gap-3" data-testid="contact-address">
                    <MapPin className="h-4 w-4 sm:h-5 sm:w-5 text-primary mt-0.5 flex-shrink-0" />
                    <div>
                      <div className="text-xs sm:text-sm font-medium">{t("home_contact_address_label")}</div>
                      <div className="text-xs sm:text-sm text-muted-foreground" data-testid="text-address">
                        {contactAddress}
                      </div>
                    </div>
                  </div>
                  )}
                </CardContent>
              </Card>
              )}
              <Card className="bg-primary/5 border-primary/20" data-testid="card-response-time">
                <CardContent className="p-4 sm:pt-6">
                  <div className="text-xs sm:text-sm text-center">
                    <div className="font-semibold mb-1.5 sm:mb-2" data-testid="text-response-time-title">{t("home_contact_response_title")}</div>
                    <div className="text-muted-foreground" data-testid="text-response-time-desc">
                      {t("home_contact_response_text")}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      <footer className="bg-card border-t border-border py-8 sm:py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-8 sm:gap-12 mb-6 sm:mb-8">
            <div className="text-center sm:text-left">
              <div className="flex items-center gap-3 mb-3 sm:mb-4 justify-center sm:justify-start">
                <div className="w-9 h-9 sm:w-10 sm:h-10 bg-primary rounded-md flex items-center justify-center">
                  <span className="text-primary-foreground font-semibold text-lg sm:text-xl font-mono">{t("footer_brand_mark")}</span>
                </div>
                <div>
                  <div className="text-lg font-semibold">VoltKeeper</div>
                  <div className="text-xs text-muted-foreground">{t("footer_tagline_short")}</div>
                </div>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground">
                {t("footer_tagline")}
              </p>
            </div>

            <div className="text-center sm:text-left">
              <h3 className="font-semibold mb-3 sm:mb-4 text-sm sm:text-base">{t("footer_nav_title")}</h3>
              <ul className="space-y-2 text-xs sm:text-sm text-muted-foreground">
                {navLinks.filter(link => link.id !== "gallery" || productImages.length > 0).map((link) => (
                  <li key={link.id}>
                    <button
                      onClick={() => scrollToSection(link.id)}
                      className="hover:text-foreground transition-colors"
                      data-testid={`footer-link-${link.id}`}
                    >
                      {link.label}
                    </button>
                  </li>
                ))}
                <li><a href="/about">О компании</a></li>
                <li><a href="/faq">Частые вопросы</a></li>
              </ul>
            </div>

            <div className="text-center sm:text-left sm:col-span-2 md:col-span-1">
              <h3 className="font-semibold mb-3 sm:mb-4 text-sm sm:text-base">{t("footer_contacts_title")}</h3>
              <ul className="space-y-2 text-xs sm:text-sm text-muted-foreground">
                {contactPhone && (
                  <li>
                    <a href={`tel:${contactPhone.replace(/[^+\d]/g, '')}`} className="hover:text-foreground">{contactPhone}</a>
                  </li>
                )}
                {contactEmail && (
                  <li>
                    <a href={`mailto:${contactEmail}`} className="hover:text-foreground break-all">{contactEmail}</a>
                  </li>
                )}
                {telegramInfo && (
                  <li>
                    <a href={telegramInfo.url} target="_blank" rel="noopener noreferrer" className="hover:text-foreground break-all">
                      {telegramInfo.handle}
                    </a>
                  </li>
                )}
                {contactAddress && <li className="whitespace-pre-line">{contactAddress}</li>}
              </ul>
            </div>
          </div>

          <Separator className="mb-6 sm:mb-8" />

          <div className="flex flex-col md:flex-row justify-between items-center gap-4 text-xs sm:text-sm text-muted-foreground">
            <div className="text-center md:text-left">{t("footer_copyright", { year: new Date().getFullYear(), device: device.name })}</div>
            <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 md:gap-6 text-center">
              <a href="/privacy-policy" className="hover:text-foreground transition-colors">
                {t("footer_privacy")}
              </a>
              <a href="/data-processing-policy" className="hover:text-foreground transition-colors">
                {t("footer_processing")}
              </a>
              <a href="/public-offer" className="hover:text-foreground transition-colors">
                {t("footer_offer")}
              </a>
            </div>
          </div>
        </div>
      </footer>

      <PaymentModal
        isOpen={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        product={selectedProduct}
      />
    </div>
  );
}

function ModelView({ photo, name, sku, stages }: {
  photo?: string; name: string; sku: string; stages?: number;
}) {
  const [diagram, setDiagram] = useState(true);
  const [broken, setBroken] = useState<string>();
  const available = !!photo && broken !== photo;
  const showPhoto = available && !diagram;
  return (
    <figure className="vk-visual">
      {showPhoto
        ? <img src={photo} alt={name} fetchPriority="high" onError={() => setBroken(photo)} />
        : <LoadStack interactive />}
      <figcaption>
        {available ? (
          <button type="button" className="min-h-11 text-primary underline underline-offset-4"
            onClick={() => setDiagram(!diagram)}>
            {showPhoto ? "Показать 3D-схему" : "Показать фото"}
          </button>
        ) : <span title={stages ? "Ступеней регулировки: " + stages : undefined}>Условный вид устройства</span>}
        <span>{sku}</span>
      </figcaption>
    </figure>
  );
}
