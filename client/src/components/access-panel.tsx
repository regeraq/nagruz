import { forwardRef, useState, type ComponentProps, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { LoadStack } from "@/components/load-stack";

export function AccessPanel({ title, description, locked, children }: {
  title: string; description: string; locked?: boolean; children: ReactNode;
}) {
  return (
    <main className={locked ? "vk-login" : "vk-login vk-open-access"}>
      <div className="vk-cover" aria-hidden="true">
        {locked && <div className="vk-brand"><img src="/favicon-96.png" width="32" height="32" alt="" />VoltKeeper</div>}
        <div className="vk-exhibit"><LoadStack /></div>
        <p>Нагрузочные устройства<br />для генераторов и ИБП</p>
      </div>
      <section>
        <h1>{title}</h1>
        <p className="text-muted-foreground mb-8">{description}</p>
        {children}
      </section>
    </main>
  );
}

export const PasswordField = forwardRef<HTMLInputElement, ComponentProps<"input">>(
  ({ className, ...props }, ref) => {
    const [visible, setVisible] = useState(false);
    return (
      <div className="relative">
        <Input {...props} ref={ref} type={visible ? "text" : "password"} className={`${className ?? ""} pr-12`} />
        <button type="button" className="absolute right-0 inset-y-0 w-12 grid place-items-center text-muted-foreground hover:text-foreground"
          aria-label={visible ? "Скрыть пароль" : "Показать пароль"} aria-controls={props.id}
          onClick={() => setVisible(value => !value)}>
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    );
  },
);
PasswordField.displayName = "PasswordField";
