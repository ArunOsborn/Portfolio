import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { Ingredient, recipeEntities } from '../src/recipes/entities';
import sharp from 'sharp';
import { AddIngredientImages1765000000002 } from '../src/recipes/migrations/1765000000002-add-ingredient-images';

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
      });
    } finally {
      await dataSource.destroy();
    }
  });
});
