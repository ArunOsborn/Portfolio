import {
  Column,
  Entity,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  OneToMany,
  Unique,
} from 'typeorm';
import { Action } from './action.entity';
import { Recipe } from './recipe.entity';
import { ShortIdColumn } from './short-id';
import { StepIngredient } from './step-ingredient.entity';

@Entity({ name: 'recipe_steps' })
@Unique(['recipe', 'order'])
export class RecipeStep {
  @ShortIdColumn()
  id: string;

  @Column()
  order: number;

  @Column({ type: 'text' })
  instruction: string;

  @ManyToOne(() => Recipe, (recipe) => recipe.steps, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'recipe_id' })
  recipe: Recipe;

  @OneToMany(() => StepIngredient, (entry) => entry.step, {
    cascade: ['insert', 'update'],
  })
  ingredients: StepIngredient[];

  @ManyToMany(() => Action, (action) => action.steps)
  @JoinTable({
    name: 'step_actions',
    joinColumn: { name: 'step_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'action_id', referencedColumnName: 'id' },
  })
  actions: Action[];
}
