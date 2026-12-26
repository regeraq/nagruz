import { useQuery } from "@tanstack/react-query";
import type { Product } from "@shared/schema";

export function useCatalog() {
  return useQuery<Product[]>({
    queryKey: ["/api/products"],
    queryFn: async () => {
      const response = await fetch("/api/products", { credentials: "include" });
      if (!response.ok) throw new Error("Не удалось загрузить каталог");
      const data = await response.json();
      const products = Array.isArray(data) ? data : data.products ?? data.data;
      if (!Array.isArray(products)) throw new Error("Некорректный ответ каталога");
      return products.filter(p => p?.id && p.name && p.isActive !== false);
    },
    staleTime: 30_000,
  });
}
