ALTER TABLE "orders" ADD COLUMN "request_id" varchar(36);
--> statement-breakpoint
CREATE UNIQUE INDEX "orders_user_request_idx" ON "orders" ("user_id", "request_id");
