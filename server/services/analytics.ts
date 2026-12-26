import { pool } from "../db";

const day = 86_400_000;
function calendarDate(value: unknown): number {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value ? ms : NaN;
}

// PostgreSQL timestamps are wall-clock values. Use the database calendar for today.
export function analyticsPeriod(query: Record<string, unknown>, today: string) {
  const end = calendarDate(query.to ?? today);
  const preset = Number(query.days ?? 30);
  const start = query.from == null ? end - (preset - 1) * day : calendarDate(query.from);
  const days = (end - start) / day + 1;
  if (!Number.isInteger(days) || days < 1 || days > 730) return null;
  return { from: new Date(start).toISOString().slice(0, 10), to: new Date(end).toISOString().slice(0, 10), days };
}

type Activity = { date: string; registrations: number; logins: number; orders: number; revenue: number; paid: number; contacts: number };

export async function loadAnalytics(query: Record<string, unknown>) {
  const today = await pool.query("SELECT to_char(current_date,'YYYY-MM-DD') AS today");
  const period = analyticsPeriod(query, today.rows[0].today);
  if (!period) return null;
  const range = [period.from, period.to];
  const paid = "payment_status IN ('paid','completed','delivered')";
  const [{rows: [totals]}, {rows: activityByDay}, {rows: topProducts}, {rows: recentOrders}] = await Promise.all([
    pool.query(`SELECT
      (SELECT count(*)::int FROM users) AS "totalUsers",
      (SELECT count(*)::int FROM contact_submissions) AS "totalContacts",
      (SELECT count(*)::int FROM products) AS "totalProducts",
      (SELECT count(*)::int FROM products WHERE is_active) AS "activeProducts",
      (SELECT count(*)::int FROM products WHERE stock<=0) AS "outOfStockProducts",
      (SELECT count(*)::int FROM promo_codes WHERE is_active=1 AND (expires_at IS NULL OR expires_at>now())) AS "activePromoCodes",
      count(*)::int AS "totalOrders", (count(*) FILTER (WHERE payment_status='pending'))::int AS "pendingOrders",
      (count(*) FILTER (WHERE ${paid}))::int AS "completedOrders",
      coalesce(sum(final_amount) FILTER (WHERE ${paid}),0)::float8 AS "totalRevenue" FROM orders`),
    pool.query<Activity>(`WITH dates AS (SELECT $1::date + i AS d FROM generate_series(0,$2::date-$1::date) i),
      registrations AS (SELECT created_at::date d, count(*)::int n FROM users
        WHERE created_at >= $1::date AND created_at < $2::date+1 GROUP BY 1),
      logins AS (SELECT created_at::date d, count(*)::int n FROM login_attempts
        WHERE success AND created_at >= $1::date AND created_at < $2::date+1 GROUP BY 1),
      sales AS (SELECT created_at::date d, count(*)::int n,
        (count(*) FILTER (WHERE ${paid}))::int paid, sum(final_amount) FILTER (WHERE ${paid}) amount
        FROM orders WHERE created_at >= $1::date AND created_at < $2::date+1 GROUP BY 1),
      contacts AS (SELECT created_at::date d, count(*)::int n FROM contact_submissions
        WHERE created_at >= $1::date AND created_at < $2::date+1 GROUP BY 1)
      SELECT to_char(d,'YYYY-MM-DD') date, coalesce(r.n,0) registrations, coalesce(l.n,0) logins,
        coalesce(s.n,0) orders, coalesce(s.paid,0) paid, coalesce(s.amount,0)::float8 revenue, coalesce(c.n,0) contacts
      FROM dates LEFT JOIN registrations r USING(d) LEFT JOIN logins l USING(d)
      LEFT JOIN sales s USING(d) LEFT JOIN contacts c USING(d) ORDER BY d`, range),
    pool.query(`SELECT o.product_id AS "productId", coalesce(p.name,o.product_id) AS name,
        sum(o.quantity)::int AS count, sum(o.final_amount)::float8 AS revenue
      FROM orders o LEFT JOIN products p ON p.id=o.product_id
      WHERE ${paid} AND o.created_at >= $1::date AND o.created_at < $2::date+1
      GROUP BY o.product_id,p.name ORDER BY revenue DESC, count DESC LIMIT 10`, range),
    pool.query(`SELECT id, customer_name AS "customerName", customer_email AS "customerEmail",
      product_id AS "productId", quantity, payment_status AS "paymentStatus", final_amount AS "finalAmount",
      total_amount AS "totalAmount", discount_amount AS "discountAmount", promo_code AS "promoCode",
      customer_phone AS "customerPhone", payment_method AS "paymentMethod", created_at AS "createdAt"
      FROM orders ORDER BY created_at DESC LIMIT 5`),
  ]);
  const sum = (field: Exclude<keyof Activity, "date">) => activityByDay.reduce((n, d) => n + d[field], 0);
  return { period, stats: {
    ...totals, recentOrders, activityByDay, topProducts, periodRevenue: Number(sum("revenue").toFixed(2)),
    periodOrders: sum("paid"), periodRegistrations: sum("registrations"),
    periodLogins: sum("logins"), periodContacts: sum("contacts"),
    userActivityByDay: activityByDay.map(({ date, registrations, logins }) => ({ date, registrations, logins })),
  }};
}
