import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { useCookageTheme } from '../cookage-theme';
import { INGREDIENT_NUTRIENTS, IngredientDetails, RecipeService } from '../recipe.service.ts';
import { MatButtonModule } from '@angular/material/button';

@Component({
	selector: 'app-ingredient',
	imports: [DecimalPipe, RouterLink, MatButtonModule],
	changeDetection: ChangeDetectionStrategy.OnPush,
	templateUrl: './ingredient.html',
	styleUrl: './ingredient.scss',
})
export class Ingredient implements OnInit {
	private route = inject(ActivatedRoute);
	private recipeService = inject(RecipeService);

	constructor() {
		useCookageTheme();
	}

	readonly ingredient = signal<IngredientDetails | null>(null);
	readonly error = signal<string | null>(null);
	readonly nutrients = INGREDIENT_NUTRIENTS;
	readonly uploading = signal(false);
	readonly uploadError = signal<string | null>(null);

	imageUrl(id: string, imageUpdatedAt: number): string {
		return this.recipeService.ingredientImageUrl(id, imageUpdatedAt);
	}

	async uploadImage(event: Event): Promise<void> {
		const input = event.target as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		const ingredient = this.ingredient();
		if (!file || !ingredient || this.uploading()) return;
		this.uploadError.set(null);
		this.uploading.set(true);
		try {
			const { imageUpdatedAt } = await this.recipeService.uploadIngredientImage(ingredient.id, file);
			this.ingredient.update((current) => current?.id === ingredient.id ? { ...current, imageUpdatedAt } : current);
		} catch {
			this.uploadError.set('Ingredient image could not be uploaded.');
		} finally {
			this.uploading.set(false);
		}
	}

	ngOnInit(): void {
		this.route.paramMap.subscribe((params) => void this.load(params.get('ingredientId') ?? ''));
	}

	private async load(id: string): Promise<void> {
		this.ingredient.set(null);
		this.error.set(null);
		if (!/^[A-Za-z0-9]{8}$/.test(id)) {
			this.error.set('Invalid ingredient id.');
			return;
		}

		try {
			this.ingredient.set(await this.recipeService.getIngredient(id));
		} catch {
			this.error.set('Ingredient could not be loaded.');
		}
	}
}
