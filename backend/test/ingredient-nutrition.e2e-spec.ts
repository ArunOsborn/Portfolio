import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { Ingredient, recipeEntities } from '../src/recipes/entities';
import sharp from 'sharp';
import { AddIngredientImages1765000000002 } from '../src/recipes/migrations/1765000000002-add-ingredient-images';
import { IngredientComposition1765000000003 } from '../src/recipes/migrations/1765000000003-ingredient-composition';

describe('Ingredient nutrition', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const recipe = (nutrition: Record<string, number | null> = {}) => ({
    name: 'Carrot recipe',
    authorName: 'Test',
    steps: [{
      order: 0,
      instruction: 'Add carrot',
      ingredients: [{
        name: 'carrot',
        quantity: 1,
        unit: { name: 'gram', kilogramsPerUnit: 0.001 },
        ...nutrition,
      }],
    }],
  });

  it('stores, returns, and preserves nutrition when later omitted', async () => {
    const values = {
      energyPerKg: 1673600,
      fatPer100g: 0,
      saturatedFatPer100g: 0.1,
      carbohydratesPer100g: 9.6,
      sugarsPer100g: 4.7,
      fibrePer100g: 2.8,
      proteinPer100g: 0.9,
      saltPer100g: 0.1,
    };
    const response = await request(app.getHttpServer())
      .post('/recipes').send(recipe(values)).expect(201);
    const id = response.body.steps[0].ingredients[0].ingredient.id as string;
    await request(app.getHttpServer()).get(`/ingredients/${id}`).expect(200).expect((result) => {
      expect(result.body).toMatchObject(values);
    });

    await request(app.getHttpServer()).post('/recipes').send(recipe()).expect(201);
    await request(app.getHttpServer()).get(`/ingredients/${id}`).expect(200).expect((result) => {
      expect(result.body).toMatchObject(values);
    });

    await request(app.getHttpServer()).post('/recipes').send(recipe({ fatPer100g: null })).expect(201);
    await request(app.getHttpServer()).get(`/ingredients/${id}`).expect(200).expect((result) => {
      expect(result.body).toMatchObject({ ...values, fatPer100g: null });
    });
  });

  it('rejects invalid nutrient amounts', async () => {
    await request(app.getHttpServer())
      .post('/recipes').send(recipe({ saltPer100g: -1 })).expect(400);
  });

  it('updates composition and propagates known and unknown allergen status through nested ingredients', async () => {
    const created = await request(app.getHttpServer()).post('/recipes').send({
      name: 'Composition test', authorName: 'Test',
      steps: [{
        order: 0, instruction: 'Combine ingredients',
        ingredients: ['sauce', 'cream', 'milk', 'oil'].map((name) => ({
          name, quantity: 1, unit: { name: 'gram', kilogramsPerUnit: 0.001 },
        })),
      }],
    }).expect(201);
    const ids = new Map<string, string>(created.body.steps[0].ingredients.map(
      (entry: { ingredient: { name: string; id: string } }) => [entry.ingredient.name, entry.ingredient.id],
    ));
    const sauce = ids.get('sauce')!;
    const cream = ids.get('cream')!;
    const milk = ids.get('milk')!;
    const oil = ids.get('oil')!;
    const user = await request(app.getHttpServer()).post('/users').send({}).expect(201);
    const patch = (id: string, body: unknown) => request(app.getHttpServer())
      .patch(`/ingredients/${id}`).set('X-User-Id', user.body.id).send(body);

    await patch(milk, { isAllergen: true }).expect(200);
    await patch(cream, { isAllergen: false, componentIds: [milk] }).expect(200);
    const updated = await patch(sauce, { componentIds: [oil, cream] }).expect(200);
    expect(updated.body.isAllergen).toBeNull();
    expect(updated.body.components).toEqual([
      { id: cream, name: 'cream', isAllergen: false, containsAllergen: true },
      { id: oil, name: 'oil', isAllergen: null, containsAllergen: null },
    ]);

    await patch(cream, { isAllergen: true, componentIds: [sauce] }).expect(400);
    await patch(milk, { componentIds: [sauce] }).expect(400);
    await patch(cream, { componentIds: [cream] }).expect(400);
    await patch(sauce, { componentIds: [oil, oil] }).expect(400);
    await patch(sauce, { componentIds: ['missing1'] }).expect(400);
    await patch(sauce, { isAllergen: 'false' }).expect(400);
    await request(app.getHttpServer()).patch(`/ingredients/${sauce}`).send({ isAllergen: true }).expect(401);
    const unchanged = await request(app.getHttpServer()).get(`/ingredients/${cream}`).expect(200);
    expect(unchanged.body.isAllergen).toBe(false);
    expect(unchanged.body.components).toMatchObject([{ id: milk, containsAllergen: true }]);

    const fetched = await request(app.getHttpServer()).get(`/recipes/${created.body.id}`).expect(200);
    expect(Object.fromEntries(fetched.body.steps[0].ingredients.map(
      (entry: { ingredient: { name: string; containsAllergen: boolean | null } }) =>
        [entry.ingredient.name, entry.ingredient.containsAllergen],
    ))).toEqual({ sauce: true, cream: true, milk: true, oil: null });

    await patch(milk, { isAllergen: false }).expect(200);
    const refreshed = await request(app.getHttpServer()).get(`/ingredients/${sauce}`).expect(200);
    expect(refreshed.body.components[0].containsAllergen).toBe(false);
    await patch(milk, { isAllergen: null }).expect(200);
    const incomplete = await request(app.getHttpServer()).get(`/ingredients/${sauce}`).expect(200);
    expect(incomplete.body.components[0].containsAllergen).toBeNull();
    await patch(sauce, { componentIds: [] }).expect(200).expect((result) => {
      expect(result.body.components).toEqual([]);
    });
  });

  it('uploads, replaces, and serves an ingredient image without exposing image bytes in details', async () => {
    const created = await request(app.getHttpServer()).post('/recipes').send(recipe()).expect(201);
    const id = created.body.steps[0].ingredients[0].ingredient.id as string;
    const user = await request(app.getHttpServer()).post('/users').send({}).expect(201);
    const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'red' } }).png().toBuffer();

    await request(app.getHttpServer()).get(`/ingredients/${id}/image`).expect(404);
    await request(app.getHttpServer()).post(`/ingredients/${id}/image`).attach('file', png, 'image.png').expect(401);
    await request(app.getHttpServer()).post(`/ingredients/${id}/image`)
      .set('X-User-Id', '00000000-0000-4000-8000-000000000000').attach('file', png, 'image.png').expect(401);
    await request(app.getHttpServer()).post('/ingredients/notfound/image')
      .set('X-User-Id', user.body.id).attach('file', png, 'image.png').expect(404);
    await request(app.getHttpServer()).post(`/ingredients/${id}/image`)
      .set('X-User-Id', user.body.id).attach('file', Buffer.from('not an image'), 'image.png').expect(400);

    const upload = await request(app.getHttpServer()).post(`/ingredients/${id}/image`)
      .set('X-User-Id', user.body.id).attach('file', png, 'image.png').expect(201);
    expect(upload.body.imageUpdatedAt).toEqual(expect.any(Number));
    const details = await request(app.getHttpServer()).get(`/ingredients/${id}`).expect(200);
    expect(details.body.imageUpdatedAt).toBe(upload.body.imageUpdatedAt);
    expect(details.body.imageData).toBeUndefined();
    const image = await request(app.getHttpServer()).get(`/ingredients/${id}/image`).expect(200);
    expect(image.headers['content-type']).toMatch(/^image\/webp/);
    expect((await sharp(image.body as Buffer).metadata()).format).toBe('webp');

    const blue = await sharp({ create: { width: 3, height: 3, channels: 3, background: 'blue' } }).png().toBuffer();
    await request(app.getHttpServer()).post(`/ingredients/${id}/image`)
      .set('X-User-Id', user.body.id).attach('file', blue, 'image.png').expect(201);
    const replaced = await request(app.getHttpServer()).get(`/ingredients/${id}/image`).expect(200);
    expect((await sharp(replaced.body as Buffer).metadata()).width).toBe(3);
  });

  it('adds nullable nutrition columns to an existing ingredients table without losing data', async () => {
    const dataSource = new DataSource({ type: 'better-sqlite3', database: ':memory:', entities: recipeEntities });
    await dataSource.initialize();
    try {
      await dataSource.query(
        'CREATE TABLE ingredients (id varchar(8) PRIMARY KEY NOT NULL, name varchar NOT NULL UNIQUE, energyPerKg real)',
      );
      await dataSource.query(
        'INSERT INTO ingredients (id, name, energyPerKg) VALUES (?, ?, ?)',
        ['legacy01', 'Legacy ingredient', 1673600],
      );
      const runner = dataSource.createQueryRunner();
      await new AddIngredientImages1765000000002().up(runner);
      expect(await runner.hasColumn('ingredients', 'imageData')).toBe(true);
      expect(await runner.hasColumn('ingredients', 'imageUpdatedAt')).toBe(true);
      const compositionMigration = new IngredientComposition1765000000003();
      await compositionMigration.up(runner);
      await compositionMigration.up(runner);
      expect(await runner.hasColumn('ingredients', 'isAllergen')).toBe(true);
      expect(await runner.hasTable('ingredient_ingredient')).toBe(true);
      await dataSource.query('INSERT INTO ingredients (id, name) VALUES (?, ?)', ['legacy02', 'Legacy component']);
      await dataSource.query(
        'INSERT INTO ingredient_ingredient (ingredient_id, component_id) VALUES (?, ?)',
        ['legacy01', 'legacy02'],
      );
      await dataSource.synchronize();
      const ingredient = await dataSource.getRepository(Ingredient).findOneByOrFail({ id: 'legacy01' });
      expect(ingredient).toMatchObject({
        name: 'Legacy ingredient',
        energyPerKg: 1673600,
        fatPer100g: null,
        saturatedFatPer100g: null,
        carbohydratesPer100g: null,
        sugarsPer100g: null,
        fibrePer100g: null,
        proteinPer100g: null,
        saltPer100g: null,
        isAllergen: null,
      });
      expect(await dataSource.query('SELECT ingredient_id, component_id FROM ingredient_ingredient'))
        .toEqual([{ ingredient_id: 'legacy01', component_id: 'legacy02' }]);
      await dataSource.getRepository(Ingredient).delete('legacy02');
      expect(await dataSource.query('SELECT * FROM ingredient_ingredient')).toEqual([]);
    } finally {
      await dataSource.destroy();
    }
  });
});
