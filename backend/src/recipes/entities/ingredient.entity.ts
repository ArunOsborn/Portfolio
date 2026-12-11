import { Column, Entity, OneToMany } from 'typeorm';
import { IngredientAlias } from './ingredient-alias.entity';
import { ShortIdColumn } from './short-id';
import { StepIngredient } from './step-ingredient.entity';

@Entity({ name: 'ingredients' })
export class Ingredient {
  @ShortIdColumn()
  id: string;

  @Column({ unique: true })
  name: string;

  @Column({ type: 'real', nullable: true })
  energyPerKg: number | null;

  @OneToMany(() => IngredientAlias, (alias) => alias.ingredient, {
    cascade: true,
  })
  aliases: IngredientAlias[];

  @OneToMany(() => StepIngredient, (entry) => entry.ingredient)
  recipeEntries: StepIngredient[];
}
