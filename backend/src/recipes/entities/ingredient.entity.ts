import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { IngredientAlias } from './ingredient-alias.entity';
import { StepIngredient } from './step-ingredient.entity';

@Entity({ name: 'ingredients' })
export class Ingredient {
  @PrimaryGeneratedColumn()
  id: number;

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
