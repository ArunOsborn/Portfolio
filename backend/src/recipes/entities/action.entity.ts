import {
  Column,
  Entity,
  JoinTable,
  ManyToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Equipment } from './equipment.entity';
import { RecipeStep } from './recipe-step.entity';

@Entity({ name: 'actions' })
export class Action {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  name: string;

  @ManyToMany(() => RecipeStep, (step) => step.actions)
  steps: RecipeStep[];

  @ManyToMany(() => Equipment, (equipment) => equipment.actions, {
    cascade: ['insert'],
  })
  @JoinTable({
    name: 'action_equipment',
    joinColumn: { name: 'action_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'equipment_id', referencedColumnName: 'id' },
  })
  equipment: Equipment[];
}
