import { Column, Entity, OneToMany } from 'typeorm';
import { ShortIdColumn } from './short-id';
import { StepIngredient } from './step-ingredient.entity';

@Entity({ name: 'quantity_units' })
export class QuantityUnit {
  @ShortIdColumn()
  id: string;

  @Column({ unique: true })
  name: string;

  @Column({ type: 'real' })
  kilogramsPerUnit: number;

  @OneToMany(() => StepIngredient, (entry) => entry.unit)
  recipeEntries: StepIngredient[];
}
