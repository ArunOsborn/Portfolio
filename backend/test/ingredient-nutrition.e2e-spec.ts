import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { Ingredient, recipeEntities } from '../src/recipes/entities';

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
