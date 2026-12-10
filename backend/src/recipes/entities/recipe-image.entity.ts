import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Recipe } from './recipe.entity';
import { User } from './user.entity';

@Entity({ name: 'recipe_images' })
export class RecipeImage {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column({ name: 'mime_type', default: 'application/octet-stream' })
  mimeType: string;

  @Column({ type: 'blob', nullable: true, select: false })
  data: Buffer | null;

  @Column({ name: 'user_id', type: 'text', nullable: true })
  userId: string | null;

  @ManyToOne(() => User, (user) => user.images, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @ManyToOne(() => Recipe, (recipe) => recipe.images, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'recipe_id' })
  recipe: Recipe;
}
