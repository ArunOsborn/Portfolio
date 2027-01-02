import { DataSource } from 'typeorm';
import { Recipe, recipeEntities } from './entities';
import { ShortIdSubscriber } from './entities/short-id';
import { RecipesService } from './recipes.service';

describe('RecipesService imports', () => {
  let dataSource: DataSource;
  let service: RecipesService;

  beforeAll(async () => {
    dataSource = new DataSource({
      type: 'better-sqlite3',
      database: ':memory:',
      entities: recipeEntities,
      subscribers: [ShortIdSubscriber],
      synchronize: true,
    });
    await dataSource.initialize();
    service = new RecipesService(dataSource.getRepository(Recipe));
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  it('imports approved candidates idempotently', async () => {
    const candidate = {
      schemaVersion: 1,
      sourceUrl: 'https://example.test/recipes/soup',
      name: 'Soup',
      description: 'A simple soup.',
      story: 'A story about soup.',
      authorName: 'A Cook',
      ingredients: [
        {
          rawText: 'salt, to taste',
          name: 'salt',
          quantity: null,
          quantityMax: null,
          unit: null,
        },
      ],
      steps: [
        {
          order: 0,
          instruction: 'Simmer until ready.',
          actions: [{ name: 'simmer' }],
        },
      ],
      images: [],
      approved: true,
      rights: { copyText: true, copyImages: false },
    };

    const first = await service.importApproved(candidate, []);
    const second = await service.importApproved(candidate, []);

    expect(second.id).toBe(first.id);
    const all = await service.findAll();
    expect(all).toHaveLength(1);
    expect(all[0].ingredients[0].rawText).toBe('salt, to taste');
    expect(all[0].steps[0].instruction).toBe('Simmer until ready.');
  });

  it('rejects unapproved and rights-unconfirmed candidates', async () => {
    await expect(
      service.importApproved(
        {
          sourceUrl: 'https://example.test/recipe',
          name: 'Recipe',
          authorName: 'Author',
          ingredients: [],
          steps: [],
          images: [],
          approved: false,
          rights: { copyText: true, copyImages: false },
        },
        [],
      ),
    ).rejects.toThrow('approved');
  });
});
