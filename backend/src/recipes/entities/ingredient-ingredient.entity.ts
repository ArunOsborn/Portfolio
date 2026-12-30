import { Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { Ingredient } from './ingredient.entity';

@Entity({ name: 'ingredient_ingredient' })
@Index('IDX_ingredient_ingredient_component_id', ['componentId'])
export class IngredientIngredient {
  @PrimaryColumn({ name: 'ingredient_id', type: 'varchar', length: 8 })
  ingredientId: string;

  @PrimaryColumn({ name: 'component_id', type: 'varchar', length: 8 })
  componentId: string;

  @ManyToOne(() => Ingredient, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ingredient_id' })
  ingredient: Ingredient;

  @ManyToOne(() => Ingredient, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'component_id' })
  component: Ingredient;
}
