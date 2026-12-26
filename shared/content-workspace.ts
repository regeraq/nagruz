import { parseFaqText } from "./content-catalog";

export const homeBlocks: Record<string, string> = {
  specifications: "Характеристики", gallery: "Фотографии", purpose: "Назначение",
  applications: "Применение", benefits: "Преимущества", delivery: "Комплектация",
  documentation: "Документация", about: "О компании",
};
export const initialLayout = Object.keys(homeBlocks).map(id => ({ id, visible: true }));

export function readLayout(value?: string) {
  if (!value) return initialLayout;
  try {
    const rows: typeof initialLayout = JSON.parse(value);
    if (Array.isArray(rows) && rows.length === initialLayout.length &&
      new Set(rows.map(row => row.id)).size === rows.length &&
      rows.every(row => Object.hasOwn(homeBlocks, row.id) && typeof row.visible === "boolean" &&
        (row.id !== "specifications" || row.visible))) return rows;
  } catch { /* Older content has no layout. */ }
  return initialLayout;
}

export function contentUrl(input: string) {
  const value = input.trim();
  if (!/^(?:\/(?!\/)|https:\/\/)/i.test(value) || /[\s\\]/.test(value)) return "";
  try {
    const url = new URL(value, "https://voltkeeper.ru");
    return url.protocol === "https:" && !url.username && !url.password ? value : "";
  } catch { return ""; }
}

export type ContentChanges = Record<string, string>;
export type ContentWorkspace = {
  published: ContentChanges;
  draft: ContentChanges;
  canUndo: boolean;
  version: string;
};

export function contentError(changes: ContentChanges, publish: boolean) {
  for (const [key, value] of Object.entries(changes)) {
    if (value.length > 200000) return "Сократите текст до 200 000 символов.";
    if (key === "home_layout" && value && readLayout(value) === initialLayout)
      return "Проверьте порядок секций.";
    if (["about_image","about_link"].includes(key) && value && !contentUrl(value))
      return "О компании — укажите путь с / или полную HTTPS-ссылку без пробелов.";
    if (publish && key === "faq_items" && value && parseFaqText(value, true).some(i => !i.question || !i.answer))
      return "Заполните все вопросы и ответы в FAQ.";
  }
}
