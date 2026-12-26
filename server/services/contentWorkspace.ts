import { createHash } from "node:crypto";
import type { Express, RequestHandler } from "express";
import { z } from "zod";
import { getContentField } from "@shared/content-catalog";
import { contentError, type ContentChanges } from "@shared/content-workspace";
import { pool } from "../db";
import { requireAdmin } from "../middleware/admin";

const schema = z.object({
  action: z.enum(["draft", "publish", "undo"]),
  version: z.string().length(64),
  changes: z.record(z.string().regex(/^[a-z0-9_]+$/i).max(255), z.string().max(200000)),
});

type State = { draft: ContentChanges; previous?: Record<string, string | null> };

// Keep unpublished text and the last inverse patch outside the public content table.
export function registerContentWorkspace(app: Express) {
  const path = "/api/admin/content-workspace";
  const handle: RequestHandler = async (req, res) => {
    const client = await pool.connect().catch(() => null);
    if (!client) return res.status(503).json({ message: "База данных недоступна" });
    try {
      await client.query("BEGIN");
      const write = req.method === "PUT";
      if (write) await client.query("LOCK TABLE site_content IN SHARE ROW EXCLUSIVE MODE");
      else await client.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
      const { rows } = await client.query("SELECT key, value FROM site_content ORDER BY key");
      const published: ContentChanges = Object.fromEntries(rows.map(row => [row.key, row.value ?? ""]));
      const saved = await client.query("SELECT value FROM site_settings WHERE key = 'cms_workspace'");
      const state: State = JSON.parse(saved.rows[0]?.value || '{"draft":{}}');
      const snapshot = () => ({
        published, draft: state.draft, canUndo: !!state.previous,
        version: createHash("sha256").update(JSON.stringify([Object.entries(published).sort(),state])).digest("hex"),
      });
      if (write) {
        const input = schema.safeParse(req.body);
        const reject = async (message: string, status = 400) => {
          await client.query("ROLLBACK");
          return res.status(status).json({ message });
        };
        if (!input.success) return await reject("Проверьте поля редактора.");
        const { action, version, changes } = input.data;
        if (version !== snapshot().version) return await reject("Другой редактор изменил страницу. Скопируйте свои правки и обновите страницу.", 409);
        if (Object.keys(changes).some(k => k !== "home_layout" && !getContentField(k) && !Object.hasOwn(published,k)))
          return await reject("Неизвестное поле.");
        const error = contentError(changes, action === "publish");
        if (error) return await reject(error);
        if (action === "draft") {
          state.draft = changes;
        } else {
          const patch = action === "undo" ? state.previous : changes;
          if (!patch || !Object.keys(patch).length) return await reject("Нет изменений.");
          const inverse: Record<string, string | null> = {};
          for (const [key,value] of Object.entries(patch)) {
            inverse[key] = Object.hasOwn(published,key) ? published[key] : null;
            if (value === null) {
              await client.query("DELETE FROM site_content WHERE key=$1",[key]);
              delete published[key];
            } else {
              await client.query(
                "INSERT INTO site_content(key,value,section) VALUES ($1,$2,$3) ON CONFLICT (key) DO UPDATE SET value=excluded.value,updated_at=now()",
                [key,value,getContentField(key)?.section ?? null]);
              published[key] = value;
            }
          }
          state.previous = inverse;
          state.draft = {};
        }
        await client.query(
          "INSERT INTO site_settings(key,value) VALUES ('cms_workspace',$1) ON CONFLICT (key) DO UPDATE SET value=excluded.value,updated_at=now()",
          [JSON.stringify(state)]);
      }
      await client.query("COMMIT");
      res.set("Cache-Control", "no-store").json(snapshot());
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      res.status(500).json({ message: "Операция с редактором не выполнена." });
    } finally {
      client.release();
    }
  };
  app.get(path, requireAdmin, handle);
  app.put(path, requireAdmin, handle);
}
