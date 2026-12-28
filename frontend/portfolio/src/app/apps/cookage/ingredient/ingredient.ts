import { DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { useCookageTheme } from '../cookage-theme';
import { IngredientDetails, RecipeService } from '../recipe.service.ts';

@Component({
	selector: 'app-ingredient',
	imports: [DecimalPipe, RouterLink],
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
	readonly nutrients: { label: string; key: keyof Pick<IngredientDetails,
		'fatPer100g' | 'saturatedFatPer100g' | 'carbohydratesPer100g' | 'sugarsPer100g' |
		'fibrePer100g' | 'proteinPer100g' | 'saltPer100g'> }[] = [
		{ label: 'Fat', key: 'fatPer100g' },
		{ label: 'of which saturates', key: 'saturatedFatPer100g' },
		{ label: 'Carbohydrates', key: 'carbohydratesPer100g' },
		{ label: 'of which sugars', key: 'sugarsPer100g' },
		{ label: 'Fibre', key: 'fibrePer100g' },
		{ label: 'Protein', key: 'proteinPer100g' },
		{ label: 'Salt', key: 'saltPer100g' },
	];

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
