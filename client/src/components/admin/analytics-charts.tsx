import { Area, Bar, CartesianGrid, ComposedChart, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";

const metrics = {
  registrations: { label: "Регистрации", color: "#3789ef" },
  logins: { label: "Входы", color: "#059c89" },
  revenue: { label: "Выручка, ₽", color: "#059c89" },
  orders: { label: "Заказы", color: "#3789ef" },
  contacts: { label: "Заявки", color: "#d68a19" },
};

type Metric = keyof typeof metrics;
export type ActivityDay = { date: string } & Record<Metric, number>;
const panels: { title: string; fields: Metric[] }[] = [
  { title: "Активность пользователей", fields: ["registrations", "logins"] },
  { title: "Выручка по дням", fields: ["revenue"] },
  { title: "Заказы и заявки по дням", fields: ["orders", "contacts"] },
];

const compact = new Intl.NumberFormat("ru-RU", { notation: "compact", maximumFractionDigits: 1 });

export default function AnalyticsCharts({ days }: { days: ActivityDay[] }) {
  const last = days[days.length - 1];
  if (!last) return null;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {panels.map(({ title, fields }) => (
        <Card key={title} className="min-w-0 p-4 lg:first:col-span-2">
          <h3 className="text-base font-semibold">{title}</h3>
          <div className="my-3 flex flex-wrap gap-x-5 gap-y-2 text-sm tabular-nums">
            {fields.map((key) => {
              const sum = days.reduce((total, day) => total + day[key], 0);
              return (
                <div key={key}>
                  <span className="mr-2 inline-block h-2 w-2" style={{ backgroundColor: metrics[key].color }} />
                  {metrics[key].label} <strong>{sum.toLocaleString("ru-RU", { maximumFractionDigits: 2 })}</strong>
                  {key === "revenue" && <div className="text-xs text-muted-foreground">По оплаченным заказам</div>}
                  {(key === "registrations" || key === "logins") && (
                    <div className="text-xs text-muted-foreground">
                      За последний день периода {last[key]} · В среднем {(sum / days.length).toLocaleString("ru-RU", { maximumFractionDigits: 1 })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <ChartContainer config={metrics} className="h-[240px] w-full">
            <ComposedChart data={days} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={24}
                tickFormatter={(date: string) => date.slice(5).split("-").reverse().join(".")} />
              <YAxis allowDecimals={false} width={56} tickLine={false} axisLine={false}
                tickFormatter={(value: number) => compact.format(value)} />
              <ChartTooltip content={<ChartTooltipContent labelFormatter={(date) => String(date).split("-").reverse().join(".")} />} />
              {fields.map((key) => key === "orders" || key === "contacts" ? (
                <Bar key={key} dataKey={key} fill={metrics[key].color} maxBarSize={40} isAnimationActive={false} />
              ) : (
                <Area key={key} dataKey={key} dot={days.length === 1} stroke={metrics[key].color}
                  fill={metrics[key].color} fillOpacity={0.1} strokeWidth={2} isAnimationActive={false} />
              ))}
            </ComposedChart>
          </ChartContainer>
        </Card>
      ))}
    </div>
  );
}
