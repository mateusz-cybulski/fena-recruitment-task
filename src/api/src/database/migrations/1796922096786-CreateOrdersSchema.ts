import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateOrdersSchema1796922096786 implements MigrationInterface {
  name = 'CreateOrdersSchema1796922096786';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "product_price" ("product_id" uuid NOT NULL, "currency" character varying(3) NOT NULL, "net_amount_minor" integer NOT NULL, CONSTRAINT "product_price_amount" CHECK ("net_amount_minor" >= 0), CONSTRAINT "product_price_currency" CHECK ("currency" IN ('GBP', 'EUR')), CONSTRAINT "PK_1641836e6fbbd7dbb8ff2e74d59" PRIMARY KEY ("product_id", "currency"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "product" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "name" character varying(200) NOT NULL, "short_description" character varying(500) NOT NULL, "in_stock" integer NOT NULL, "allow_selling_when_out_of_stock" boolean NOT NULL DEFAULT false, "category" character varying(50), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "product_category" CHECK ("category" IS NULL OR "category" IN ('furniture', 'electronics')), CONSTRAINT "PK_bebc9158e480b949565b4dc7a82" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "discount_coupon" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "customer_id" uuid NOT NULL, "code" character varying(50) NOT NULL, "expired" boolean NOT NULL DEFAULT false, "discount_percentage" integer NOT NULL, "category" character varying(50), "reserved_by_order_id" uuid, "redeemed_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "discount_coupon_customer_code" UNIQUE ("customer_id", "code"), CONSTRAINT "discount_coupon_redeemed_by_order" CHECK ("redeemed_at" IS NULL OR "reserved_by_order_id" IS NOT NULL), CONSTRAINT "discount_coupon_category" CHECK ("category" IS NULL OR "category" IN ('furniture', 'electronics')), CONSTRAINT "discount_coupon_percentage" CHECK ("discount_percentage" BETWEEN 1 AND 100), CONSTRAINT "discount_coupon_code_normalized" CHECK ("code" = upper(btrim("code"))), CONSTRAINT "PK_6e7a1628ce1cc920c9673fd21c8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "customer" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "name" character varying(200) NOT NULL, "email" character varying(320) NOT NULL, "delivery_country" character varying(2) NOT NULL, "order_currency" character varying(3) NOT NULL, "completed_orders_count" integer NOT NULL DEFAULT '0', "abandoned_orders_count" integer NOT NULL DEFAULT '0', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_fdb2f3ad8115da4c7718109a6eb" UNIQUE ("email"), CONSTRAINT "customer_order_counts" CHECK ("completed_orders_count" >= 0 AND "abandoned_orders_count" >= 0), CONSTRAINT "customer_order_currency" CHECK ("order_currency" IN ('GBP', 'EUR')), CONSTRAINT "customer_delivery_country" CHECK ("delivery_country" IN ('GB', 'IE')), CONSTRAINT "customer_email_normalized" CHECK ("email" = lower(btrim("email"))), CONSTRAINT "PK_a7a13f4cacb744524e44dfdad32" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE TABLE "order_line" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "order_id" uuid NOT NULL, "product_id" uuid NOT NULL, "product_name" character varying(200) NOT NULL, "product_category" character varying(50), "quantity" integer NOT NULL, "unit_net_price_minor" integer NOT NULL, "net_amount_minor" integer NOT NULL, "discount_amount_minor" integer NOT NULL, CONSTRAINT "order_line_order_product" UNIQUE ("order_id", "product_id"), CONSTRAINT "order_line_product_category" CHECK ("product_category" IS NULL OR "product_category" IN ('furniture', 'electronics')), CONSTRAINT "order_line_amounts" CHECK ("unit_net_price_minor" >= 0 AND "net_amount_minor" = "unit_net_price_minor" * "quantity"
    AND "discount_amount_minor" BETWEEN 0 AND "net_amount_minor"), CONSTRAINT "order_line_quantity" CHECK ("quantity" > 0), CONSTRAINT "PK_01a7c973d9f30479647e44f9892" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE TABLE "order" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "number" SERIAL NOT NULL, "customer_id" uuid NOT NULL, "idempotency_key" character varying(200) NOT NULL, "idempotency_request_hash" character(64) NOT NULL, "status" character varying(30) NOT NULL DEFAULT 'awaiting_payment', "payment_status" character varying(30) NOT NULL DEFAULT 'pending', "customer_name" character varying(200) NOT NULL, "customer_email" character varying(320) NOT NULL, "delivery_country" character varying(2) NOT NULL, "currency" character varying(3) NOT NULL, "vat_rate_basis_points" integer NOT NULL, "discount_coupon_id" uuid, "coupon_code" character varying(50), "coupon_discount_percentage" integer, "coupon_category" character varying(50), "net_total_minor" integer NOT NULL, "discount_total_minor" integer NOT NULL, "vat_total_minor" integer NOT NULL, "total_minor" integer NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "paid_at" TIMESTAMP WITH TIME ZONE, "expired_at" TIMESTAMP WITH TIME ZONE, "refund_requested_at" TIMESTAMP WITH TIME ZONE, "refunded_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_2bf21e468cc540c1ac7645da264" UNIQUE ("number"), CONSTRAINT "order_customer_idempotency_key" UNIQUE ("customer_id", "idempotency_key"), CONSTRAINT "order_amounts" CHECK ("net_total_minor" >= 0 AND "discount_total_minor" BETWEEN 0 AND "net_total_minor" AND "vat_total_minor" >= 0
    AND "total_minor" = "net_total_minor" - "discount_total_minor" + "vat_total_minor"), CONSTRAINT "order_coupon_category" CHECK ("coupon_category" IS NULL OR "coupon_category" IN ('furniture', 'electronics')), CONSTRAINT "order_vat_rate" CHECK ("vat_rate_basis_points" >= 0), CONSTRAINT "order_currency" CHECK ("currency" IN ('GBP', 'EUR')), CONSTRAINT "order_delivery_country" CHECK ("delivery_country" IN ('GB', 'IE')), CONSTRAINT "order_status_matches_payment_status" CHECK (("status" = 'awaiting_payment' AND "payment_status" = 'pending')
    OR ("status" = 'confirmed' AND "payment_status" IN ('paid', 'refund_pending', 'refund_failed'))
    OR ("status" = 'cancelled' AND "payment_status" = 'expired')
    OR ("status" = 'refunded' AND "payment_status" = 'refunded')), CONSTRAINT "order_payment_status" CHECK ("payment_status" IN ('pending', 'paid', 'expired', 'refund_pending', 'refunded', 'refund_failed')), CONSTRAINT "order_status" CHECK ("status" IN ('awaiting_payment', 'confirmed', 'cancelled', 'refunded')), CONSTRAINT "PK_1031171c13130102495201e3e20" PRIMARY KEY ("id"))`);
    await queryRunner.query(
      `CREATE INDEX "order_pending_payment_expires_at" ON "order"  ("expires_at") WHERE "payment_status" = 'pending'`,
    );
    await queryRunner.query(
      `CREATE INDEX "order_customer_created_at" ON "order"  ("customer_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "email_notification" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "order_id" uuid NOT NULL, "type" character varying(30) NOT NULL, "recipient" character varying(320) NOT NULL, "status" character varying(30) NOT NULL DEFAULT 'pending', "attempts" integer NOT NULL DEFAULT '0', "next_attempt_at" TIMESTAMP WITH TIME ZONE NOT NULL, "last_error" character varying(500), "sent_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "email_notification_order_type" UNIQUE ("order_id", "type"), CONSTRAINT "email_notification_attempts" CHECK ("attempts" >= 0), CONSTRAINT "email_notification_status" CHECK ("status" IN ('pending', 'sent', 'failed')), CONSTRAINT "email_notification_type" CHECK ("type" IN ('order_confirmed', 'payment_expired', 'refund_completed')), CONSTRAINT "PK_0ebb489f20426be0ad1b2e55fc5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "email_notification_pending_next_attempt_at" ON "email_notification"  ("next_attempt_at") WHERE "status" = 'pending'`,
    );
    await queryRunner.query(
      `CREATE TABLE "payment" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "order_id" uuid NOT NULL, "method" character varying(30) NOT NULL, "outcome" character varying(30) NOT NULL, "amount_minor" integer NOT NULL, "currency" character varying(3) NOT NULL, "provider_reference" character varying(200), "failure_reason" character varying(500), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "payment_amount" CHECK ("amount_minor" >= 0), CONSTRAINT "payment_currency" CHECK ("currency" IN ('GBP', 'EUR')), CONSTRAINT "payment_outcome" CHECK ("outcome" IN ('succeeded', 'failed')), CONSTRAINT "payment_method" CHECK ("method" IN ('card', 'fully_discounted')), CONSTRAINT "PK_fcaec7df5adf9cac408c686b2ab" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "payment_one_success_per_order" ON "payment"  ("order_id") WHERE "outcome" = 'succeeded'`,
    );
    await queryRunner.query(
      `CREATE TABLE "refund" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "order_id" uuid NOT NULL, "amount_minor" integer NOT NULL, "currency" character varying(3) NOT NULL, "status" character varying(30) NOT NULL DEFAULT 'pending', "attempts" integer NOT NULL DEFAULT '0', "next_attempt_at" TIMESTAMP WITH TIME ZONE NOT NULL, "last_error" character varying(500), "provider_reference" character varying(200), "completed_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_eec9d9af4ca098e19ea6b499eaa" UNIQUE ("order_id"), CONSTRAINT "refund_attempts" CHECK ("attempts" >= 0), CONSTRAINT "refund_amount" CHECK ("amount_minor" >= 0), CONSTRAINT "refund_currency" CHECK ("currency" IN ('GBP', 'EUR')), CONSTRAINT "refund_status" CHECK ("status" IN ('pending', 'succeeded', 'failed')), CONSTRAINT "PK_f1cefa2e60d99b206c46c1116e5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "refund_pending_next_attempt_at" ON "refund"  ("next_attempt_at") WHERE "status" = 'pending'`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_price" ADD CONSTRAINT "FK_0da08b762f53700e4f8760a9b5c" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "discount_coupon" ADD CONSTRAINT "FK_a790bac3559b4830d54e3f425bf" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "discount_coupon" ADD CONSTRAINT "FK_808c1df0bb06f7e0124c73575b5" FOREIGN KEY ("reserved_by_order_id") REFERENCES "order"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_line" ADD CONSTRAINT "FK_ed8fae6d7239e9d730219215af7" FOREIGN KEY ("order_id") REFERENCES "order"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_line" ADD CONSTRAINT "FK_4526de8c78faf508b2ef1e84366" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order" ADD CONSTRAINT "FK_cd7812c96209c5bdd48a6b858b0" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order" ADD CONSTRAINT "FK_96f46738974d718d63925d959bf" FOREIGN KEY ("discount_coupon_id") REFERENCES "discount_coupon"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "email_notification" ADD CONSTRAINT "FK_8a1b50cc45ac314fa99d3ffd391" FOREIGN KEY ("order_id") REFERENCES "order"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment" ADD CONSTRAINT "FK_f5221735ace059250daac9d9803" FOREIGN KEY ("order_id") REFERENCES "order"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "refund" ADD CONSTRAINT "FK_eec9d9af4ca098e19ea6b499eaa" FOREIGN KEY ("order_id") REFERENCES "order"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "refund" DROP CONSTRAINT "FK_eec9d9af4ca098e19ea6b499eaa"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment" DROP CONSTRAINT "FK_f5221735ace059250daac9d9803"`,
    );
    await queryRunner.query(
      `ALTER TABLE "email_notification" DROP CONSTRAINT "FK_8a1b50cc45ac314fa99d3ffd391"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order" DROP CONSTRAINT "FK_96f46738974d718d63925d959bf"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order" DROP CONSTRAINT "FK_cd7812c96209c5bdd48a6b858b0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_line" DROP CONSTRAINT "FK_4526de8c78faf508b2ef1e84366"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_line" DROP CONSTRAINT "FK_ed8fae6d7239e9d730219215af7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "discount_coupon" DROP CONSTRAINT "FK_808c1df0bb06f7e0124c73575b5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "discount_coupon" DROP CONSTRAINT "FK_a790bac3559b4830d54e3f425bf"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_price" DROP CONSTRAINT "FK_0da08b762f53700e4f8760a9b5c"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."refund_pending_next_attempt_at"`,
    );
    await queryRunner.query(`DROP TABLE "refund"`);
    await queryRunner.query(
      `DROP INDEX "public"."payment_one_success_per_order"`,
    );
    await queryRunner.query(`DROP TABLE "payment"`);
    await queryRunner.query(
      `DROP INDEX "public"."email_notification_pending_next_attempt_at"`,
    );
    await queryRunner.query(`DROP TABLE "email_notification"`);
    await queryRunner.query(`DROP INDEX "public"."order_customer_created_at"`);
    await queryRunner.query(
      `DROP INDEX "public"."order_pending_payment_expires_at"`,
    );
    await queryRunner.query(`DROP TABLE "order"`);
    await queryRunner.query(`DROP TABLE "order_line"`);
    await queryRunner.query(`DROP TABLE "customer"`);
    await queryRunner.query(`DROP TABLE "discount_coupon"`);
    await queryRunner.query(`DROP TABLE "product"`);
    await queryRunner.query(`DROP TABLE "product_price"`);
  }
}
