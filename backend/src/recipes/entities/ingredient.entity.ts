import { Column, Entity, OneToMany } from 'typeorm';
import { IngredientAlias } from './ingredient-alias.entity';
import { ShortIdColumn } from './short-id';
import { StepIngredient } from './step-ingredient.entity';
import { RecipeIngredient } from './recipe-ingredient.entity';

@Entity({ name: 'ingredients' })
export class Ingredient {
  @ShortIdColumn()
  id: string;

  @Column({ unique: true })
  name: string;

  @Column({ type: 'boolean', nullable: true })
  isAllergen: boolean | null;

  @Column({ type: 'real', nullable: true })
  energyPerKg: number | null;

  @Column({ type: 'real', nullable: true })
  fatPer100g: number | null;

  @Column({ type: 'real', nullable: true })
  saturatedFatPer100g: number | null;

  @Column({ type: 'real', nullable: true })
  carbohydratesPer100g: number | null;

  @Column({ type: 'real', nullable: true })
  sugarsPer100g: number | null;

  @Column({ type: 'real', nullable: true })
  fibrePer100g: number | null;

  @Column({ type: 'real', nullable: true })
  proteinPer100g: number | null;

  @Column({ type: 'real', nullable: true })
  saltPer100g: number | null;

  @Column({ type: 'blob', nullable: true, select: false })
  imageData: Buffer | null;

  @Column({ type: 'integer', nullable: true })
  imageUpdatedAt: number | null;

  @OneToMany(() => IngredientAlias, (alias) => alias.ingredient, {
    cascade: true,
  })
  aliases: IngredientAlias[];

  @OneToMany(() => StepIngredient, (entry) => entry.ingredient)
  recipeEntries: StepIngredient[];

  @OneToMany(() => RecipeIngredient, (entry) => entry.ingredient)
  importedEntries: RecipeIngredient[];
}
