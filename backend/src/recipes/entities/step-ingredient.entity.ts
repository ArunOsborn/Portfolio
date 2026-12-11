import { Check, Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { Ingredient } from './ingredient.entity';
import { QuantityUnit } from './quantity-unit.entity';
import { RecipeStep } from './recipe-step.entity';
import { ShortIdColumn } from './short-id';

@Entity({ name: 'step_ingredients' })
@Unique(['step', 'ingredient'])
@Check('"quantity" > 0')
export class StepIngredient {
  @ShortIdColumn()
  id: string;

  @Column({ type: 'real' })
  quantity: number;

  @ManyToOne(() => RecipeStep, (step) => step.ingredients, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'step_id' })
  step: RecipeStep;

  @ManyToOne(() => Ingredient, (ingredient) => ingredient.recipeEntries)
  @JoinColumn({ name: 'ingredient_id' })
  ingredient: Ingredient;

  @ManyToOne(() => QuantityUnit, (unit) => unit.recipeEntries)
  @JoinColumn({ name: 'unit_id' })
  unit: QuantityUnit;
}
