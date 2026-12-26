import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { RotateCcw, Plus, Trash2, Search, ArrowUp, ArrowDown } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import {
  CONTENT_GROUPS,
  CONTENT_PAGES,
  SECTION_LABELS,
  getContentField, getContentFallback,
  getContentKind,
  parseFaqText,
  parseLineList,
  parseStatLines,
  parseTitleDescLines,
  serializeFaqText,
  serializeLineList,
  serializeStatLines,
  serializeTitleDescLines,
  type ContentField,
} from "@shared/content-catalog";

import { contentError, homeBlocks, readLayout, type ContentWorkspace } from "@shared/content-workspace";
import { Preview } from "./content-preview";

function fieldMatches(preset: ContentField, query: string, current: string): boolean {
  if (!query) return true;
  const hay = `${preset.label} ${preset.fallback} ${current} ${preset.hint || ""}`.toLowerCase();
  return hay.includes(query);
}

const endpoint = "/api/admin/content-workspace";

export function ContentManager() {
  const workspace = useQuery<ContentWorkspace>({
    queryKey: [endpoint],
    queryFn: async () => (await apiRequest("GET", endpoint)).json(),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  if (workspace.isError) return <Button onClick={() => workspace.refetch()}>Повторить загрузку редактора</Button>;
  if (!workspace.data) return <p role="status">Загружаем страницы…</p>;
  return <Editor initial={workspace.data} />;
}

function Editor({ initial }: { initial: ContentWorkspace }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [workspace, setWorkspace] = useState(initial);
  const [drafts, setDrafts] = useState(workspace.draft);
  const [pending, setPending] = useState(false);
  const [preview, setPreview] = useState(false);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Set<string>>(new Set());
  const [pageId, setPageId] = useState("home");
  const byKey = workspace.published;
  const customItems = Object.keys(byKey).filter(key => key !== "home_layout" && !getContentField(key)).map(key => ({ key }));
  const baseline = (key: string) => byKey[key] || getContentFallback(key);
  const currentValue = (key: string) => drafts[key] ?? baseline(key);
  const isDirty = (key: string) => Object.hasOwn(drafts, key);
  const isCustomized = (key: string) => Object.hasOwn(byKey, key);
  const dirty = JSON.stringify(drafts) !== JSON.stringify(workspace.draft);
  const count = Object.keys(drafts).length;
  const layout = readLayout(currentValue("home_layout"));

  // Keep the search result mounted while its matching text is being edited.
  function search(text: string) {
    setQuery(text);
    const term = text.trim().toLowerCase();
    const keys = new Set<string>();
    if (term) {
      for (const group of CONTENT_GROUPS) {
        for (const item of group.items) {
          if (fieldMatches(item, term, currentValue(item.key))) keys.add(item.key);
        }
      }
    }
    setMatches(keys);
  }

  useEffect(() => {
    if (!dirty) return;
    function leave(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    function navigate(event: MouseEvent) {
      const target = event.target as Element;
      if (target.closest('a, [data-tab-id]:not([data-tab-id="content"]), .vk-office-head button, .vk-header button:not([data-testid="button-theme-toggle"]), [role=menuitem]') &&
        !confirm("Выйти из редактора без сохранения правок?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", leave);
    document.addEventListener("click", navigate, true);
    return () => {
      window.removeEventListener("beforeunload", leave);
      document.removeEventListener("click", navigate, true);
    };
  }, [dirty]);

  function setDraft(key: string, value: string) {
    setDrafts(previous => {
      const next = { ...previous, [key]: value };
      if (value === baseline(key)) delete next[key];
      return next;
    });
  }

  function resetOne(key: string, label: string) {
    if (confirm("Вернуть стандартное значение поля «" + label + "» в черновике?")) setDraft(key, getContentFallback(key));
  }

  async function save(action: "publish" | "draft" | "undo") {
    const error = contentError(drafts, action === "publish");
    if (action !== "undo" && error) return toast({title:error, variant:"destructive"});
    if (action === "publish" && !confirm("Опубликовать изменения всех страниц? Полей: " + count)) return;
    if (action === "undo" && !confirm("Отменить последнюю публикацию? Текущий черновик будет очищен.")) return;
    setPending(true);
    try {
      const response = await apiRequest("PUT", endpoint, {action, version: workspace.version, changes: drafts});
      const next: ContentWorkspace = await response.json();
      setWorkspace(next);
      setDrafts(next.draft);
      queryClient.setQueryData([endpoint], next);
      if (action !== "draft") {
        queryClient.invalidateQueries({queryKey:["/api/content"]});
        queryClient.invalidateQueries({queryKey:["/api/admin/content"]});
      }
      toast({title: action === "draft" ? "Черновик сохранён" : action === "undo" ? "Предыдущая версия восстановлена" : "Изменения опубликованы"});
    } catch (error) {
      toast({title:"Не удалось сохранить", description: error instanceof Error ? error.message : "Повторите попытку", variant:"destructive"});
    } finally { setPending(false); }
  }

  const q = query.trim().toLowerCase();
  const activePage = CONTENT_PAGES.find((p) => p.id === pageId) || CONTENT_PAGES[0];

  const visiblePages = useMemo(() => {
    const pages = q ? CONTENT_PAGES : [activePage];
    return pages
      .map((page) => {
        const groups = CONTENT_GROUPS.filter((g) => page.groupIds.includes(g.id))
          .map((g) => ({
            ...g,
            items: g.items.filter((item) => !q || matches.has(item.key)),
          }))
          .filter((g) => g.items.length > 0);
        return { page, groups };
      })
      .filter((entry) => entry.groups.length > 0);
  }, [activePage, q, matches]);

  const previewPage = visiblePages.find(entry => entry.page.id === pageId)?.page
    ?? visiblePages[0]?.page ?? activePage;

  return (
    <fieldset disabled={pending} className="vk-cms">
      <div className="vk-cms-head">
        <div>
          <div className="vk-caption">Управление содержимым</div>
          <h3>Страницы сайта</h3>
          <p>Выберите страницу, откройте нужную секцию и измените поля. Черновики не видны посетителям.</p>
        </div>
        <Button type="button" variant="outline" onClick={() => setPreview(true)}>Предпросмотр</Button>
      </div>
      {preview && <Preview page={previewPage.id} content={{ ...byKey, ...drafts }} close={() => setPreview(false)} />}

      <div className="vk-cms-tools">
        <div className="min-w-0 space-y-2">
          <label htmlFor="vk-cms-page" className="text-sm font-medium">Страница</label>
          <select id="vk-cms-page" value={pageId} onChange={event => {setPageId(event.target.value); setQuery("");}}>
            {CONTENT_PAGES.map(page => <option key={page.id} value={page.id}>{page.label}</option>)}
          </select>
          <p className="text-xs text-muted-foreground">{activePage.description}</p>
        </div>
        <div className="min-w-0 space-y-2">
          <label htmlFor="vk-cms-search" className="text-sm font-medium">Найти текст на всём сайте</label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input id="vk-cms-search" value={query} onChange={e => search(e.target.value)} placeholder="Например, характеристики" className="pl-9 h-11" />
          </div>
          {q && <div className="flex items-center justify-between gap-2 text-sm"><span role="status">Найдено: {matches.size}</span><Button variant="ghost" size="sm" onClick={() => setQuery("")}>Очистить</Button></div>}
        </div>
      </div>

      <div className="vk-cms-actions">
        <div className="vk-cms-status" role="status"><span data-dirty={dirty}>{dirty ? "Есть несохранённые правки" : count ? "Черновик сохранён" : "Опубликованная версия"}</span><small>{count ? "Полей в черновике: " + count : "Изменения не внесены"}</small></div>
        <div className="vk-cms-actionbuttons">
          {workspace.canUndo && <Button size="sm" variant="outline" onClick={() => save("undo")}><RotateCcw /> Откатить</Button>}
          <Button size="sm" variant="outline" disabled={!dirty} onClick={() => save("draft")}>Сохранить черновик</Button>
          <Button size="sm" disabled={!count} onClick={() => save("publish")}>Опубликовать</Button>
        </div>
      </div>

      <div className="vk-cms-content">
        {!q && <div className="vk-cms-pagehead"><h3>{activePage.label}</h3><span>{count ? "В черновике: " + count : "Нет изменений"}</span></div>}
          {!q && pageId === "home" && <details className="vk-cms-section">
            <summary><span>Порядок и видимость секций</span><small>{layout.filter(row => row.visible).length} из {layout.length}</small></summary>
            <p className="text-sm text-muted-foreground my-3">Выбор модели открывает страницу, заявка завершает её. Характеристики всегда доступны.</p>
            {layout.map((row,index) => {
              function move(direction: number) {
                const next = [...layout];
                next.splice(index, 1);
                next.splice(index + direction, 0, row);
                setDraft("home_layout", JSON.stringify(next));
              }
              return <div key={row.id} className="vk-cms-layoutrow">
                <label className="flex items-center gap-2 text-sm flex-1">
                  <input type="checkbox" className="size-5 shrink-0" checked={row.visible} disabled={row.id === "specifications"}
                    onChange={() => setDraft("home_layout", JSON.stringify(layout.map(item => item === row ? {...row, visible: !row.visible} : item)))} />
                  {homeBlocks[row.id]}
                </label>
                <Button size="icon" variant="outline" aria-label={homeBlocks[row.id] + " выше"} disabled={!index} onClick={() => move(-1)}><ArrowUp /></Button>
                <Button size="icon" variant="outline" aria-label={homeBlocks[row.id] + " ниже"} disabled={index === layout.length - 1} onClick={() => move(1)}><ArrowDown /></Button>
              </div>;
            })}
            <Button variant="ghost" size="sm" onClick={() => setDraft("home_layout", "")}>Стандартный порядок</Button>
          </details>}
          {visiblePages.length === 0 && (
            <p className="text-sm text-muted-foreground">Ничего не нашли. Попробуйте другие слова с сайта.</p>
          )}

          {visiblePages.map(({ page, groups }) => (
            <div key={page.id} className="vk-cms-groups" onFocusCapture={() => { if (q) setPageId(page.id); }}>
              {q && <h3 className="text-lg font-semibold">{page.label}</h3>}
              {groups.map((group) => {
                const bySection = new Map<string, ContentField[]>();
                for (const item of group.items) {
                  const sid = item.section || group.id;
                  const list = bySection.get(sid) || [];
                  list.push(item);
                  bySection.set(sid, list);
                }
                return Array.from(bySection.entries()).map(([sid, fields]) => (
                  <details key={`${page.id}-${group.id}-${sid}`} open={q ? true : undefined} className="vk-cms-section">
                    <summary><span>{SECTION_LABELS[sid] || group.label}</span><small>{fields.length} полей{fields.some(field => isDirty(field.key)) ? " · изменено" : ""}</small></summary>
                    {fields.map((preset) => (
                      <FieldEditor
                        key={preset.key}
                        preset={preset}
                        value={currentValue(preset.key)}
                        dirty={isDirty(preset.key)}
                        customized={isCustomized(preset.key)}
                        onChange={(value) => setDraft(preset.key, value)}
                        onReset={() => resetOne(preset.key, preset.label)}
                      />
                    ))}
                  </details>
                ));
              })}
            </div>
          ))}

          {customItems.length > 0 && pageId === "nav" && !q && (
            <section className="space-y-3">
              <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Прочие записи</h4>
              {customItems.map((it) => (
                <FieldEditor
                  key={it.key}
                  preset={{ key: it.key, label: it.key, fallback: "" }}
                  value={currentValue(it.key)}
                  dirty={isDirty(it.key)}
                  customized
                        onChange={(value) => setDraft(it.key, value)}
                        onReset={() => resetOne(it.key, it.key)}
                />
              ))}
            </section>
          )}
      </div>
    </fieldset>
  );
}

function FieldEditor({
  preset,
  value,
  dirty,
  customized,
  onChange,
  onReset,
}: {
  preset: ContentField;
  value: string;
  dirty: boolean;
  customized: boolean;
  onChange: (value: string) => void;
  onReset: () => void;
}) {
  const kind = getContentKind(preset.key);
  return (
    <div className="vk-cms-field" data-dirty={dirty}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-medium text-sm break-words">{preset.label}{dirty && <span className="vk-cms-dirty">Изменено</span>}</div>
          {preset.hint && kind === "text" && (
            <p className="text-xs text-muted-foreground mt-0.5">{preset.hint.replace(/Формат:.*/i, "").trim()}</p>
          )}
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {(customized || dirty) && (
            <Button type="button" size="sm" variant="ghost" onClick={onReset} title="Вернуть исходный текст">
              <RotateCcw className="w-3.5 h-3.5 mr-1" />
              Сбросить
            </Button>
          )}
        </div>
      </div>

      {kind === "list" && (
        <ListEditor value={value} onChange={onChange} placeholder="Новый пункт" />
      )}
      {kind === "cards" && (
        <CardsEditor value={value} onChange={onChange} />
      )}
      {(kind === "stats" || kind === "stats3") && (
        <StatsEditor value={value} withDescription={kind === "stats3"} onChange={onChange} />
      )}
      {kind === "faq" && (
        <FaqEditor value={value} onChange={onChange} />
      )}
      {kind === "text" && (
        preset.multiline ? (
          <Textarea
            aria-label={preset.label}
            value={value}
            placeholder={preset.fallback || "Текст на сайте"}
            rows={preset.rows || 4}
            onChange={(e) => onChange(e.target.value)}
          />
        ) : (
          <Input
            aria-label={preset.label}
            value={value}
            placeholder={preset.fallback || ""}
            onChange={(e) => onChange(e.target.value)}
          />
        )
      )}
    </div>
  );
}

// Keep spaces and partially typed rows while the catalogue serializes trimmed values.
function useRows<T>(value: string, parse: (text: string, keepEmpty: boolean) => T[], serialize: (rows:T[]) => string, onChange: (text: string) => void) {
  const [local, setLocal] = useState<{ text: string; rows: T[] }>();
  const rows = local?.text === value ? local.rows : parse(value, true);
  function update(rows: T[]) {
    const text = serialize(rows);
    setLocal({ text, rows });
    onChange(text);
  }
  return { rows, update };
}

function ListEditor({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  const { rows, update } = useRows(value, parseLineList, serializeLineList, onChange);
  return (
    <div className="space-y-2">
      {rows.map((row, i) => (
        <div key={i} className="flex gap-2">
          <Input
            value={row}
            placeholder={placeholder}
            onChange={(e) => {
              const next = [...rows];
              next[i] = e.target.value;
              update(next);
            }}
          />
          <Button
            type="button"
            size="icon"
            variant="outline"
            onClick={() => {
              const next = rows.filter((_, idx) => idx !== i);
              update(next.length ? next : [""]);
            }}
            title="Убрать пункт"
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      ))}
      <Button type="button" size="sm" variant="outline" onClick={() => update([...rows, ""])}>
        <Plus className="w-4 h-4 mr-1" />
        Добавить пункт
      </Button>
    </div>
  );
}

function CardsEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { rows, update } = useRows(value, parseTitleDescLines, serializeTitleDescLines, onChange);
  return (
    <div className="space-y-3">
      {rows.map((row, i) => (
        <div key={i} className="rounded-lg border p-3 space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-xs text-muted-foreground">Карточка {i + 1}</span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                const next = rows.filter((_, idx) => idx !== i);
                update(next.length ? next : [{ title: "", description: "" }]);
              }}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1" />
              Убрать
            </Button>
          </div>
          <Input
            value={row.title}
            placeholder="Заголовок"
            onChange={(e) => {
              const next = [...rows];
              next[i] = { ...row, title: e.target.value };
              update(next);
            }}
          />
          <Textarea
            value={row.description}
            placeholder="Короткое описание"
            rows={2}
            onChange={(e) => {
              const next = [...rows];
              next[i] = { ...row, description: e.target.value.replace(/\r?\n/g, " ") };
              update(next);
            }}
          />
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => update([...rows, { title: "", description: "" }])}
      >
        <Plus className="w-4 h-4 mr-1" />
        Добавить карточку
      </Button>
    </div>
  );
}

function StatsEditor({
  value,
  withDescription,
  onChange,
}: {
  value: string;
  withDescription: boolean;
  onChange: (value: string) => void;
}) {
  const { rows, update } = useRows(value, parseStatLines, rows => serializeStatLines(rows, withDescription), onChange);
  return (
    <div className="space-y-3">
      {rows.map((row, i) => (
        <div key={i} className="rounded-lg border p-3 space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-xs text-muted-foreground">Цифра {i + 1}</span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                const next = rows.filter((_, idx) => idx !== i);
                update(next.length ? next : [{ value: "", label: "", description: "" }]);
              }}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1" />
              Убрать
            </Button>
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            <Input
              value={row.value}
              placeholder="15+"
              onChange={(e) => {
                const next = [...rows];
                next[i] = { ...row, value: e.target.value };
                update(next);
              }}
            />
            <Input
              value={row.label}
              placeholder="Лет опыта"
              onChange={(e) => {
                const next = [...rows];
                next[i] = { ...row, label: e.target.value };
                update(next);
              }}
            />
          </div>
          {withDescription && (
            <Input
              value={row.description || ""}
              placeholder="Короткое пояснение"
              onChange={(e) => {
                const next = [...rows];
                next[i] = { ...row, description: e.target.value.replace(/\r?\n/g, " ") };
                update(next);
              }}
            />
          )}
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => update([...rows, { value: "", label: "", description: "" }])}
      >
        <Plus className="w-4 h-4 mr-1" />
        Добавить цифру
      </Button>
    </div>
  );
}

function FaqEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { rows, update } = useRows(value, parseFaqText, serializeFaqText, onChange);
  return (
    <div className="space-y-3">
      {rows.map((row, i) => (
        <div key={i} className="rounded-lg border p-3 space-y-2">
          <div className="flex justify-between items-center gap-2">
            <Input
              value={row.category}
              placeholder="Раздел, например «Покупка»"
              onChange={(e) => {
                const next = [...rows];
                next[i] = { ...row, category: e.target.value };
                update(next);
              }}
            />
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                const next = rows.filter((_, idx) => idx !== i);
                update(next.length ? next : [{ category: "Общие вопросы", question: "", answer: "" }]);
              }}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1" />
              Убрать
            </Button>
          </div>
          <Input
            value={row.question}
            placeholder="Вопрос"
            onChange={(e) => {
              const next = [...rows];
              next[i] = { ...row, question: e.target.value };
              update(next);
            }}
          />
          <Textarea
            value={row.answer}
            placeholder="Ответ"
            rows={3}
            onChange={(e) => {
              const next = [...rows];
              next[i] = { ...row, answer: e.target.value.replace(/\r?\n/g, " ") };
              update(next);
            }}
          />
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() =>
          update([...rows, { category: rows[rows.length - 1]?.category || "Общие вопросы", question: "", answer: "" }])
        }
      >
        <Plus className="w-4 h-4 mr-1" />
        Добавить вопрос
      </Button>
    </div>
  );
}
