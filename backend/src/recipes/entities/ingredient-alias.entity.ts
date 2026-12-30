import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { Ingredient } from './ingredient.entity';
import { ShortIdColumn } from './short-id';

@Entity({ name: 'ingredient_aliases' })
export class IngredientAlias {
  @ShortIdColumn()
  id: string;

  @Column({ unique: true })
  name: string;

  @ManyToOne(() => Ingredient, (ingredient) => ingredient.aliases, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'ingredient_id' })
  ingredient: Ingredient;
}
