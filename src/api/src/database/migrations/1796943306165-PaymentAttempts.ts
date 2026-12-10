import { MigrationInterface, QueryRunner } from 'typeorm';

export class PaymentAttempts1796943306165 implements MigrationInterface {
  name = 'PaymentAttempts1796943306165';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."payment_one_success_per_order"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment" DROP CONSTRAINT "payment_outcome"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment" RENAME COLUMN "outcome" TO "status"`,
    );
    // Attempts recorded before keys existed get their own id as the key, so the NOT NULL holds.
    await queryRunner.query(
      `ALTER TABLE "payment" ADD "idempotency_key" character varying(200)`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment" ADD "idempotency_request_hash" character(64)`,
    );
    await queryRunner.query(
      `UPDATE "payment" SET "idempotency_key" = "id"::text, "idempotency_request_hash" = encode(sha256("id"::text::bytea), 'hex')`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment" ALTER COLUMN "idempotency_key" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment" ALTER COLUMN "idempotency_request_hash" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment" ADD "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "payment_one_active_per_order" ON "payment"  ("order_id") WHERE "status" IN ('processing', 'succeeded')`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment" ADD CONSTRAINT "payment_status" CHECK ("status" IN ('processing', 'succeeded', 'failed'))`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment" ADD CONSTRAINT "payment_order_idempotency_key" UNIQUE ("order_id", "idempotency_key")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payment" DROP CONSTRAINT "payment_order_idempotency_key"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment" DROP CONSTRAINT "payment_status"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."payment_one_active_per_order"`,
    );
    await queryRunner.query(`ALTER TABLE "payment" DROP COLUMN "updated_at"`);
    await queryRunner.query(
      `ALTER TABLE "payment" DROP COLUMN "idempotency_request_hash"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment" DROP COLUMN "idempotency_key"`,
    );
    // The old schema has no "processing": an attempt still waiting for the provider counts as failed.
    await queryRunner.query(
      `UPDATE "payment" SET "status" = 'failed' WHERE "status" = 'processing'`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment" RENAME COLUMN "status" TO "outcome"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment" ADD CONSTRAINT "payment_outcome" CHECK ("outcome" IN ('succeeded', 'failed'))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "payment_one_success_per_order" ON "payment" ("order_id") WHERE "outcome" = 'succeeded'`,
    );
  }
}
