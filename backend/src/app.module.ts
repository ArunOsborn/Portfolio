import { Module } from '@nestjs/common';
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
    RecipesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
