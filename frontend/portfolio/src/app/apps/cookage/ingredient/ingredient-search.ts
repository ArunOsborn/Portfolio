import { DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { useCookageTheme } from '../cookage-theme';
import { IngredientSearchResult, RecipeService } from '../recipe.service.ts';

@Component({
	selector: 'app-ingredient-search',
	imports: [DecimalPipe, FormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, RouterLink],
	templateUrl: './ingredient-search.html',
	styleUrl: './ingredient-search.scss',
})
export class IngredientSearch implements OnInit {
	private recipeService = inject(RecipeService);
	private latestSearch = 0;

	constructor() {
		useCookageTheme();
	}

	readonly query = signal('');
	readonly ingredients = signal<IngredientSearchResult[]>([]);
	readonly loading = signal(true);
	readonly error = signal<string | null>(null);

	ngOnInit(): void {
		void this.search();
	}

	async search(query = this.query()): Promise<void> {
		this.query.set(query);
		const searchId = ++this.latestSearch;
		this.loading.set(true);
		this.error.set(null);
		try {
			const ingredients = await this.recipeService.searchIngredients(query);
			if (searchId === this.latestSearch) this.ingredients.set(ingredients);
		} catch {
			if (searchId === this.latestSearch) {
				this.ingredients.set([]);
				this.error.set('Ingredients could not be loaded.');
			}
		} finally {
			if (searchId === this.latestSearch) this.loading.set(false);
		}
	}
}
