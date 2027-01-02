import { Action } from './action.entity';
import { Equipment } from './equipment.entity';
import { IngredientAlias } from './ingredient-alias.entity';
import { Ingredient } from './ingredient.entity';
import { IngredientIngredient } from './ingredient-ingredient.entity';
import { QuantityUnit } from './quantity-unit.entity';
import { RecipeImage } from './recipe-image.entity';
import { RecipeIngredient } from './recipe-ingredient.entity';
import { RecipeRating } from './recipe-rating.entity';
import { RecipeStep } from './recipe-step.entity';
import { Recipe } from './recipe.entity';
import { StepIngredient } from './step-ingredient.entity';
import { User } from './user.entity';

export const recipeEntities = [
  Recipe,
  RecipeStep,
  RecipeImage,
  RecipeIngredient,
  RecipeRating,
  User,
  Ingredient,
  IngredientIngredient,
  IngredientAlias,
  QuantityUnit,
  StepIngredient,
  Action,
  Equipment,
];

export {
  Action,
  Equipment,
  Ingredient,
  IngredientIngredient,
  IngredientAlias,
  QuantityUnit,
  Recipe,
  RecipeImage,
  RecipeIngredient,
  RecipeRating,
  RecipeStep,
  StepIngredient,
  User,
};
