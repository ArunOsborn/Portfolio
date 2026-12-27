import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { recipeEntities } from './entities';
import { IngredientsController } from './ingredients.controller';
import { RecipesController } from './recipes.controller';
import { RecipesService } from './recipes.service';
import { UsersController } from './users.controller';

@Module({
  imports: [TypeOrmModule.forFeature(recipeEntities)],
  controllers: [RecipesController, IngredientsController, UsersController],
  providers: [RecipesService],
  exports: [RecipesService],
})
export class RecipesModule {}
