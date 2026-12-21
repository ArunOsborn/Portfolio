import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { StepIngredient } from './step-ingredient.entity';

@Entity({ name: 'quantity_units' })
export class QuantityUnit {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  name: string;

  @Column({ type: 'real' })
  kilogramsPerUnit: number;

  @OneToMany(() => StepIngredient, (entry) => entry.unit)
  recipeEntries: StepIngredient[];
}
