import nodemailer from "nodemailer";
import assert from "node:assert/strict";
import { migrate } from "drizzle-orm/node-postgres/migrator";

// This check only accepts a fresh, explicitly named local test database.
const url = new URL(process.env.VOLTKEEPER_TEST_DATABASE_URL ?? "about:blank");
assert.equal(url.hostname, "127.0.0.1");
assert.match(url.pathname, /^\/voltkeeper_test_[a-z0-9_]+$/);
process.env.DATABASE_URL = url.href;
process.env.EMAIL_PROVIDER = "noop";
process.env.OWNER_EMAIL = "owner@example.invalid";
process.env.NODE_ENV = "test";
const { db, pool } = await import("../server/db");
const { storage } = await import("../server/storage");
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
  const order = { consent, userId: null, productId: "fixture", quantity: 2, paymentMethod: "Тест" };
  const created = await storage.createOrder(order);
  assert.ok(created.ok);
  assert.equal(created.order.finalAmount, "200.00");
  assert.equal(created.order.paymentStatus, "pending");
  assert.ok(created.order.reservedUntil);
  assert.equal(created.product.stock, 1);
  await storage.updateOrderStatus(created.order.id, "cancelled");
  assert.equal((await storage.getProduct("fixture")).stock, 3);
  // A consent write error must roll back both types of business transaction.
  const missingUser = { ...consent, userId: "missing-test-user" };
  await assert.rejects(storage.createContactSubmission(contact, missingUser), { code: "23503" });
  await assert.rejects(storage.createOrder({ ...order, consent: missingUser }), { code: "23503" });
  assert.equal((await storage.getProduct("fixture")).stock, 3);
  assert.equal((await pool.query("SELECT count(*)::int n FROM personal_data_consents")).rows[0].n, 2);
  assert.equal((await storage.getOrdersPage(1, "fixture")).total, 1);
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
  console.log("OK · миграции, календарь, заявка, очередь без писем, резерв, отмена и откат");
} finally {
  await pool.end();
}
