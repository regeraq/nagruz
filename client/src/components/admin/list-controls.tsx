import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";

export function useAdminPage(resource: "users" | "orders", enabled: boolean, search: string) {
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [term, setTerm] = useState("");
  useEffect(() => {
    const timeout = setTimeout(() => {
      setPage(1);
      setTerm(search.trim());
    }, 250);
    return () => clearTimeout(timeout);
  }, [search]);
  const path = "/api/admin/" + resource;
  const query = useQuery({
    queryKey: [path, page, term, status, sort],
    enabled,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ page: String(page), q: term, status, sort });
      const response = await fetch(path + "?" + params, { signal });
      if (!response.ok) throw new Error("Список недоступен");
      return response.json();
    },
  });
  const total = query.data?.total ?? 0;
  const controls = query.isError
    ? <p role="alert">Список недоступен. <Button variant="outline" onClick={() => query.refetch()}>Повторить</Button></p>
    : query.isLoading ? <p role="status">Загрузка…</p>
    : total === 0 && page === 1 ? <p>Нет записей</p>
    : total > 25 || page > 1 ? (
      <div className="flex items-center justify-between gap-2 mt-4">
        <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page-1)}>Назад</Button>
        <span className="text-sm">{page} / {Math.max(page, Math.ceil(total/25))}</span>
        <Button size="sm" variant="outline" disabled={page*25 >= total} onClick={() => setPage(page+1)}>Далее</Button>
      </div>
    ) : null;
  const filters = <ListFilter resource={resource} status={status} sort={sort}
    onStatus={value=>{setStatus(value); setPage(1)}} onSort={value=>{setSort(value); setPage(1)}} />;
  return { data: query.data, total, controls, filters, status, ready: query.isSuccess && term === search.trim() };
}

const choices = {
  users: {user:"Клиенты", admin:"Администраторы", superadmin:"Главные администраторы", moderator:"Модераторы"},
  orders: {pending:"Ожидают оплаты", paid:"Оплаченные", processing:"В обработке", shipped:"Отправленные", delivered:"Доставленные", cancelled:"Отменённые"},
  contacts: {pending:"В очереди", sending:"Отправляются", accepted:"Переданы провайдеру", retry:"Повтор", failed:"Ошибка отправки", disabled:"Отправка отключена", legacy:"Нет данных"},
  products: {available:"В наличии", empty:"Закончились", inactive:"Скрытые"},
};

export function ListFilter({resource,status,sort,onStatus,onSort}: {
  resource:keyof typeof choices; status:string; sort:string;
  onStatus:(value:string)=>void; onSort:(value:string)=>void;
}) {
  const title = { users:"Все роли", orders:"Все статусы", contacts:"Все статусы почты", products:"Все товары" }[resource];
  return <div className="vk-filter">
    <select aria-label={title} value={status} onChange={event=>onStatus(event.target.value)}>
      <option value="">{title}</option>
      {Object.entries(choices[resource]).map(([value,label])=><option key={value} value={value}>{label}</option>)}
    </select>
    <select aria-label="Сортировка" value={sort} onChange={event=>onSort(event.target.value)}>
      {resource==="products" ? <>
        <option value="name">По названию</option><option value="stock">Сначала малый остаток</option>
        <option value="price">Сначала дешевле</option>
      </> : <><option value="newest">Сначала новые</option><option value="oldest">Сначала старые</option></>}
    </select>
  </div>;
}
