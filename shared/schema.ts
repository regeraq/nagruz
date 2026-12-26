import { sql } from "drizzle-orm";
import { uniqueIndex, pgTable, text, varchar, timestamp, integer, decimal, boolean, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { relations } from "drizzle-orm";

export const MAX_CONTACT_BYTES = 10 * 1024 * 1024;
export const MAX_CONTACT_FILES = 20;

export const contactSubmissions = pgTable("contact_submissions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "set null" }),
  productId: varchar("product_id"),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  email: text("email").notNull(),
  company: text("company").notNull(),
  mailStatus: text("mail_status").notNull().default("legacy"),
  mailAttempts: integer("mail_attempts").notNull().default(0),
  mailNextAt: timestamp("mail_next_at", { withTimezone: true }),
  message: text("message").notNull(),
  fileName: text("file_name"),
  fileData: text("file_data"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertContactSubmissionSchema = createInsertSchema(contactSubmissions).omit({
  userId: true,
  productId: true,
  mailStatus: true,
  mailAttempts: true,
  mailNextAt: true,
  id: true,
  createdAt: true,
}).extend({
  name: z.string().min(2, "Имя должно содержать минимум 2 символа"),
  phone: z.string().min(10, "Введите корректный номер телефона"),
  email: z.string().email("Введите корректный email"),
  company: z.string().optional().transform(val => val || ""),
  message: z.string().min(10, "Сообщение должно содержать минимум 10 символов"),
  fileName: z.string().nullable().optional(), // Deprecated: use files array instead
  fileData: z.string().nullable().optional(), // Deprecated: use files array instead
  files: z.array(z.object({
    fileName: z.string().min(1, "Имя файла обязательно"),
    fileData: z.string().min(1, "Данные файла обязательны"),
    mimeType: z.string().min(1, "MIME-тип обязателен"),
    fileSize: z.number().int().min(1, "Размер файла должен быть больше 0"),
  })).optional(), // Array of files for multiple file upload
});

export type InsertContactSubmission = z.infer<typeof insertContactSubmissionSchema>;
export type ContactSubmission = typeof contactSubmissions.$inferSelect;

export const products = pgTable("products", {
  id: varchar("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  price: decimal("price", { precision: 10, scale: 2 }).notNull(),
  currency: text("currency").notNull().default("RUB"),
  sku: text("sku").notNull(),
  specifications: text("specifications").notNull(),
  stock: integer("stock").notNull().default(0),
  category: text("category"),
  imageUrl: text("image_url"),
  images: text("images"), // JSON-строка: массив URL/data:base64
  // JSON-строка: массив { title, description, icon? } — до 12 штук.
  // Отображается на home.tsx в блоке "Ключевые преимущества устройства".
  advantages: text("advantages"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * Одно преимущество товара.
 * `icon` — строковый идентификатор из фиксированного списка
 * PRODUCT_ADVANTAGE_ICONS (см. ниже); клиент маппит его в компонент
 * lucide-react. `null` / отсутствует — иконка не отображается.
 */
export interface ProductAdvantage {
  title: string;
  description: string;
  icon?: string | null;
}

/**
 * Белый список допустимых иконок для преимуществ.
 * Совпадает с маппингом в client/src/pages/home.tsx.
 * Добавляя сюда новые значения — не забудь обновить маппинг.
 */
export const PRODUCT_ADVANTAGE_ICONS = [
  "Gauge",
  "Cable",
  "Zap",
  "Cpu",
  "Shield",
  "Thermometer",
  "Wrench",
  "Battery",
  "Activity",
  "Settings",
  "CheckCircle2",
  "Award",
  "Sparkles",
  "Layers",
] as const;
export type ProductAdvantageIcon = (typeof PRODUCT_ADVANTAGE_ICONS)[number];

export const insertProductSchema = createInsertSchema(products).omit({
  createdAt: true,
});

export type InsertProduct = z.infer<typeof insertProductSchema>;
export type Product = typeof products.$inferSelect;

/**
 * SECURITY: строгая схема для POST /api/admin/products.
 * Валидирует абсолютно все поля, чтобы злоумышленник не мог передать
 * произвольный JSON (например, со сломанным price или images).
 */
export const adminCreateProductSchema = z.object({
  id: z.string()
    .min(2, "ID должен содержать минимум 2 символа")
    .max(64, "ID слишком длинный")
    .regex(/^[a-z0-9][a-z0-9-_]*$/i, "ID: латиница, цифры, дефис, подчёркивание"),
  name: z.string().min(2, "Название слишком короткое").max(200, "Название слишком длинное"),
  description: z.string().min(1, "Описание обязательно").max(5000, "Описание слишком длинное"),
  price: z.union([z.string(), z.number()])
    .transform(v => String(v))
    .refine(v => /^\d+(\.\d{1,2})?$/.test(v), "Цена должна быть числом с не более чем 2 знаками после запятой")
    .refine(v => Number(v) >= 0 && Number(v) < 1_000_000_000, "Цена вне диапазона"),
  currency: z.enum(["RUB", "USD", "EUR"]).default("RUB"),
  sku: z.string().min(1, "Артикул обязателен").max(100, "Артикул слишком длинный"),
  // До 200 КБ — с запасом для богатого JSON-формата specsGroups (табы/блоки).
  specifications: z.string().min(1, "Характеристики обязательны").max(200_000, "Слишком длинные характеристики"),
  stock: z.number().int().min(0, "Склад не может быть отрицательным").max(1_000_000, "Слишком большой склад"),
  category: z.string().max(100).optional().nullable(),
  // base64 data-URL или обычный URL. Лимит учитывает, что base64 раздувает
  // размер в ~1.33 раза (5 МБ файл ≈ 6.7 МБ текста), плюс data:...;base64,
  imageUrl: z.string().max(10_000_000).optional().nullable(),
  images: z.union([
    z.array(z.string().max(10_000_000)).max(30, "Максимум 30 изображений"),
    z.string().max(100_000_000), // уже JSON-сериализованная строка
  ]).optional().nullable(),
  // Преимущества товара. Принимаем либо массив объектов (из UI),
  // либо уже сериализованную JSON-строку (из импорта/копирования).
  advantages: z.union([
    z.array(z.object({
      title: z.string().trim().min(1, "Заголовок обязателен").max(120, "Заголовок слишком длинный"),
      description: z.string().trim().min(1, "Описание обязательно").max(600, "Описание слишком длинное"),
      icon: z.string().trim().max(40).optional().nullable(),
    })).max(12, "Максимум 12 преимуществ"),
    z.string().max(50_000), // уже JSON-строка
  ]).optional().nullable(),
  isActive: z.boolean().optional().default(true),
});
export type AdminCreateProductInput = z.infer<typeof adminCreateProductSchema>;

/**
 * SECURITY: все поля опциональные — это PATCH.
 * Но если поле пришло — оно должно быть валидным.
 */
export const adminUpdateProductSchema = adminCreateProductSchema.partial().omit({ id: true });
export type AdminUpdateProductInput = z.infer<typeof adminUpdateProductSchema>;

export const promoCodes = pgTable("promo_codes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  code: text("code").notNull().unique(),
  discountPercent: integer("discount_percent").notNull(),
  expiresAt: timestamp("expires_at"),
  isActive: integer("is_active").notNull().default(1),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertPromoCodeSchema = createInsertSchema(promoCodes).omit({
  id: true,
  createdAt: true,
});

export type InsertPromoCode = z.infer<typeof insertPromoCodeSchema>;
export type PromoCode = typeof promoCodes.$inferSelect;

export const orders = pgTable("orders", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "set null" }),
  productId: varchar("product_id").notNull(),
  quantity: integer("quantity").notNull(),
  totalAmount: decimal("total_amount", { precision: 10, scale: 2 }).notNull(),
  discountAmount: decimal("discount_amount", { precision: 10, scale: 2 }).default("0"),
  finalAmount: decimal("final_amount", { precision: 10, scale: 2 }).notNull(),
  promoCode: text("promo_code"),
  paymentMethod: text("payment_method").notNull(),
  paymentStatus: text("payment_status").notNull().default("pending"),
  customerName: text("customer_name"),
  customerEmail: text("customer_email"),
  customerPhone: text("customer_phone"),
  deliveryAddress: text("delivery_address"),
  requestId: varchar("request_id", {length:36}),
  paymentDetails: text("payment_details"),
  reservedUntil: timestamp("reserved_until"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, table => [uniqueIndex("orders_user_request_idx").on(table.userId, table.requestId)]);

export const insertOrderSchema = createInsertSchema(orders).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  quantity: z.number().min(1, "Минимальное количество - 1").max(99, "Максимальное количество - 99"),
  totalAmount: z.union([z.string(), z.number()]).transform(v => String(v)),
  discountAmount: z.union([z.string(), z.number()]).transform(v => String(v)),
  finalAmount: z.union([z.string(), z.number()]).transform(v => String(v)),
  customerName: z.string().min(2, "Имя должно содержать минимум 2 символа"),
  customerEmail: z.string().email("Введите корректный email"),
  customerPhone: z.string().min(5, "Введите корректный номер телефона"),
  paymentMethod: z.string().min(1, "Выберите способ оплаты"),
  userId: z.string().nullable().optional(),
});

export type InsertOrder = z.infer<typeof insertOrderSchema>;
export type Order = typeof orders.$inferSelect;

/**
 * Тело запроса на создание заказа.
 *
 * SECURITY: здесь намеренно нет сумм, скидки, статуса оплаты и срока резерва.
 * Всё это считает сервер по цене товара из БД (см. `storage.createOrder`).
 * `insertOrderSchema` для этой цели не годится: он выведен из таблицы и
 * пропускает служебные поля, поэтому клиент мог бы прислать свою цену
 * и статус «оплачено». Лишние поля в теле запроса zod просто отбрасывает.
 */
export const createOrderRequestSchema = z.object({
  requestId: z.string().uuid().optional(),
  productId: z.string().min(1, "Не указан товар"),
  quantity: z.number().int().min(1, "Минимальное количество - 1").max(99, "Максимальное количество - 99"),
  paymentMethod: z.string().min(1, "Выберите способ оплаты").max(100),
  promoCode: z.string().trim().max(64).nullable().optional(),
  customerName: z.string().trim().min(2, "Имя должно содержать минимум 2 символа").max(200),
  customerEmail: z.string().trim().email("Введите корректный email").max(254),
  customerPhone: z.string().min(5, "Введите корректный номер телефона").max(50),
  deliveryAddress: z.string().trim().max(500).nullable().optional(),
});

export type CreateOrderRequest = z.infer<typeof createOrderRequestSchema>;

/**
 * Допустимые статусы заказа. Раньше админка могла записать в это поле любую
 * строку, включая опечатку, и она уходила клиенту в уведомление.
 */
export const ORDER_STATUSES = [
  "pending",
  "paid",
  "processing",
  "shipped",
  "delivered",
  "completed",
  "cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === "string" && (ORDER_STATUSES as readonly string[]).includes(value);
}

export const PASSWORD_MIN_LENGTH = 8;

/**
 * Единые требования к паролю для регистрации, смены и восстановления.
 * Раньше регистрация не проверяла пароль вообще (проходил «1»), смена
 * требовала 8 символов, а создание админа — 12.
 *
 * Планка намеренно умеренная: буква + цифра + длина. Более жёсткие правила
 * заблокировали бы смену пароля уже существующим пользователям.
 *
 * @returns текст ошибки или null, если пароль подходит
 */
export function validatePasswordStrength(password: unknown): string | null {
  if (typeof password !== "string" || password.length < PASSWORD_MIN_LENGTH) {
    return `Пароль должен содержать минимум ${PASSWORD_MIN_LENGTH} символов`;
  }
  if (password.length > 128) {
    return "Пароль не должен быть длиннее 128 символов";
  }
  if (!/[a-zA-Zа-яА-ЯёЁ]/.test(password)) {
    return "Пароль должен содержать хотя бы одну букву";
  }
  if (!/\d/.test(password)) {
    return "Пароль должен содержать хотя бы одну цифру";
  }
  return null;
}

// User roles enum
export const userRoles = ["user", "moderator", "admin", "superadmin"] as const;
export type UserRole = typeof userRoles[number];

// Users table
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email", { length: 255 }).notNull().unique(),
  phone: varchar("phone", { length: 20 }),
  passwordHash: text("password_hash"),
  firstName: text("first_name"),
  lastName: text("last_name"),
  avatar: text("avatar"),
  role: varchar("role", { length: 20 }).notNull().default("user"),
  isEmailVerified: boolean("is_email_verified").notNull().default(false),
  isPhoneVerified: boolean("is_phone_verified").notNull().default(false),
  isBlocked: boolean("is_blocked").notNull().default(false),
  emailVerificationToken: text("email_verification_token"),
  phoneVerificationCode: text("phone_verification_code"),
  phoneVerificationExpires: timestamp("phone_verification_expires"),
  lastLoginAt: timestamp("last_login_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  passwordHash: true,
  emailVerificationToken: true,
  phoneVerificationCode: true,
  phoneVerificationExpires: true,
}).extend({
  email: z.string().email("Введите корректный email"),
  password: z.string().min(8, "Пароль должен содержать минимум 8 символов").optional(),
  role: z.enum(["user", "moderator", "admin", "superadmin"]).optional(),
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// OAuth providers table
export const oauthProviders = pgTable("oauth_providers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  provider: varchar("provider", { length: 50 }).notNull(), // 'google', 'apple', 'vk'
  providerId: text("provider_id").notNull(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  expiresAt: timestamp("expires_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertOAuthProviderSchema = createInsertSchema(oauthProviders).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertOAuthProvider = z.infer<typeof insertOAuthProviderSchema>;
export type OAuthProvider = typeof oauthProviders.$inferSelect;

// Sessions table (for JWT refresh tokens)
export const sessions = pgTable("sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  refreshToken: text("refresh_token").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertSessionSchema = createInsertSchema(sessions).omit({
  id: true,
  createdAt: true,
});

export type InsertSession = z.infer<typeof insertSessionSchema>;
export type Session = typeof sessions.$inferSelect;

// Login attempts (for brute force protection)
export const loginAttempts = pgTable("login_attempts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email", { length: 255 }).notNull(),
  ipAddress: text("ip_address"),
  success: boolean("success").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type LoginAttempt = typeof loginAttempts.$inferSelect;

// Favorites table
export const favorites = pgTable("favorites", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  productId: varchar("product_id").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertFavoriteSchema = createInsertSchema(favorites).omit({
  id: true,
  createdAt: true,
});

export type InsertFavorite = z.infer<typeof insertFavoriteSchema>;
export type Favorite = typeof favorites.$inferSelect;

// Notifications table
export const notifications = pgTable("notifications", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  message: text("message").notNull(),
  type: varchar("type", { length: 50 }).notNull().default("info"), // info, success, warning, error
  isRead: boolean("is_read").notNull().default(false),
  link: text("link"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertNotificationSchema = createInsertSchema(notifications).omit({
  id: true,
  createdAt: true,
  isRead: true,
});

export type InsertNotification = z.infer<typeof insertNotificationSchema>;
export type Notification = typeof notifications.$inferSelect;

// Content pages table
export const contentPages = pgTable("content_pages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  metaTitle: text("meta_title"),
  metaDescription: text("meta_description"),
  isPublished: boolean("is_published").notNull().default(false),
  authorId: varchar("author_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const insertContentPageSchema = createInsertSchema(contentPages).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertContentPage = z.infer<typeof insertContentPageSchema>;
export type ContentPage = typeof contentPages.$inferSelect;

// Site settings table
export const siteSettings = pgTable("site_settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  key: varchar("key", { length: 255 }).notNull().unique(),
  value: text("value"),
  type: varchar("type", { length: 50 }).notNull().default("string"), // string, number, boolean, json
  description: text("description"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  updatedBy: varchar("updated_by").references(() => users.id, { onDelete: "set null" }),
});

export const insertSiteSettingSchema = createInsertSchema(siteSettings).omit({
  id: true,
  updatedAt: true,
});

export type InsertSiteSetting = z.infer<typeof insertSiteSettingSchema>;
export type SiteSetting = typeof siteSettings.$inferSelect;

// Site content table (for dynamic content management)
export const siteContent = pgTable("site_content", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  key: varchar("key", { length: 255 }).notNull().unique(),
  value: text("value"),
  page: varchar("page", { length: 255 }),
  section: varchar("section", { length: 255 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type SiteContent = typeof siteContent.$inferSelect;

// Site contacts table (for managing site contacts)
export const siteContacts = pgTable("site_contacts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  type: varchar("type", { length: 50 }).notNull(), // phone, email, telegram, address, etc.
  value: text("value").notNull(),
  label: text("label"),
  order: integer("order").default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type SiteContact = typeof siteContacts.$inferSelect;

// Cookie settings table
export const cookieSettings = pgTable("cookie_settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  enabled: boolean("enabled").notNull().default(true),
  message: text("message"),
  acceptButtonText: text("accept_button_text"),
  declineButtonText: text("decline_button_text"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type CookieSetting = typeof cookieSettings.$inferSelect;

// Personal data consents table (152-ФЗ compliance)
export const personalDataConsents = pgTable("personal_data_consents", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }),
  consentType: varchar("consent_type", { length: 50 }).notNull(), // 'registration', 'marketing', 'analytics', 'third_party'
  isConsented: boolean("is_consented").notNull().default(false),
  consentText: text("consent_text").notNull(),
  ipAddress: varchar("ip_address", { length: 45 }),
  userAgent: text("user_agent"),
  consentedAt: timestamp("consented_at"),
  revokedAt: timestamp("revoked_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type PersonalDataConsent = typeof personalDataConsents.$inferSelect;

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  oauthProviders: many(oauthProviders),
  sessions: many(sessions),
  orders: many(orders),
  favorites: many(favorites),
  notifications: many(notifications),
}));

// Commercial proposal files table (for multiple files per proposal)
export const commercialProposalFiles = pgTable("commercial_proposal_files", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  proposalId: varchar("proposal_id").notNull().references(() => contactSubmissions.id, { onDelete: "cascade" }),
  userId: varchar("user_id").references(() => users.id, { onDelete: "set null" }),
  fileName: text("file_name").notNull(),
  mimeType: text("mime_type").notNull(),
  fileSize: integer("file_size").notNull(), // Size in bytes
  filePath: text("file_path").notNull(), // Path to file on disk or base64 data
  uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertCommercialProposalFileSchema = createInsertSchema(commercialProposalFiles).omit({
  id: true,
  createdAt: true,
  uploadedAt: true,
}).extend({
  fileName: z.string().min(1, "Имя файла обязательно"),
  mimeType: z.string().min(1, "MIME-тип обязателен"),
  fileSize: z.number().int().min(1, "Размер файла должен быть больше 0"),
  filePath: z.string().min(1, "Путь к файлу обязателен"),
});

export type InsertCommercialProposalFile = z.infer<typeof insertCommercialProposalFileSchema>;
export type CommercialProposalFile = typeof commercialProposalFiles.$inferSelect;

/**
 * Журнал действий администраторов.
 *
 * Таблица уже существовала в БД, но отсутствовала в схеме Drizzle. Из-за этого
 * `drizzle-kit push` считал её «лишней» и предлагал переименовать в новую
 * таблицу — то есть мог уничтожить журнал аудита. Описываем её явно.
 */
export const adminAuditLog = pgTable("admin_audit_log", {
  id: varchar("id", { length: 255 }).primaryKey().default(sql`gen_random_uuid()`),
  adminId: varchar("admin_id", { length: 255 }).notNull(),
  action: varchar("action", { length: 100 }).notNull(),
  entityType: varchar("entity_type", { length: 50 }).notNull(),
  entityId: varchar("entity_id", { length: 255 }),
  details: jsonb("details"),
  ipAddress: varchar("ip_address", { length: 45 }),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type AdminAuditLogEntry = typeof adminAuditLog.$inferSelect;

// Relations
export const productsRelations = relations(products, ({ many }) => ({
  orders: many(orders),
  favorites: many(favorites),
}));

export const contactSubmissionsRelations = relations(contactSubmissions, ({ many }) => ({
  files: many(commercialProposalFiles),
}));

export const commercialProposalFilesRelations = relations(commercialProposalFiles, ({ one }) => ({
  proposal: one(contactSubmissions, {
    fields: [commercialProposalFiles.proposalId],
    references: [contactSubmissions.id],
  }),
  user: one(users, {
    fields: [commercialProposalFiles.userId],
    references: [users.id],
  }),
}));
