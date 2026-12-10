import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('/recipes (POST, GET)', async () => {
    const payload = {
      name: 'Vegetable soup',
      authorName: 'Test author',
      steps: [
        {
          order: 1,
          instruction: 'Simmer until tender',
          ingredients: [
            {
              name: 'carrot',
              quantity: 2,
              energyPerKg: 1720000,
              aliases: ['carrots'],
              unit: {
                name: 'piece',
                kilogramsPerUnit: 0.08,
              },
            },
          ],
          actions: [
            {
              name: 'simmer',
              equipment: ['stockpot'],
            },
          ],
        },
      ],
      images: [{ name: 'vegetable-soup.jpg' }],
    };

    const created = await request(app.getHttpServer())
      .post('/recipes')
      .send(payload)
      .expect(201);
    const createdRecipe = created.body as { id: number };

    await request(app.getHttpServer())
      .get(`/recipes/${createdRecipe.id}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          name: payload.name,
          steps: [
            {
              order: 1,
              ingredients: [
                {
                  quantity: 2,
                  ingredient: {
                    name: 'carrot',
                    energyPerKg: 1720000,
                    aliases: [{ name: 'carrots' }],
                  },
                  unit: {
                    name: 'piece',
                    kilogramsPerUnit: 0.08,
                  },
                },
              ],
              actions: [
                {
                  name: 'simmer',
                  equipment: [{ name: 'stockpot' }],
                },
              ],
            },
          ],
          images: [{ name: 'vegetable-soup.jpg' }],
        });
      });
  });

  afterEach(async () => {
    await app.close();
  });
});
