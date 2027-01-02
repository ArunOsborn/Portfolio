import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { Ingredient } from './ingredient.entity';
import { Recipe } from './recipe.entity';
import { ShortIdColumn } from './short-id';

@Entity({ name: 'recipe_ingredients' })
export class RecipeIngredient {
  @ShortIdColumn()
  id: string;

  @Column({ name: 'raw_text', type: 'text' })
  rawText: string;

  @Column({ type: 'real', nullable: true })
  quantity: number | null;

  @Column({ name: 'quantity_max', type: 'real', nullable: true })
  quantityMax: number | null;

  @Column({ name: 'unit_name', type: 'text', nullable: true })
  unitName: string | null;

  @Column()
  order: number;

  @ManyToOne(() => Recipe, (recipe) => recipe.ingredients, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'recipe_id' })
  recipe: Recipe;

  @ManyToOne(() => Ingredient, (ingredient) => ingredient.importedEntries, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'ingredient_id' })
  ingredient: Ingredient;
}
