import { Column, Entity, OneToMany, PrimaryColumn } from 'typeorm';
import { RecipeImage } from './recipe-image.entity';

@Entity({ name: 'users' })
export class User {
  // Random UUID from generateUserId(); never derived from user data
  @PrimaryColumn({ type: 'varchar', length: 36 })
  id: string;

  @Column({ unique: true })
  username: string;

  @Column({ name: 'display_name' })
  displayName: string;

  @Column({ type: 'text', unique: true, nullable: true })
  email: string | null;

  @OneToMany(() => RecipeImage, (image) => image.user)
  images: RecipeImage[];
}
