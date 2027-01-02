import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  UpdateDateColumn,
} from 'typeorm';
import { RecipeImage } from './recipe-image.entity';
import { RecipeRating } from './recipe-rating.entity';
import { RecipeStep } from './recipe-step.entity';
import { ShortIdColumn } from './short-id';
import { RecipeIngredient } from './recipe-ingredient.entity';

@Entity({ name: 'recipes' })
@Index('UQ_recipe_import_key', ['importKey'], { unique: true })
export class Recipe {
  @ShortIdColumn()
  id: string;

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

  @Column({
    name: 'import_key',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  importKey: string | null;

  @OneToMany(() => RecipeStep, (step) => step.recipe, {
    cascade: ['insert', 'update'],
  })
  steps: RecipeStep[];

  @OneToMany(() => RecipeImage, (image) => image.recipe, {
    cascade: ['insert', 'update'],
  })
  images: RecipeImage[];

  @OneToMany(() => RecipeIngredient, (ingredient) => ingredient.recipe, {
    cascade: ['insert', 'update'],
  })
  ingredients: RecipeIngredient[];

  @OneToMany(() => RecipeRating, (rating) => rating.recipe)
  ratings: RecipeRating[];

  // Denormalised aggregates, kept in sync when a rating changes, so reading
  // the mean never has to scan the ratings table
  @Column({ name: 'rating_half_stars_total', type: 'integer', default: 0 })
  ratingHalfStarsTotal: number;

  @Column({ name: 'rating_count', type: 'integer', default: 0 })
  ratingCount: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
