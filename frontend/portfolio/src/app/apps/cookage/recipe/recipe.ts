import { useCookageTheme } from '../cookage-theme';
import { Component, inject, OnInit, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { RecipeService } from '../recipe.service.ts';
import { RecipeStepsListView } from './recipe-steps-list-view/recipe-steps-list-view';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatDialog } from '@angular/material/dialog';
import { RecipeImagesDialog } from './recipe-images-dialog/recipe-images-dialog';
import { ConfirmationDialog } from '../confirmation-dialog/confirmation-dialog';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-recipe',
  imports: [DecimalPipe, RouterLink, RecipeStepsListView, MatButtonModule, MatIconModule, MatProgressSpinnerModule, MatExpansionModule],
  templateUrl: './recipe.html',
  styleUrl: './recipe.scss',
})
export class Recipe implements OnInit {
  private route = inject(ActivatedRoute);
  private recipeService = inject(RecipeService);
  private dialog = inject(MatDialog);

  constructor() {
  	useCookageTheme();
  }

  imageUrl(imageId: string): string {
    return this.recipeService.imageUrl(this.recipe().id, imageId);
  }

  canDelete(image: any): boolean {
    return image.userId === this.recipeService.currentUserId;
  }

  async removeImage(imageId: string): Promise<boolean> {
    const dialogRef = this.dialog.open<ConfirmationDialog, unknown, boolean>(ConfirmationDialog);
    dialogRef.componentRef?.setInput(
      'query',
      `Are you sure you want to remove this image from ${this.recipe().name}?`,
    );
    if (!(await firstValueFrom(dialogRef.afterClosed()))) return false;

    this.uploadError.set(null);
    try {
      await this.recipeService.deleteImage(this.recipe().id, imageId);
      this.recipe.update((recipe) => ({
        ...recipe,
        images: recipe.images.filter((image: any) => image.id !== imageId),
      }));
      return true;
    } catch {
      this.uploadError.set('Image could not be removed.');
      return false;
    }
  }

  openAllImages(): void {
    const recipe = this.recipe();
    this.dialog.open(RecipeImagesDialog, {
      data: {
        name: recipe.name,
        images: recipe.images.slice(3).map((image: any) => ({
          id: image.id,
          url: this.imageUrl(image.id),
          canDelete: this.canDelete(image),
        })),
        remove: (imageId: string) => this.removeImage(imageId),
      },
    });
  }

  uploadProgress = signal<number | null>(null);
  uploadError = signal<string | null>(null);

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.uploadProgress() !== null) return;
    this.uploadError.set(null);
    this.uploadProgress.set(0);
    try {
      const image = await this.recipeService.uploadImage(this.recipe().id, file, (fraction) =>
        this.uploadProgress.set(fraction),
      );
      this.recipe.update((recipe) => ({ ...recipe, images: [...(recipe.images ?? []), image] }));
    } catch {
      this.uploadError.set('Image could not be uploaded.');
    } finally {
      this.uploadProgress.set(null);
    }
  }

  recipe = signal<any>(null);
  rating = signal<{ average: number | null; count: number; mine: number | null }>({
  	average: null,
  	count: 0,
  	mine: null,
  });
  ratingError = signal<string | null>(null);
  readonly starSlots = [1, 2, 3, 4, 5];
  private ratingPending = false;

  hoverValue = signal<number | null>(null);

  private starValue(slot: number, event: MouseEvent): number {
  	const { left, width } = (event.currentTarget as HTMLElement).getBoundingClientRect();
  	return event.clientX - left < width / 2 ? slot - 0.5 : slot;
  }

  hover(slot: number, event: MouseEvent): void {
  	this.hoverValue.set(this.starValue(slot, event));
  }

  // Icon for a star slot: previews the hovered value, else the user's rating, else the mean
  starIcon(slot: number): string {
  	const value = this.hoverValue() ?? this.rating().mine ?? this.rating().average ?? 0;
  	if (value >= slot) return 'star';
  	if (value >= slot - 0.5) return 'star_half';
  	return 'star_border';
  }

  // Clicking the left half of a star gives a half star
  async rate(slot: number, event: MouseEvent): Promise<void> {
  	if (this.ratingPending) return;
  	const stars = this.starValue(slot, event);
  	this.ratingPending = true;
  	this.ratingError.set(null);
  	try {
  		this.rating.set(await this.recipeService.rateRecipe(this.recipe().id, stars));
  	} catch {
  		this.ratingError.set('Rating could not be saved.');
  	} finally {
  		this.ratingPending = false;
  	}
  }
  ingredients = signal<{ id: string; name: string; quantity: number; unit: string; energyPerKg: number | null }[]>([]);
  error = signal<string | null>(null);

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => this.load(params.get('recipeId') ?? ''));
  }

  private async load(id: string): Promise<void> {
    this.recipe.set(null);
    this.error.set(null);
    if (!/^[A-Za-z0-9]{8}$/.test(id)) {
      this.error.set('Invalid recipe id.');
      return;
    }
    try {
      await this.recipeService.ensureUser();
      const recipe = await this.recipeService.getRecipe(id);
      this.recipe.set(recipe);
      this.ingredients.set(this.mergeIngredients(recipe));
      this.recipeService
      	.getRating(id)
      	.then((rating) => this.rating.set(rating))
      	.catch(() => undefined);
    } catch {
      this.error.set('Recipe could not be loaded.');
    }
  }

  // Combines the same ingredient used across steps into a single line
  private mergeIngredients(recipe: any) {
    const merged = new Map<string, { id: string; name: string; quantity: number; unit: string; energyPerKg: number | null }>();
    for (const step of recipe.steps ?? []) {
      for (const entry of step.ingredients ?? []) {
        const key = `${entry.ingredient.id}-${entry.unit.id}`;
        const existing = merged.get(key);
        if (existing) {
          existing.quantity += entry.quantity;
        } else {
          merged.set(key, {
            id: entry.ingredient.id,
            name: entry.ingredient.name,
            quantity: entry.quantity,
            unit: entry.unit.name,
            energyPerKg: entry.ingredient.energyPerKg ?? null,
          });
        }
      }
    }
    return [...merged.values()];
  }
}
