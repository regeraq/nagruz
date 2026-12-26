import { Button } from "@/components/ui/button";

type Entry = {
  id: string; createdAt: string; name: string; email: string; phone: string;
  company: string; message: string; fileCount: number;
  mailStatus: string; mailAttempts: number; mailNextAt?: string;
};
const labels: Record<string, string> = {
  pending: "В очереди", sending: "Передаётся", accepted: "Передано провайдеру",
  retry: "Повторная отправка", failed: "Ошибка отправки", disabled: "Отправка отключена",
  legacy: "Нет данных",
};

export function ContactList({ contacts, page, hasMore, setPage, onOpen, onDelete, busy }: {
  contacts: Entry[]; page: number; hasMore: boolean; setPage: (page: number) => void;
  onOpen: (id: string) => void; onDelete: (id: string) => void; busy: boolean;
}) {
  return <>
    <ul className="divide-y">
      {contacts.map(entry => <li key={entry.id} className="grid gap-3 py-5 xl:grid-cols-[1fr_1fr_auto] items-center">
        <div className="min-w-0 break-words">
          <div className="text-sm text-muted-foreground">{new Date(entry.createdAt).toLocaleDateString("ru-RU")} · №{entry.id}</div>
          <div className="font-semibold">{entry.name}</div>
          <div className="text-sm">{entry.company}</div>
          <a className="text-sm text-primary block" href={`mailto:${entry.email}`}>{entry.email}</a>
          <a className="text-sm" href={`tel:${entry.phone}`}>{entry.phone}</a>
        </div>
        <div className="text-sm min-w-0">
          <p className="line-clamp-2 break-words">{entry.message}</p>
          <p className="text-muted-foreground my-1">Файлов — {entry.fileCount}</p>
          <p className={entry.mailStatus === "failed" ? "text-destructive" : "font-medium"}>{labels[entry.mailStatus] ?? "Нет данных"}</p>
          {!!entry.mailAttempts && <p className="text-muted-foreground">Попыток — {entry.mailAttempts}</p>}
          {entry.mailStatus === "retry" && entry.mailNextAt && <p>Повтор {new Date(entry.mailNextAt).toLocaleString("ru-RU")}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={() => onOpen(entry.id)}>Открыть</Button>
          <Button size="sm" variant="outline" className="text-destructive" onClick={() => onDelete(entry.id)}>Удалить</Button>
        </div>
      </li>)}
    </ul>
    {!contacts.length && <p className="py-4 text-muted-foreground">На этой странице нет заявок</p>}
    {(page > 1 || hasMore) && <div className="flex items-center justify-between border-t pt-4 gap-2">
      <Button variant="outline" disabled={page === 1} onClick={() => setPage(page-1)}>Назад</Button>
      <span>{page}</span>
      <Button variant="outline" disabled={!hasMore} onClick={() => setPage(page+1)}>Далее</Button>
    </div>}
  </>;
}
