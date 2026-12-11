import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { resolve } from 'node:path';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { recipeEntities } from './recipes/entities';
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
