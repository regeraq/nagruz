import { createContext, useContext, useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  getContentFallback,
  interpolate,
  parseFaqText,
  parseLineList,
  parseStatLines,
  parseTitleDescLines,
} from "@shared/content-catalog";

import { contentUrl, readLayout, type ContentChanges } from "@shared/content-workspace";

export const ContentPreview = createContext<ContentChanges | null>(null);

type ContentRow = { key: string; value?: string | null };

export function useSiteContent() {
  const { data } = useQuery<{ success?: boolean; content?: ContentRow[] }>({
    queryKey: ["/api/content"],
    queryFn: async () => {
      const res = await fetch("/api/content");
      if (!res.ok) return { success: true, content: [] };
      return res.json();
    },
    staleTime: 60 * 1000,
  });

  const preview = useContext(ContentPreview);
  const map = useMemo(() => {
    const m = new Map<string, string>();
    for (const row of data?.content || []) {
      if (row?.key && row.value != null && String(row.value).trim() !== "") {
        m.set(row.key, String(row.value));
      }
    }
    if (preview) {
      m.clear();
      for (const [key, value] of Object.entries(preview)) if (value.trim()) m.set(key, value);
    }
    return m;
  }, [data, preview]);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number | undefined | null>) => {
      const raw = map.get(key) ?? getContentFallback(key);
      return vars ? interpolate(raw, vars) : raw;
    },
    [map],
  );

  const lines = useCallback((key: string) => parseLineList(t(key)), [t]);
  const pairs = useCallback((key: string) => parseTitleDescLines(t(key)), [t]);
  const stats = useCallback((key: string) => parseStatLines(t(key)), [t]);
  const faq = useCallback((key: string) => parseFaqText(t(key)), [t]);

  const sectionOrder = useMemo(() => [
    "hero", ...readLayout(map.get("home_layout")).filter(row => row.visible).map(row => row.id), "contact",
  ], [map]);
  const sectionVisible = useCallback((id: string) => sectionOrder.includes(id), [sectionOrder]);
  return { t, lines, pairs, stats, faq, map, sectionOrder, sectionVisible,
    aboutImage: contentUrl(t("about_image")), aboutLink: contentUrl(t("about_link")), preview: !!preview };
}
