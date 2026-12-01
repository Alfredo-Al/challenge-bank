import { MigrationInterface, QueryRunner } from 'typeorm';

export class UniqueCustomerEmail1764450100000 implements MigrationInterface {
  name = 'UniqueCustomerEmail1764450100000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_customers_email_unique" ON "customers" (LOWER("email"))`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_customers_email_unique"`);
  }
}
