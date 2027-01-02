import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRecipeImportSchema1765000000002 implements MigrationInterface {
  name = 'AddRecipeImportSchema1765000000002';

  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('recipes'))) return;

    const recipeColumns = (await queryRunner.query(
      'PRAGMA table_info("recipes")',
    )) as { name: string }[];
    if (!recipeColumns.some((column) => column.name === 'import_key')) {
      await queryRunner.query(
        'ALTER TABLE "recipes" ADD COLUMN "import_key" varchar(64)',
      );
    }
    await queryRunner.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS "UQ_recipe_import_key" ON "recipes" ("import_key")',
    );

    if (!(await queryRunner.hasTable('recipe_ingredients'))) {
      await queryRunner.query(`CREATE TABLE "recipe_ingredients" (
        "id" varchar(8) PRIMARY KEY NOT NULL,
        "raw_text" text NOT NULL,
        "quantity" real,
        "quantity_max" real,
        "unit_name" text,
        "order" integer NOT NULL,
        "recipe_id" varchar(8),
        "ingredient_id" varchar(8),
        CONSTRAINT "FK_recipe_ingredient_recipe"
          FOREIGN KEY ("recipe_id") REFERENCES "recipes" ("id") ON DELETE CASCADE,
        CONSTRAINT "FK_recipe_ingredient_ingredient"
          FOREIGN KEY ("ingredient_id") REFERENCES "ingredients" ("id") ON DELETE CASCADE
      )`);
      await queryRunner.query(
        'CREATE INDEX "IDX_recipe_ingredient_recipe" ON "recipe_ingredients" ("recipe_id")',
      );
    }
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error('AddRecipeImportSchema cannot be reverted automatically'),
    );
  }
}
