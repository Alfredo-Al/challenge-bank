import { MigrationInterface, QueryRunner } from 'typeorm';

export class CustomerEmailUpsertIndex1764450200000 implements MigrationInterface {
  name = 'CustomerEmailUpsertIndex1764450200000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_customers_email_upsert" ON "customers" ("email")`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_customers_email_upsert"`);
  }
}
