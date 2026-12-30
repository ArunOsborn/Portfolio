import { Column, Entity, ManyToMany } from 'typeorm';
import { Action } from './action.entity';
import { ShortIdColumn } from './short-id';

@Entity({ name: 'equipment' })
export class Equipment {
  @ShortIdColumn()
  id: string;

  @Column({ unique: true })
  name: string;

  @ManyToMany(() => Action, (action) => action.equipment)
  actions: Action[];
}
