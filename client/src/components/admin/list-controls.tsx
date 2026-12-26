import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";

export function useAdminPage(resource: "users" | "orders", enabled: boolean, search: string) {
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
    queryKey: [path, page, term],
    enabled,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ page: String(page), q: term });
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
  return { data: query.data, total, controls, ready: query.isSuccess && term === search.trim() };
}
