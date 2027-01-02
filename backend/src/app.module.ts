import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { resolve } from 'node:path';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { recipeEntities } from './recipes/entities';
import { ShortIdSubscriber } from './recipes/entities/short-id';
import { ConvertRemainingIds1765000000001 } from './recipes/migrations/1765000000001-convert-remaining-ids';
import { ConvertIdsToShortIds1765000000000 } from './recipes/migrations/1765000000000-convert-ids-to-short-ids';
import { AddIngredientImages1765000000002 } from './recipes/migrations/1765000000002-add-ingredient-images';
import { IngredientComposition1765000000003 } from './recipes/migrations/1765000000003-ingredient-composition';
import { AddRecipeImportSchema1765000000002 } from './recipes/migrations/1765000000002-add-recipe-import-schema';
import { RecipesModule } from './recipes/recipes.module';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'better-sqlite3',
      database:
        process.env.DATABASE_PATH ??
        (process.env.NODE_ENV === 'test'
          ? ':memory:'
          : resolve(process.cwd(), '..', '..', 'cookage.sqlite3')),
      entities: recipeEntities,
      subscribers: [ShortIdSubscriber],
      // Runs before synchronize, so legacy data is converted before the schema is reconciled
      migrations: [
        ConvertIdsToShortIds1765000000000,
        ConvertRemainingIds1765000000001,
        AddIngredientImages1765000000002,
        IngredientComposition1765000000003,
        AddRecipeImportSchema1765000000002,
      ],
      migrationsRun: true,
      migrationsTransactionMode: 'none',
      synchronize: true,
    }),
    // Global per-IP limit; write endpoints such as rating override it with a stricter one
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    RecipesModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
