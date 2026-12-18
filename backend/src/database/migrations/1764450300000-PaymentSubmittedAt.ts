import { MigrationInterface, QueryRunner } from 'typeorm';

/** Marks when a payment was sent to the provider, so it is charged once and never expired mid-flight. */
export class PaymentSubmittedAt1764450300000 implements MigrationInterface {
  name = 'PaymentSubmittedAt1764450300000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "payment_transactions" ADD "submitted_at" TIMESTAMPTZ`);
    await queryRunner.query(`UPDATE "payment_transactions" SET "provider" = 'EXTERNAL' WHERE "provider" = 'MOCK'`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "payment_transactions" DROP COLUMN "submitted_at"`);
  }
}
