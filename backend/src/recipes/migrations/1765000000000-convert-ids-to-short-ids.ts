import { randomUUID } from 'node:crypto';
import { MigrationInterface, QueryRunner } from 'typeorm';
import {
  generateShortId,
  SHORT_ID_PATTERN,
  USER_ID_PATTERN,
} from '../entities/short-id';

type Row = Record<string, unknown>;
type IdMap = Map<string, string>;

// QueryRunner.query is typed as any; SELECT/PRAGMA statements return row arrays
const select = async <T = Row>(
  queryRunner: QueryRunner,
  sql: string,
  params?: unknown[],
): Promise<T[]> => (await queryRunner.query(sql, params)) as T[];

const asId = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';

// Tables that used auto-increment integer ids
const SHORT_ID_TABLES = [
  'recipes',
  'recipe_steps',
  'recipe_images',
  'ingredients',
  'ingredient_aliases',
  'quantity_units',
  'step_ingredients',
  'actions',
  'equipment',
];
const LEGACY_TABLES = [
  ...SHORT_ID_TABLES,
  'users',
  'recipe_ratings',
  'step_actions',
  'action_equipment',
];

// Frozen snapshot of the schema after this migration, so later entity changes
// never alter what this migration creates (synchronize reconciles any drift).
const CREATE_STATEMENTS = [
  `CREATE TABLE "users" ("id" varchar(36) PRIMARY KEY NOT NULL, "username" varchar NOT NULL, "display_name" varchar NOT NULL, "email" text, CONSTRAINT "UQ_fe0bb3f6520ee0469504521e710" UNIQUE ("username"), CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"))`,
  `CREATE TABLE "recipes" ("id" varchar(8) PRIMARY KEY NOT NULL, "name" varchar NOT NULL, "description" text, "story" text, "author_name" varchar NOT NULL, "is_community_added" boolean NOT NULL DEFAULT (0), "source_url" text, "rating_half_stars_total" integer NOT NULL DEFAULT (0), "rating_count" integer NOT NULL DEFAULT (0), "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE "recipe_steps" ("id" varchar(8) PRIMARY KEY NOT NULL, "order" integer NOT NULL, "instruction" text NOT NULL, "recipe_id" varchar(8), CONSTRAINT "UQ_28882fb4c62d59918c48635ead8" UNIQUE ("recipe_id", "order"), CONSTRAINT "FK_38ada029d0ae403b4d552c88527" FOREIGN KEY ("recipe_id") REFERENCES "recipes" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
  `CREATE TABLE "recipe_images" ("id" varchar(8) PRIMARY KEY NOT NULL, "uploaded_at" integer NOT NULL DEFAULT (0), "name" varchar NOT NULL, "mime_type" varchar NOT NULL DEFAULT ('application/octet-stream'), "data" blob, "user_id" varchar, "recipe_id" varchar(8), CONSTRAINT "FK_e1869b29c7457061d13b56cc6cf" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION, CONSTRAINT "FK_dd3bd710d8fd09a9cb234fcd8e5" FOREIGN KEY ("recipe_id") REFERENCES "recipes" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
  `CREATE TABLE "recipe_ratings" ("user_id" varchar NOT NULL, "recipe_id" varchar NOT NULL, "half_stars" integer NOT NULL, "created_at" datetime NOT NULL DEFAULT (datetime('now')), "updated_at" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "FK_a3572274a6585cd5c39abdf2953" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION, CONSTRAINT "FK_381ec3f46df5c461be3a2e57db5" FOREIGN KEY ("recipe_id") REFERENCES "recipes" ("id") ON DELETE CASCADE ON UPDATE NO ACTION, PRIMARY KEY ("user_id", "recipe_id"))`,
  `CREATE TABLE "ingredients" ("id" varchar(8) PRIMARY KEY NOT NULL, "name" varchar NOT NULL, "energyPerKg" real, CONSTRAINT "UQ_a955029b22ff66ae9fef2e161f8" UNIQUE ("name"))`,
  `CREATE TABLE "ingredient_aliases" ("id" varchar(8) PRIMARY KEY NOT NULL, "name" varchar NOT NULL, "ingredient_id" varchar(8), CONSTRAINT "UQ_1e975cddbdc82f0c97d909b520d" UNIQUE ("name"), CONSTRAINT "FK_496ab883af8e9e85a65de614c57" FOREIGN KEY ("ingredient_id") REFERENCES "ingredients" ("id") ON DELETE CASCADE ON UPDATE NO ACTION)`,
  `CREATE TABLE "quantity_units" ("id" varchar(8) PRIMARY KEY NOT NULL, "name" varchar NOT NULL, "kilogramsPerUnit" real NOT NULL, CONSTRAINT "UQ_19531f35b6cc933172d618f0993" UNIQUE ("name"))`,
  `CREATE TABLE "step_ingredients" ("id" varchar(8) PRIMARY KEY NOT NULL, "quantity" real NOT NULL, "step_id" varchar(8), "ingredient_id" varchar(8), "unit_id" varchar(8), CONSTRAINT "UQ_819a5b256d8082181fb5e70b5b4" UNIQUE ("step_id", "ingredient_id"), CONSTRAINT "CHK_21f8853c85ded44d9dc6f6bfb9" CHECK ("quantity" > 0), CONSTRAINT "FK_1606bc0a67321c38c3846170d48" FOREIGN KEY ("step_id") REFERENCES "recipe_steps" ("id") ON DELETE CASCADE ON UPDATE NO ACTION, CONSTRAINT "FK_9954ce798ebecc54de994713421" FOREIGN KEY ("ingredient_id") REFERENCES "ingredients" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION, CONSTRAINT "FK_026b1ea50d17b49d7459c6895f9" FOREIGN KEY ("unit_id") REFERENCES "quantity_units" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION)`,
  `CREATE TABLE "actions" ("id" varchar(8) PRIMARY KEY NOT NULL, "name" varchar NOT NULL, CONSTRAINT "UQ_85780977aea9b8fa588d39976f8" UNIQUE ("name"))`,
  `CREATE TABLE "equipment" ("id" varchar(8) PRIMARY KEY NOT NULL, "name" varchar NOT NULL, CONSTRAINT "UQ_b44a87bec78c8cf13f5bb838577" UNIQUE ("name"))`,
  `CREATE TABLE "step_actions" ("step_id" varchar(8) NOT NULL, "action_id" varchar(8) NOT NULL, CONSTRAINT "FK_044357a95d23ea45912bd01d202" FOREIGN KEY ("step_id") REFERENCES "recipe_steps" ("id") ON DELETE CASCADE ON UPDATE CASCADE, CONSTRAINT "FK_e5d7f5c2699b81f1951332a6e1b" FOREIGN KEY ("action_id") REFERENCES "actions" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION, PRIMARY KEY ("step_id", "action_id"))`,
  `CREATE TABLE "action_equipment" ("action_id" varchar(8) NOT NULL, "equipment_id" varchar(8) NOT NULL, CONSTRAINT "FK_adea0ae8d6300e8cf3a4ea25e32" FOREIGN KEY ("action_id") REFERENCES "actions" ("id") ON DELETE CASCADE ON UPDATE CASCADE, CONSTRAINT "FK_7ac69a67ecfc126e0e9848aa404" FOREIGN KEY ("equipment_id") REFERENCES "equipment" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION, PRIMARY KEY ("action_id", "equipment_id"))`,
  `CREATE INDEX "IDX_044357a95d23ea45912bd01d20" ON "step_actions" ("step_id")`,
  `CREATE INDEX "IDX_e5d7f5c2699b81f1951332a6e1" ON "step_actions" ("action_id")`,
  `CREATE INDEX "IDX_381ec3f46df5c461be3a2e57db" ON "recipe_ratings" ("recipe_id")`,
  `CREATE INDEX "IDX_7ac69a67ecfc126e0e9848aa40" ON "action_equipment" ("equipment_id")`,
  `CREATE INDEX "IDX_adea0ae8d6300e8cf3a4ea25e3" ON "action_equipment" ("action_id")`,
];

// Foreign key column -> table whose id it holds, for every table that has one
const FOREIGN_KEYS: Record<string, Record<string, string>> = {
  recipe_steps: { recipe_id: 'recipes' },
  recipe_images: { recipe_id: 'recipes', user_id: 'users' },
  recipe_ratings: { recipe_id: 'recipes', user_id: 'users' },
  ingredient_aliases: { ingredient_id: 'ingredients' },
  step_ingredients: {
    step_id: 'recipe_steps',
    ingredient_id: 'ingredients',
    unit_id: 'quantity_units',
  },
  step_actions: { step_id: 'recipe_steps', action_id: 'actions' },
  action_equipment: { action_id: 'actions', equipment_id: 'equipment' },
};

/**
 * Converts auto-increment integer ids to 8 character random ids (recipes,
 * steps, images, ingredients, ...) and legacy user ids to UUIDs, rewriting every
 * foreign key and join table row so relationships are preserved. Does nothing
 * on a new database or one that has already been converted.
 */
export class ConvertIdsToShortIds1765000000000 implements MigrationInterface {
  name = 'ConvertIdsToShortIds1765000000000';

  // Foreign keys must be switched off outside a transaction, so this migration
  // manages its own transaction (run with migrationsTransactionMode: 'none').
  transaction = false;

  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await this.hasIntegerIds(queryRunner))) return;

    await queryRunner.query('PRAGMA foreign_keys = OFF');
    await queryRunner.startTransaction();
    try {
      const existing = new Set<string>();
      for (const table of LEGACY_TABLES) {
        if (await this.tableExists(queryRunner, table)) existing.add(table);
      }

      const idMaps = await this.buildIdMaps(queryRunner, existing);

      for (const table of existing) {
        await this.dropIndexes(queryRunner, table);
        await queryRunner.query(
          `ALTER TABLE "${table}" RENAME TO "legacy_${table}"`,
        );
      }
      for (const statement of CREATE_STATEMENTS) {
        await queryRunner.query(statement);
      }

      for (const table of LEGACY_TABLES) {
        if (existing.has(table)) {
          await this.copyTable(queryRunner, table, idMaps);
        }
      }
      for (const table of existing) {
        await queryRunner.query(`DROP TABLE "legacy_${table}"`);
      }

      const violations = await select(queryRunner, 'PRAGMA foreign_key_check');
      if (violations.length) {
        throw new Error(
          `Id migration left ${violations.length} broken foreign key(s)`,
        );
      }
      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.query('PRAGMA foreign_keys = ON');
    }
  }

  down(): Promise<void> {
    // Random ids can't be turned back into the original integers
    return Promise.reject(new Error('ConvertIdsToShortIds cannot be reverted'));
  }

  private async hasIntegerIds(queryRunner: QueryRunner): Promise<boolean> {
    const columns = await select(queryRunner, 'PRAGMA table_info("recipes")');
    const id = columns.find((column) => column.name === 'id');
    if (typeof id?.type === 'string' && /int/i.test(id.type)) return true;

    // The column type may already have been changed by schema synchronisation
    // while the rows still hold their old integer ids.
    for (const table of [...SHORT_ID_TABLES, 'users']) {
      if (!(await this.tableExists(queryRunner, table))) continue;
      const pattern = table === 'users' ? USER_ID_PATTERN : SHORT_ID_PATTERN;
      const rows = await select(queryRunner, `SELECT id FROM "${table}"`);
      if (rows.some((row) => !pattern.test(asId(row.id)))) return true;
    }
    return false;
  }

  private async tableExists(
    queryRunner: QueryRunner,
    table: string,
  ): Promise<boolean> {
    const rows = await select(
      queryRunner,
      `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`,
      [table],
    );
    return rows.length > 0;
  }

  private async columns(
    queryRunner: QueryRunner,
    table: string,
  ): Promise<{ name: string; notnull: number }[]> {
    return select(queryRunner, `PRAGMA table_info("${table}")`);
  }

  // Index names are global, so the old ones must go before the new ones are created
  private async dropIndexes(
    queryRunner: QueryRunner,
    table: string,
  ): Promise<void> {
    const indexes = await select<{ name: string }>(
      queryRunner,
      `SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND sql IS NOT NULL`,
      [table],
    );
    for (const { name } of indexes) {
      await queryRunner.query(`DROP INDEX "${name}"`);
    }
  }

  private async buildIdMaps(
    queryRunner: QueryRunner,
    existing: Set<string>,
  ): Promise<Record<string, IdMap>> {
    const maps: Record<string, IdMap> = {};
    for (const table of [...SHORT_ID_TABLES, 'users']) {
      const map: IdMap = new Map();
      maps[table] = map;
      if (!existing.has(table)) continue;

      const taken = new Set<string>();
      const rows = await select(queryRunner, `SELECT id FROM "${table}"`);
      const rowsHave = new Set(rows.map((row) => asId(row.id)));
      for (const { id } of rows) {
        const oldId = asId(id);
        if (table === 'users') {
          map.set(oldId, USER_ID_PATTERN.test(oldId) ? oldId : randomUUID());
          continue;
        }
        if (SHORT_ID_PATTERN.test(oldId)) {
          taken.add(oldId);
          map.set(oldId, oldId);
          continue;
        }
        let newId = generateShortId();
        while (taken.has(newId) || rowsHave.has(newId)) {
          newId = generateShortId();
        }
        taken.add(newId);
        map.set(oldId, newId);
      }
    }
    return maps;
  }

  private async copyTable(
    queryRunner: QueryRunner,
    table: string,
    idMaps: Record<string, IdMap>,
  ): Promise<void> {
    const legacyColumns = new Set(
      (await this.columns(queryRunner, `legacy_${table}`)).map((c) => c.name),
    );
    const newColumns = (await this.columns(queryRunner, table)).filter((c) =>
      legacyColumns.has(c.name),
    );
    const foreignKeys = FOREIGN_KEYS[table] ?? {};
    const names = newColumns.map((column) => `"${column.name}"`).join(', ');
    const placeholders = newColumns.map(() => '?').join(', ');

    const rows = await select(queryRunner, `SELECT * FROM "legacy_${table}"`);
    nextRow: for (const row of rows) {
      const values: unknown[] = [];
      for (const column of newColumns) {
        let value = row[column.name];
        const target = column.name === 'id' ? table : foreignKeys[column.name];
        if (target && value !== null && value !== undefined) {
          const mapped = idMaps[target]?.get(asId(value));
          // Rows pointing at a missing parent can't satisfy a NOT NULL key
          if (mapped === undefined && column.notnull) continue nextRow;
          value = mapped ?? null;
        }
        values.push(value);
      }
      await queryRunner.query(
        `INSERT INTO "${table}" (${names}) VALUES (${placeholders})`,
        values,
      );
    }
  }
}
