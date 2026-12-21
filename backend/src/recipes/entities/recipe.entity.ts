import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { RecipeImage } from './recipe-image.entity';
import { RecipeStep } from './recipe-step.entity';

@Entity({ name: 'recipes' })
export class Recipe {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'text', nullable: true })
  story: string | null;

  @Column({ name: 'author_name' })
  authorName: string;

  @Column({ name: 'is_community_added', default: false })
  isCommunityAdded: boolean;

  @Column({ name: 'source_url', type: 'text', nullable: true })
  linkToOriginalWebsite: string | null;

  @OneToMany(() => RecipeStep, (step) => step.recipe, {
    cascade: ['insert', 'update'],
  })
  steps: RecipeStep[];

  @OneToMany(() => RecipeImage, (image) => image.recipe, {
    cascade: ['insert', 'update'],
  })
  images: RecipeImage[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
