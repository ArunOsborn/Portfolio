import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddIngredientImages1765000000002 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('ingredients'))) return;
    if (!(await queryRunner.hasColumn('ingredients', 'imageData'))) {
      await queryRunner.query('ALTER TABLE "ingredients" ADD COLUMN "imageData" blob');
    }
    if (!(await queryRunner.hasColumn('ingredients', 'imageUpdatedAt'))) {
      await queryRunner.query('ALTER TABLE "ingredients" ADD COLUMN "imageUpdatedAt" integer');
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('ingredients'))) return;
    if (await queryRunner.hasColumn('ingredients', 'imageUpdatedAt')) {
      await queryRunner.dropColumn('ingredients', 'imageUpdatedAt');
    }
    if (await queryRunner.hasColumn('ingredients', 'imageData')) {
      await queryRunner.dropColumn('ingredients', 'imageData');
    }
  }
}
