import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Plus, Minus, CreditCard, QrCode, CheckCircle2, AlertCircle, Loader2, Package, Info, User, Heart, ArrowRight, ArrowLeft, Check, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { Product } from "@shared/schema";
interface PaymentModalProps {
  initialQuantity?: number;
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
}

type PaymentMethod = "card" | "sbp";
type PaymentStatus = "idle" | "processing" | "success" | "error";
type Step = "product" | "contact" | "payment" | "confirm";

const STEPS: { key: Step; label: string; icon: React.ElementType }[] = [
  { key: "product", label: "Товар", icon: Package },
  { key: "contact", label: "Контакты", icon: User },
  { key: "payment", label: "Оплата", icon: CreditCard },
  { key: "confirm", label: "Проверка", icon: CheckCircle2 },
];

export function PaymentModal({ isOpen, onClose, product, initialQuantity = 1 }: PaymentModalProps) {
  const [currentStep, setCurrentStep] = useState<Step>("product");
  const [quantity, setQuantity] = useState(1);
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("card");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("idle");
  const [reservation, setReservation] = useState<{id: string; reservedUntil?: string} | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [consentPersonalData, setConsentPersonalData] = useState(false);
  const [consentDataProcessing, setConsentDataProcessing] = useState(false);
  const [consentPublicOffer, setConsentPublicOffer] = useState(false);
  const [promoCodeInput, setPromoCodeInput] = useState("");
  const [validatedPromoCode, setValidatedPromoCode] = useState<{ code: string; discountPercent: number } | null>(null);
  const [addToFavorites, setAddToFavorites] = useState(false);
  const [isInFavorites, setIsInFavorites] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [isAuthError, setIsAuthError] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const requestId = useRef<string>();
  const opener = useRef<HTMLElement | null>(null);
  const stepBody = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) stepBody.current?.focus({preventScroll:true});
  }, [isOpen, currentStep, paymentStatus]);

  // Fetch user data
  const { data: user } = useCurrentUser();
  const isLoggedIn = !!user;

  // Fetch user's favorites
  const { data: favorites = [] } = useQuery({
    queryKey: ["/api/favorites"],
    queryFn: async () => {
      const res = await fetch("/api/favorites", {
        
        credentials: "include",
      });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: isOpen && isLoggedIn,
  });

  // Check if product is in favorites
  useEffect(() => {
    if (product) {
      const inFav = favorites.some((f: any) => f.productId === product.id);
      setIsInFavorites(inFav);
    }
  }, [product, favorites]);

  useEffect(() => {
    if (isOpen) {
      requestId.current = undefined;
      setQuantity(Math.max(1, Math.min(initialQuantity, product?.stock ?? 1, 99)));
      setDeliveryAddress("");
      setPaymentMethod("card");
      setDiscount(0);
      setPaymentStatus("idle");
      setReservation(null);
      setPromoCodeInput("");
      setValidatedPromoCode(null);
      setCurrentStep("product");
      setAddToFavorites(false);
      setErrorMessage("");
      setIsAuthError(false);
      
      if (isLoggedIn && user) {
        setCustomerName(`${user.firstName || ""} ${user.lastName || ""}`.trim());
        setCustomerEmail(user.email || "");
        setCustomerPhone((user.phone || "").replace(/\D/g, ""));
      } else {
        setCustomerName("");
        setCustomerEmail("");
        setCustomerPhone("");
      }
      setConsentPersonalData(false);
      setConsentDataProcessing(false);
      setConsentPublicOffer(false);
    }
  }, [isOpen, initialQuantity, product?.id]);

  // Add to favorites mutation
  const addFavoriteMutation = useMutation({
    mutationFn: async (productId: string) => {
      const res = await fetch("/api/favorites", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ productId }),
      });
      if (!res.ok) throw new Error("Ошибка при добавлении в избранное");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/favorites"] });
      setIsInFavorites(true);
      toast({
        title: "Добавлено в избранное",
        description: "Товар сохранён в вашем профиле",
      });
    },
  });

  // Validate promo code mutation
  const validatePromoCodeMutation = useMutation({
    mutationFn: async (code: string) => {
      const res = await apiRequest("POST", "/api/promo/validate", { code });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.message || "Промокод недействителен");
      }
      return data;
    },
    onSuccess: (data) => {
      if (data.success && data.promoCode) {
        setValidatedPromoCode({
          code: data.promoCode.code,
          discountPercent: data.promoCode.discountPercent,
        });
        setDiscount(data.promoCode.discountPercent);

      }
    },
    onError: (error: any) => {
      setValidatedPromoCode(null);
      setDiscount(0);
      toast({
        title: "Промокод недействителен",
        description: error.message || "Проверьте правильность ввода",
        variant: "destructive",
      });
    },
  });

  const createOrderMutation = useMutation({
    mutationFn: async (orderData: any) => {
      const response = await apiRequest("POST", "/api/orders", orderData);
      return (await response.json()).order;
    },
    onSuccess: (order) => {
      setReservation(order);
      setPaymentStatus("success");
      queryClient.invalidateQueries({ queryKey: ['/api/products'] });
      queryClient.invalidateQueries({ queryKey: ['/api/orders/user'] });
      
      // Add to favorites if checked
      if (addToFavorites && product && !isInFavorites && isLoggedIn) {
        addFavoriteMutation.mutate(product.id);
      }
      
      toast({
        title: "Заказ оформлен!",
        description: "Мы свяжемся с вами для подтверждения",
      });
    },
    onError: (error: any) => {
      setPaymentStatus("error");
      let errorMessage = error instanceof TypeError ? "Ответ сервера не получен. Повторите подтверждение в этом окне или проверьте заказы в профиле." : error.message || "Попробуйте позже";
      
      if (errorMessage.includes(": {")) {
        try {
          const jsonPart = errorMessage.substring(errorMessage.indexOf("{"));
          const parsed = JSON.parse(jsonPart);
          errorMessage = parsed.message || errorMessage;
        } catch (e) {}
      }
      
      // Check if it's an authentication error
      const isAuth = errorMessage.includes("авторизоваться") || 
                     errorMessage.includes("авторизован") ||
                     errorMessage.includes("401") ||
                     errorMessage.includes("Not authenticated");
      
      setIsAuthError(isAuth);
      setErrorMessage(errorMessage);
      
      toast({
        title: "Ошибка оформления",
        description: errorMessage,
        variant: "destructive",
      });
    },
  });

  if (!product || !isOpen) return null;

  const price = parseFloat(product.price);
  const cents = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100;
  const totalAmount = cents(price * quantity);
  const discountAmount = validatedPromoCode ? cents((totalAmount * validatedPromoCode.discountPercent) / 100) : 0;
  const finalAmount = totalAmount - discountAmount;


  const formatPrice = (amount: number) => {
    return new Intl.NumberFormat('ru-RU', {
      style: 'currency',
      currency: 'RUB',
      minimumFractionDigits: 0,
    }).format(amount);
  };

  const handleQuantityChange = (delta: number) => {
    const maxStock = Math.min(product.stock, 99);
    setQuantity((prev) => Math.min(maxStock, Math.max(1, prev + delta)));
  };

  const getStepIndex = (step: Step) => STEPS.findIndex(s => s.key === step);
  const currentStepIndex = getStepIndex(currentStep);


  const canProceedToNext = () => {
    switch (currentStep) {
      case "product":
        return quantity > 0 && quantity <= Math.min(product.stock, 99);
      case "contact":
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return customerName.trim().length >= 2 && 
               emailRegex.test(customerEmail.trim()) && 
               /^\d{10,11}$/.test(customerPhone);
      case "payment":
        return consentPersonalData && consentDataProcessing && consentPublicOffer;
      default:
        return true;
    }
  };

  const goToNextStep = () => {
    const nextIndex = currentStepIndex + 1;
    if (nextIndex < STEPS.length) {
      setCurrentStep(STEPS[nextIndex].key);
    }
  };

  const goToPrevStep = () => {
    const prevIndex = currentStepIndex - 1;
    if (prevIndex >= 0) {
      setCurrentStep(STEPS[prevIndex].key);
    }
  };

  const handlePayment = () => {
    if (paymentStatus === "processing" || quantity < 1 || quantity > Math.min(product.stock, 99) || !consentPersonalData || !consentDataProcessing || !consentPublicOffer) return;

    setPaymentStatus("processing");

    requestId.current ??= crypto.randomUUID();
    const orderData = {
      requestId: requestId.current,
      productId: product.id,
      quantity,
      totalAmount: totalAmount.toString(),
      discountAmount: discountAmount.toString(),
      finalAmount: finalAmount.toString(),
      promoCode: validatedPromoCode?.code || null,
      paymentMethod,
      paymentStatus: "pending",
      customerName: customerName.trim(),
      customerEmail: customerEmail.trim(),
      customerPhone: customerPhone.trim(),
      deliveryAddress: deliveryAddress.trim() || null,
      paymentDetails: JSON.stringify({ method: paymentMethod }),
      consentPersonalData: true,
    };

    createOrderMutation.mutate(orderData);
  };

  const maxQuantity = Math.max(0, Math.min(99, product.stock));
  const processing = paymentStatus === "processing";
  const complete = paymentStatus === "success" || paymentStatus === "error";
  const close = () => { if (!processing && !validatePromoCodeMutation.isPending) onClose(); };
  const labels = ["Комплектация", "Контактные данные", "Способ оплаты", "Проверка заказа"];
  const nextLabels = ["К контактам", "К оплате", "Проверить заказ"];
  return (
    <Dialog open={isOpen} onOpenChange={open => { if (!open) close(); }}>
      <DialogContent className="vk-checkout"
        onOpenAutoFocus={() => { opener.current = document.activeElement as HTMLElement | null; }}
        onCloseAutoFocus={event => {
          if (opener.current?.isConnected) {
            event.preventDefault();
            opener.current.focus({preventScroll:true});
          }
        }} data-processing={processing} onEscapeKeyDown={event => { if (processing) event.preventDefault(); }}
        onPointerDownOutside={event => { if (processing) event.preventDefault(); }}>
        <header className="vk-checkout-head">
          <div className="vk-caption">VoltKeeper · Заказ</div>
          <DialogTitle>Оформление заказа</DialogTitle>
          <DialogDescription>Шаг {currentStepIndex + 1} из {STEPS.length} · {labels[currentStepIndex]}</DialogDescription>
          <ol className="vk-checkout-steps" aria-label="Этапы оформления">
            {STEPS.map((step, index) => <li key={step.key}
              aria-current={index === currentStepIndex ? "step" : undefined}
              data-done={index < currentStepIndex || paymentStatus === "success"}>
                <span>{index < currentStepIndex || paymentStatus === "success" ? <Check size={14} /> : index + 1}</span>
                <span>{step.label}</span>
              </li>)}
          </ol>
        </header>

        <div className="vk-checkout-body" tabIndex={-1} ref={stepBody} key={currentStep + paymentStatus} data-testid="checkout-body">
          {currentStep === "product" && <div className="vk-checkout-section">
            <h3>Оборудование</h3>
            <div className="vk-checkout-product">
              <div className="vk-checkout-product-icon"><Package size={32} strokeWidth={1.5} /></div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Артикул: {product.sku}</p>
                <h4>{product.name}</h4>
                <p className="text-sm text-muted-foreground break-words">{product.description}</p>
                <p className="text-sm mt-2" data-stock={product.stock > 0}>{product.stock > 0 ? "В наличии: " + product.stock + " шт." : "Нет в наличии"}</p>
              </div>
            </div>
            <div className="vk-checkout-quantity">
              <div className="space-y-2">
                <Label htmlFor="checkout-quantity">Количество, шт.</Label>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="icon" aria-label="Уменьшить количество" onClick={() => handleQuantityChange(-1)} disabled={quantity <= 1}><Minus /></Button>
                  <Input id="checkout-quantity" type="number" inputMode="numeric" min={1} max={maxQuantity} value={quantity || ""}
                    onBlur={() => { if (!quantity && maxQuantity) setQuantity(1); }}
                    onChange={event => setQuantity(Math.min(maxQuantity, Math.max(0, Math.trunc(event.target.valueAsNumber || 0))))} className="w-16 text-center tabular-nums" />
                  <Button variant="outline" size="icon" aria-label="Увеличить количество" onClick={() => handleQuantityChange(1)} disabled={quantity >= maxQuantity}><Plus /></Button>
                </div>
              </div>
              <div><p className="text-sm text-muted-foreground">Цена за единицу</p><p className="vk-checkout-price">{formatPrice(price)}</p></div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="checkout-promo">Промокод</Label>
              <div className="vk-checkout-promo">
                <Input id="checkout-promo" maxLength={64} value={promoCodeInput} placeholder="Введите код" disabled={validatePromoCodeMutation.isPending}
                  onChange={event => {setPromoCodeInput(event.target.value.toUpperCase()); setValidatedPromoCode(null); setDiscount(0);}} />
                <Button variant="outline" disabled={!promoCodeInput.trim() || validatePromoCodeMutation.isPending}
                  onClick={() => validatePromoCodeMutation.mutate(promoCodeInput.trim().toUpperCase())}>
                  {validatePromoCodeMutation.isPending ? <Loader2 className="animate-spin" /> : "Применить"}
                </Button>
              </div>
              {validatedPromoCode && <p className="text-sm text-primary" role="status">Применена скидка {validatedPromoCode.discountPercent}%</p>}
            </div>
            {isLoggedIn && !isInFavorites && <div className="vk-checkout-consent"><Checkbox id="addToFav" checked={addToFavorites} onCheckedChange={v => setAddToFavorites(v === true)} /><Label htmlFor="addToFav">Добавить товар в избранное после оформления</Label></div>}
            {isInFavorites && <p className="text-sm text-muted-foreground flex items-center gap-2"><Heart size={16} /> Уже в избранном</p>}
          </div>}

          {currentStep === "contact" && <div className="vk-checkout-section">
            <h3>Контактные данные</h3>
            <p className="text-sm text-muted-foreground">{isLoggedIn ? "Проверьте данные из профиля. При необходимости измените их." : "Укажите данные для связи с вами."}</p>
            <div className="vk-checkout-fields">
              <div className="space-y-2"><Label htmlFor="checkout-name">Имя *</Label><Input id="checkout-name" maxLength={200} autoComplete="name" value={customerName} onChange={e => setCustomerName(e.target.value)} placeholder="Иван Иванов" /></div>
              <div className="space-y-2"><Label htmlFor="checkout-email">Электронная почта *</Label><Input id="checkout-email" maxLength={254} autoComplete="email" type="email" value={customerEmail} onChange={e => setCustomerEmail(e.target.value)} placeholder="example@mail.ru" /></div>
              <div className="space-y-2"><Label htmlFor="checkout-phone">Телефон *</Label><Input id="checkout-phone" autoComplete="tel" type="tel" inputMode="tel" value={customerPhone} onChange={e => setCustomerPhone(e.target.value.replace(/\D/g,"").slice(0,11))} placeholder="79001234567" maxLength={11} /></div>
              <div className="space-y-2"><Label htmlFor="checkout-address">Адрес доставки</Label><Input id="checkout-address" maxLength={500} autoComplete="street-address" value={deliveryAddress} onChange={e => setDeliveryAddress(e.target.value)} placeholder="Город, улица, дом" /><p className="text-xs text-muted-foreground">Оставьте пустым для самовывоза.</p></div>
            </div>
            <p className="vk-checkout-note"><Info size={18} /> Укажите телефон из 10 или 11 цифр. Менеджер уточнит детали доставки.</p>
          </div>}

          {currentStep === "payment" && <div className="vk-checkout-section">
            <h3>Предпочтительный способ оплаты</h3>
            <p className="text-sm text-muted-foreground">Сейчас создаётся заказ. Списание средств на этом этапе не производится.</p>
            <RadioGroup value={paymentMethod} onValueChange={v => setPaymentMethod(v as PaymentMethod)} className="gap-2">
              {([{id:"card", title:"Банковская карта", description:"Visa, Mastercard, МИР", Icon:CreditCard},{id:"sbp",title:"СБП",description:"Система быстрых платежей",Icon:QrCode}] as const).map(({id,title,description,Icon}) =>
                <Label key={id} htmlFor={"checkout-method-"+id} className="vk-checkout-method" data-selected={paymentMethod === id}>
                  <RadioGroupItem value={id} id={"checkout-method-"+id} /><Icon size={22} />
                  <span><strong>{title}</strong><small>{description}</small></span>
                </Label>)}
            </RadioGroup>
            <h3>Согласия</h3>
            <div className="vk-checkout-consent"><Checkbox id="consent-personal-data" checked={consentPersonalData} onCheckedChange={v => setConsentPersonalData(v === true)} /><Label htmlFor="consent-personal-data">Я даю согласие на обработку персональных данных *</Label></div>
            <div className="vk-checkout-consent"><Checkbox id="consent-data-processing" checked={consentDataProcessing} onCheckedChange={v => setConsentDataProcessing(v === true)} /><Label htmlFor="consent-data-processing">Я принимаю <a href="/data-processing-policy" target="_blank" rel="noopener noreferrer">политику обработки данных</a> и <a href="/privacy-policy" target="_blank" rel="noopener noreferrer">политику конфиденциальности</a> *</Label></div>
            <div className="vk-checkout-consent"><Checkbox id="consent-public-offer" checked={consentPublicOffer} onCheckedChange={v => setConsentPublicOffer(v === true)} /><Label htmlFor="consent-public-offer">Я принимаю условия <a href="/public-offer" target="_blank" rel="noopener noreferrer">публичной оферты</a> *</Label></div>
          </div>}

          {currentStep === "confirm" && (paymentStatus === "success" ? <div className="vk-checkout-result">
              <CheckCircle2 size={44} className="text-primary" strokeWidth={1.5} />
              <h3>Заказ №{reservation?.id} оформлен</h3>
              <p>{reservation?.reservedUntil ? "Резерв до " + new Date(reservation.reservedUntil).toLocaleString("ru-RU") : ""}</p>
              <p className="text-muted-foreground">Менеджер свяжется с вами для подтверждения. Оплата пока не произведена.</p>
              <div className="flex flex-wrap gap-2"><Button onClick={onClose}>Закрыть</Button>{isLoggedIn && <Button variant="outline" onClick={() => window.location.href = "/profile"}>Мои заказы <ChevronRight /></Button>}</div>
            </div> : paymentStatus === "error" ? <div className="vk-checkout-result">
              <AlertCircle size={44} className="text-destructive" strokeWidth={1.5} /><h3>Не удалось оформить заказ</h3>
              <p className="text-muted-foreground">{isAuthError ? "Войдите в аккаунт или зарегистрируйтесь." : errorMessage || "Попробуйте ещё раз или свяжитесь с нами."}</p>
              <div className="flex flex-wrap gap-2">{isAuthError ? <Button onClick={() => {onClose(); window.location.href="/login";}}>Войти</Button> : <Button onClick={() => setPaymentStatus("idle")}>Попробовать снова</Button>}<Button variant="outline" onClick={onClose}>Закрыть</Button></div>
            </div> : <div className="vk-checkout-section">
              <h3>Проверьте данные заказа</h3>
              <dl className="vk-checkout-details">
                <div><dt>Оборудование</dt><dd>{product.name} · {quantity} шт.</dd></div>
                <div><dt>Получатель</dt><dd>{customerName}</dd></div>
                <div><dt>Почта</dt><dd>{customerEmail}</dd></div>
                <div><dt>Телефон</dt><dd>{customerPhone}</dd></div>
                <div><dt>Доставка</dt><dd>{deliveryAddress || "Самовывоз"}</dd></div>
                <div><dt>Способ оплаты</dt><dd>{paymentMethod === "card" ? "Банковская карта" : "СБП"}</dd></div>
              </dl>
              <p className="vk-checkout-note"><Info size={18} /> После подтверждения заказ будет создан и товар зарезервирован. Никакого списания сейчас нет.</p>
            </div>)}
        </div>

        {!complete && <footer className="vk-checkout-footer">
          <div className="vk-checkout-total" aria-live="polite">
            <div><span className="text-xs text-muted-foreground">{quantity} шт.{discount > 0 ? " · скидка " + discount + "%" : ""}</span><span className="font-medium">Итого</span></div>
            <strong>{formatPrice(finalAmount)}</strong>
          </div>
          <div className="vk-checkout-actions">
            <Button variant="outline" disabled={processing} onClick={currentStepIndex > 0 ? goToPrevStep : close}>{currentStepIndex > 0 ? <><ArrowLeft /> Назад</> : "Отмена"}</Button>
            <Button onClick={currentStep === "confirm" ? handlePayment : goToNextStep}
              disabled={processing || !canProceedToNext() || validatePromoCodeMutation.isPending}
              data-testid="checkout-next">
              {processing ? <><Loader2 className="animate-spin" /> Оформление…</> : currentStep === "confirm" ? "Подтвердить заказ" : <>{nextLabels[currentStepIndex]} <ArrowRight /></>}
            </Button>
          </div>
        </footer>}
      </DialogContent>
    </Dialog>
  );
}