import nodemailer from "nodemailer";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { contentError, contentUrl, initialLayout, readLayout } from "../shared/content-workspace";
import { createOrderRequestSchema } from "../shared/schema";

// This check only accepts a fresh, explicitly named local test database.
const url = new URL(process.env.VOLTKEEPER_TEST_DATABASE_URL ?? "about:blank");
assert.equal(url.hostname, "127.0.0.1");
assert.match(url.pathname, /^\/voltkeeper_test_[a-z0-9_]+$/);
process.env.DATABASE_URL = url.href;
process.env.EMAIL_PROVIDER = "noop";
process.env.OWNER_EMAIL = "owner@example.invalid";
process.env.NODE_ENV = "test";
const { db, pool } = await import("../server/db");
const { storage, ORDER_RESERVE_MINUTES } = await import("../server/storage");
const { analyticsPeriod, loadAnalytics } = await import("../server/services/analytics");
const { buildSmtpMessage } = await import("../server/services/email");
const { sendNextContactMail } = await import("../server/services/contactMail");

try {
  assert.equal((await pool.query("SELECT to_regclass('public.users') AS existing")).rows[0].existing, null);
  await migrate(db, { migrationsFolder: "migrations" });
  for (const days of [1, 7, 30, 90, 365]) {
    const report = await loadAnalytics({ days });
    assert.equal(report?.period.days, days);
    assert.equal(report?.stats.activityByDay.length, days);
    assert.equal(report?.stats.activityByDay.at(-1)?.date, report?.period.to);
  }
  assert.equal(analyticsPeriod({ from: "2024-02-28", to: "2024-03-01" }, "2024-03-10")?.days, 3);
  assert.equal(analyticsPeriod({ from: "2025-02-29" }, "2025-03-10"), null);
  assert.equal(analyticsPeriod({ days: 731 }, "2025-03-10"), null);
  const contact = { name: "Проверка", phone: "0000000000", email: "test@example.invalid", company: "", message: "Тестовая заявка" };
  const consent = { userId: null, consentText: "Согласие на тестовом стенде" };
  const { id } = await storage.createContactSubmission(contact, consent);
  await pool.query("UPDATE contact_submissions SET mail_next_at=now() WHERE id=$1", [id]);
  await Promise.all([sendNextContactMail(), sendNextContactMail()]);
  const { rows } = await pool.query("SELECT mail_status,mail_attempts FROM contact_submissions");
  assert.deepEqual(rows, [{ mail_status: "disabled", mail_attempts: 1 }]);
  await pool.query("INSERT INTO products(id,name,description,sku,specifications,price,stock) VALUES ('fixture','Тест','','T1','',100,3)");
  const request = {
    productId: "fixture", quantity: 2, paymentMethod: "Тест",
    customerEmail: contact.email, customerName: contact.name, customerPhone: contact.phone,
  };
  assert.equal(createOrderRequestSchema.parse(request).deliveryAddress, undefined);
  assert.ok(createOrderRequestSchema.safeParse({ ...request, deliveryAddress: "А".repeat(500) }).success);
  assert.ok(!createOrderRequestSchema.safeParse({ ...request, deliveryAddress: "А".repeat(501) }).success);
  const order = {
    ...createOrderRequestSchema.parse({ ...request, deliveryAddress: "  Тестовый адрес  " }),
    consent, userId: null,
  };
  // Two requests compete for three units. Only one reservation may succeed.
  const started = Date.now();
  const attempts = await Promise.all([storage.createOrder(order), storage.createOrder(order)]);
  const created = attempts.find(result => result.ok);
  assert.ok(created?.ok);
  assert.deepEqual(attempts.find(result => !result.ok), { ok: false, code: "OUT_OF_STOCK", available: 1 });
  assert.equal(created.order.finalAmount, "200.00");
  assert.equal(created.order.paymentStatus, "pending");
  assert.equal(created.order.deliveryAddress, "Тестовый адрес");
  const expires = created.order.reservedUntil.getTime();
  assert.ok(expires >= started + ORDER_RESERVE_MINUTES * 60_000);
  assert.ok(expires <= Date.now() + ORDER_RESERVE_MINUTES * 60_000);
  assert.equal(await storage.releaseExpiredOrders(), 0);
  assert.equal(created.product.stock, 1);
  await storage.updateOrderStatus(created.order.id, "cancelled");
  await storage.updateOrderStatus(created.order.id, "cancelled");
  assert.equal((await storage.getProduct("fixture")).stock, 3);
  // A consent write error must roll back both types of business transaction.
  const missingUser = { ...consent, userId: "missing-test-user" };
  await assert.rejects(storage.createContactSubmission(contact, missingUser), { code: "23503" });
  await assert.rejects(storage.createOrder({ ...order, consent: missingUser }), { code: "23503" });
  assert.equal((await storage.getProduct("fixture")).stock, 3);
  assert.equal((await pool.query("SELECT count(*)::int n FROM personal_data_consents")).rows[0].n, 2);
  assert.equal((await storage.getOrdersPage(1, "fixture")).total, 1);
  assert.equal((await storage.getOrdersPage(1, "fixture", "cancelled", true)).total, 1);
  assert.equal((await storage.getOrdersPage(1, "fixture", "pending")).total, 0);
  assert.equal((await storage.getOrdersPage(2, "")).orders.length, 0);
  assert.equal((await storage.getUsersPage(1, "")).total, 0);
  const ready = () => pool.query("UPDATE contact_submissions SET mail_next_at=now() WHERE id=$1", [id]);
  await ready();
  await sendNextContactMail(async () => ({ success: false }));
  assert.equal((await pool.query("SELECT mail_status FROM contact_submissions")).rows[0].mail_status, "retry");
  assert.equal(await sendNextContactMail(), false);
  await ready();
  // Build the real MIME envelope in memory. No SMTP connection is opened.
  const sink = nodemailer.createTransport({ streamTransport: true, buffer: true });
  const pdf = Buffer.from("%PDF-1.4\nfixture\n%%EOF");
  const encoded = pdf.toString("base64");
  await pool.query(`INSERT INTO commercial_proposal_files
    (proposal_id,file_name,mime_type,file_size,file_path)
    VALUES ($1,'fixture.pdf','application/pdf',$2,$3)`, [id, pdf.length, "data:application/pdf;base64," + encoded]);
  let captured = "";
  await sendNextContactMail(async (input) => {
    const result = await sink.sendMail(buildSmtpMessage({ ...input, from: "sender@example.invalid" }));
    captured = result.message.toString();
    return { success: true };
  });
  assert.match(captured, /^To: owner@example\.invalid\r?$/m);
  assert.match(captured, /^Reply-To: test@example\.invalid\r?$/m);
  assert.match(captured, /Content-Type: application\/pdf/i);
  assert.match(captured, /filename="?fixture\.pdf/i);
  assert.ok(captured.includes(encoded));
  console.log("OK · MIME, получатель, адрес ответа и байты PDF");
  assert.equal((await pool.query("SELECT mail_status FROM contact_submissions")).rows[0].mail_status, "accepted");
  const report = await loadAnalytics({ days: 1 });
  assert.equal(report?.stats.totalContacts, 1);
  assert.equal(report?.stats.totalOrders, 1);
  assert.equal(report?.stats.periodRevenue, 0);
  assert.equal(report?.stats.periodContacts, 1);
  const { rows: [owner] } = await pool.query("INSERT INTO users (email) VALUES ('viewer@example.invalid') RETURNING id");
  assert.equal((await storage.getUsersPage(1, "viewer", "user", true)).total, 1);
  assert.equal((await storage.getUsersPage(1, "viewer", "admin")).total, 0);
  const linked = await storage.createContactSubmission(
    { ...contact, userId: "ignored", productId: "fixture" },
    { ...consent, userId: owner.id },
  );
  assert.equal(linked.userId, owner.id);
  assert.equal(linked.productId, "fixture");
  await pool.query("DELETE FROM users WHERE id=$1", [owner.id]);
  assert.equal((await storage.getContactSubmission(linked.id))?.userId, null);
  await storage.deleteContactSubmission(linked.id);
  const { rows: [buyer] } = await pool.query("INSERT INTO users (email) VALUES ('buyer@example.invalid') RETURNING id");
  const purchase = {
    ...order, quantity: 3, userId: buyer.id, requestId: randomUUID(),
    consent: { ...consent, userId: buyer.id }, deliveryAddress: "Личный адрес тестового покупателя",
  };
  // The original request exhausts all stock. Its retry must still return the same order.
  const [privateOrder, retry] = await Promise.all([storage.createOrder(purchase), storage.createOrder(purchase)]);
  assert.ok(privateOrder.ok && retry.ok);
  assert.equal(privateOrder.order.id, retry.order.id);
  assert.equal([privateOrder, retry].filter(result => result.replayed).length, 1);
  const conflict = await storage.createOrder({ ...purchase, quantity: 1 });
  assert.ok(!conflict.ok && conflict.code === "REQUEST_CONFLICT");
  assert.equal((await storage.getUserOrders(buyer.id)).length, 1);
  assert.equal((await pool.query("SELECT count(*)::int n FROM personal_data_consents WHERE user_id = $1", [buyer.id])).rows[0].n, 1);
  assert.equal(privateOrder.order.deliveryAddress, "Личный адрес тестового покупателя");
  assert.equal((await storage.getUserOrders(buyer.id))[0]?.deliveryAddress, privateOrder.order.deliveryAddress);
  assert.equal((await storage.getUserOrders(owner.id)).length, 0);
  const history = await storage.getUserOrdersWithProducts(buyer.id);
  assert.equal(history.length, 1);
  assert.equal(history[0].product?.id, "fixture");
  assert.equal(history[0].order.deliveryAddress, purchase.deliveryAddress);
  assert.equal((await storage.getUserOrdersWithProducts(owner.id)).length, 0);
  assert.equal((await storage.getProduct("fixture")).stock, 0);
  // Keep the existing timestamp's time basis even if PostgreSQL uses a non-UTC timezone.
  await pool.query("UPDATE orders SET reserved_until = reserved_until - interval '1 day' WHERE id = $1", [privateOrder.order.id]);
  const releases = await Promise.all([storage.releaseExpiredOrders(), storage.releaseExpiredOrders()]);
  assert.deepEqual(releases.sort(), [0, 1]);
  assert.equal((await storage.getProduct("fixture")).stock, 3);
  assert.equal((await storage.getOrder(privateOrder.order.id)).paymentStatus, "cancelled");
  await storage.deleteUser(buyer.id);
  const anonymized = await storage.getOrder(privateOrder.order.id);
  assert.equal(anonymized.userId, null);
  assert.equal(anonymized.deliveryAddress, null);
  console.log("OK · адрес, параллельный резерв, повтор запроса, конфликт, истечение и обезличивание");
  const hidden = initialLayout.map(row => ({ ...row, visible: row.id !== "specifications" }));
  assert.equal(readLayout(JSON.stringify(hidden)), initialLayout);
  assert.ok(contentError({ home_layout: JSON.stringify(hidden) }, true));
  assert.equal(contentError({ home_layout: JSON.stringify([...initialLayout].reverse()) }, true), undefined);
  assert.equal(contentUrl("javascript:alert(1)"), "");
  assert.equal(contentUrl("/documentation"), "/documentation");
  console.log("OK · миграции, календарь, заявка, очередь без писем, резерв, отмена и откат");
} finally {
  await pool.end();
}
