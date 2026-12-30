import { MigrationInterface, QueryRunner } from 'typeorm';

export class IngredientComposition1765000000003 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('ingredients'))) return;
    if (!(await queryRunner.hasColumn('ingredients', 'isAllergen'))) {
      await queryRunner.query('ALTER TABLE "ingredients" ADD COLUMN "isAllergen" boolean');
    }
    if (!(await queryRunner.hasTable('ingredient_ingredient'))) {
      await queryRunner.query(`
        CREATE TABLE "ingredient_ingredient" (
          "ingredient_id" varchar(8) NOT NULL,
          "component_id" varchar(8) NOT NULL,
          PRIMARY KEY ("ingredient_id", "component_id"),
          FOREIGN KEY ("ingredient_id") REFERENCES "ingredients" ("id") ON DELETE CASCADE,
          FOREIGN KEY ("component_id") REFERENCES "ingredients" ("id") ON DELETE CASCADE
        )
      `);
    }
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_ingredient_ingredient_component_id" ON "ingredient_ingredient" ("component_id")',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('ingredient_ingredient')) {
      await queryRunner.query('DROP TABLE "ingredient_ingredient"');
    }
    if (await queryRunner.hasTable('ingredients') && await queryRunner.hasColumn('ingredients', 'isAllergen')) {
      await queryRunner.dropColumn('ingredients', 'isAllergen');
    }
  }
}
