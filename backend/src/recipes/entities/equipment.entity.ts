import { Column, Entity, ManyToMany, PrimaryGeneratedColumn } from 'typeorm';
import { Action } from './action.entity';

@Entity({ name: 'equipment' })
export class Equipment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  name: string;

  @ManyToMany(() => Action, (action) => action.equipment)
  actions: Action[];
}
