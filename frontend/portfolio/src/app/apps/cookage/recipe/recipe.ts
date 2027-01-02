import { useCookageTheme } from '../cookage-theme';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { INGREDIENT_NUTRIENTS, IngredientDetails, RecipeService } from '../recipe.service.ts';
import { RecipeStepsListView } from './recipe-steps-list-view/recipe-steps-list-view';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatDialog } from '@angular/material/dialog';
import { RecipeImagesDialog } from './recipe-images-dialog/recipe-images-dialog';
import { ConfirmationDialog } from '../confirmation-dialog/confirmation-dialog';
import { firstValueFrom } from 'rxjs';
import { MatCardModule } from '@angular/material/card';
import { ImageSourceDialog, ImageSourceDialogData } from './image-source-dialog';
import { MatTooltipModule } from '@angular/material/tooltip';

@Component({
  selector: 'app-recipe',
  imports: [DecimalPipe, RouterLink, RecipeStepsListView, MatButtonModule, MatIconModule, MatProgressSpinnerModule, MatExpansionModule, MatCardModule, MatTooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closeIngredientCard()' },
  templateUrl: './recipe.html',
  styleUrl: './recipe.scss',
})
export class Recipe implements OnInit {
  private route = inject(ActivatedRoute);
  private recipeService = inject(RecipeService);
  private dialog = inject(MatDialog);
  private destroyRef = inject(DestroyRef);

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

  async addImage(): Promise<void> {
    if (this.uploadProgress() !== null) return;
    const recipeId = this.recipe().id;
    const dialogRef = this.dialog.open<ImageSourceDialog, ImageSourceDialogData, File[]>(
      ImageSourceDialog, { data: { multiple: false } },
    );
    const files = await firstValueFrom(dialogRef.afterClosed());
    const file = files?.[0];
    if (!file || this.destroyRef.destroyed || this.recipe()?.id !== recipeId || this.uploadProgress() !== null) return;
    this.uploadError.set(null);
    this.uploadProgress.set(0);
    try {
      const image = await this.recipeService.uploadImage(recipeId, file, (fraction) =>
        this.uploadProgress.set(fraction),
      );
      this.recipe.update((recipe) => recipe?.id === recipeId
        ? { ...recipe, images: [...(recipe.images ?? []), image] }
        : recipe);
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
  ingredients = signal<{ id: string; name: string; quantity: number; unit: string; energyPerKg: number | null; containsAllergen: boolean }[]>([]);
  // ingredients = signal<{ displayText: string; name: string; energyPerKg: number | null }[]>([]);
  error = signal<string | null>(null);

  readonly nutrients = INGREDIENT_NUTRIENTS;
  readonly activeIngredientIndex = signal<number | null>(null);
  readonly ingredientDetails = signal<IngredientDetails | null>(null);
  readonly ingredientError = signal<string | null>(null);
  readonly cardPosition = signal({ left: 8, top: 8, bridgeHeight: 0, flipped: false });
  private readonly ingredientCache = new Map<string, IngredientDetails>();
  private readonly ingredientRequests = new Map<string, Promise<IngredientDetails>>();
  private hoveredIndex: number | null = null;
  private focusedIndex: number | null = null;

  showIngredient(id: string, index: number, event: MouseEvent | FocusEvent): void {
    if (event.type === 'mouseenter') this.hoveredIndex = index;
    else this.focusedIndex = index;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.positionIngredientCard(
      event instanceof MouseEvent ? event.clientX : rect.right,
      event instanceof MouseEvent ? event.clientY : rect.top,
    );
    this.activeIngredientIndex.set(index);
    this.ingredientError.set(null);
    const cached = this.ingredientCache.get(id);
    this.ingredientDetails.set(cached ?? null);
    if (cached) return;

    let request = this.ingredientRequests.get(id);
    if (!request) {
      request = this.recipeService.getIngredient(id);
      this.ingredientRequests.set(id, request);
    }
    request.then((details) => {
      this.ingredientCache.set(id, details);
      if (this.activeIngredientIndex() === index && this.ingredients()[index]?.id === id) {
        this.ingredientDetails.set(details);
      }
    }).catch(() => {
      if (this.activeIngredientIndex() === index && this.ingredients()[index]?.id === id) {
        this.ingredientError.set('Ingredient details could not be loaded.');
      }
    }).finally(() => {
      if (this.ingredientRequests.get(id) === request) this.ingredientRequests.delete(id);
    });
  }

  moveIngredientCard(event: MouseEvent): void {
    if ((event.target as HTMLElement).closest('.ingredient-card-wrapper')) return;
    this.positionIngredientCard(event.clientX, event.clientY);
  }

  private positionIngredientCard(x: number, y: number): void {
    const width = Math.min(320, window.innerWidth - 16);
    const flipped = x + 16 + width > window.innerWidth - 8;
    const top = Math.max(8, Math.min(y, window.innerHeight - 360));
    this.cardPosition.set({
      left: Math.max(8, Math.min(flipped ? x - width - 16 : x + 16, window.innerWidth - width - 8)),
      top,
      bridgeHeight: Math.max(0, y - top + 8),
      flipped,
    });
  }

  leaveIngredient(index: number, kind: 'hover' | 'focus'): void {
    if (kind === 'hover' && this.hoveredIndex === index) this.hoveredIndex = null;
    if (kind === 'focus' && this.focusedIndex === index) this.focusedIndex = null;
    if (this.activeIngredientIndex() === index && this.hoveredIndex !== index && this.focusedIndex !== index) {
      this.closeIngredientCard();
    }
  }

  closeIngredientCard(): void {
    this.activeIngredientIndex.set(null);
  }

  ingredientImageUrl(id: string, imageUpdatedAt: number): string {
    return this.recipeService.ingredientImageUrl(id, imageUpdatedAt);
  }

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => this.load(params.get('recipeId') ?? ''));
  }

  private async load(id: string): Promise<void> {
    this.recipe.set(null);
    this.closeIngredientCard();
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
    if (recipe.ingredients?.length) {
      return recipe.ingredients.map((entry: any) => ({
        displayText: entry.rawText,
        name: entry.ingredient?.name ?? entry.rawText,
        energyPerKg: entry.ingredient?.energyPerKg ?? null,
      }));
    }
    const merged = new Map<string, { id: string; name: string; quantity: number; unit: string; energyPerKg: number | null; containsAllergen: boolean }>();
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
            containsAllergen: entry.ingredient.containsAllergen === true,
          });
        }
      }
    }
    return [...merged.values()].map((entry) => ({
      displayText: `${entry.quantity} ${entry.unit}${entry.quantity > 1 ? 's' : ''} ${entry.name}`,
      name: entry.name,
      energyPerKg: entry.energyPerKg,
    }));
  }
}
