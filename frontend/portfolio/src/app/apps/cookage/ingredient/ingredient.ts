import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { useCookageTheme } from '../cookage-theme';
import { INGREDIENT_NUTRIENTS, IngredientDetails, IngredientSearchResult, RecipeService } from '../recipe.service.ts';
import { MatButtonModule } from '@angular/material/button';

@Component({
	selector: 'app-ingredient',
	imports: [DecimalPipe, ReactiveFormsModule, RouterLink, MatButtonModule],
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
	readonly editing = signal(false);
	readonly saving = signal(false);
	readonly saveError = signal<string | null>(null);
	readonly searching = signal(false);
	readonly searched = signal(false);
	readonly searchError = signal<string | null>(null);
	readonly searchResults = signal<IngredientSearchResult[]>([]);
	readonly selectedComponents = signal<{ id: string; name: string }[]>([]);
	readonly allergenControl = new FormControl<'unknown' | 'yes' | 'no'>('unknown', { nonNullable: true });
	readonly componentQuery = new FormControl('', { nonNullable: true });
	readonly availableResults = computed(() => {
		const selected = new Set(this.selectedComponents().map((component) => component.id));
		const ownId = this.ingredient()?.id;
		return this.searchResults().filter((result) => result.id !== ownId && !selected.has(result.id));
	});
	private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('componentSearch');
	private readonly editButton = viewChild<ElementRef<HTMLButtonElement>>('editButton');
	private loadVersion = 0;
	private searchVersion = 0;

	toggleEditing(): void {
		if (this.saving()) return;
		if (this.editing()) {
			this.closeEditor();
			return;
		}
		const ingredient = this.ingredient();
		if (!ingredient) return;
		this.allergenControl.setValue(ingredient.isAllergen === null ? 'unknown' : ingredient.isAllergen ? 'yes' : 'no');
		this.selectedComponents.set(ingredient.components.map(({ id, name }) => ({ id, name })));
		this.componentQuery.setValue('');
		this.searchResults.set([]);
		this.searched.set(false);
		this.searchError.set(null);
		this.saveError.set(null);
		this.editing.set(true);
	}

	closeEditor(): void {
		this.searchVersion++;
		this.searching.set(false);
		this.editing.set(false);
		this.editButton()?.nativeElement.focus();
	}

	clearSearch(): void {
		this.searchVersion++;
		this.searching.set(false);
		this.searched.set(false);
		this.searchResults.set([]);
		this.searchError.set(null);
	}

	async searchComponents(): Promise<void> {
		const query = this.componentQuery.value.trim();
		if (!query || this.searching() || this.saving()) return;
		const version = ++this.searchVersion;
		this.searching.set(true);
		this.searched.set(true);
		this.searchError.set(null);
		this.searchResults.set([]);
		try {
			const results = await this.recipeService.searchIngredients(query);
			if (version === this.searchVersion) this.searchResults.set(results);
		} catch {
			if (version === this.searchVersion) this.searchError.set('Ingredients could not be searched.');
		} finally {
			if (version === this.searchVersion) this.searching.set(false);
		}
	}

	addComponent(component: IngredientSearchResult): void {
		this.searchInput()?.nativeElement.focus();
		this.selectedComponents.update((components) => [...components, { id: component.id, name: component.name }]);
	}

	removeComponent(id: string): void {
		this.searchInput()?.nativeElement.focus();
		this.selectedComponents.update((components) => components.filter((component) => component.id !== id));
	}

	async saveDetails(): Promise<void> {
		const ingredient = this.ingredient();
		if (!ingredient || this.saving()) return;
		const version = this.loadVersion;
		const status = this.allergenControl.value;
		this.saveError.set(null);
		this.saving.set(true);
		try {
			const updated = await this.recipeService.updateIngredient(ingredient.id, {
				isAllergen: status === 'unknown' ? null : status === 'yes',
				componentIds: this.selectedComponents().map((component) => component.id),
			});
			if (version !== this.loadVersion) return;
			this.ingredient.set(updated);
			this.closeEditor();
		} catch (error) {
			if (version !== this.loadVersion) return;
			const message: unknown = error instanceof HttpErrorResponse ? error.error?.message : null;
			this.saveError.set(typeof message === 'string' ? message : 'Ingredient details could not be saved.');
		} finally {
			if (version === this.loadVersion) this.saving.set(false);
		}
	}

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
		const version = ++this.loadVersion;
		this.searchVersion++;
		this.searching.set(false);
		this.editing.set(false);
		this.saving.set(false);
		this.ingredient.set(null);
		this.error.set(null);
		if (!/^[A-Za-z0-9]{8}$/.test(id)) {
			this.error.set('Invalid ingredient id.');
			return;
		}

		try {
			const ingredient = await this.recipeService.getIngredient(id);
			if (version === this.loadVersion) this.ingredient.set(ingredient);
		} catch {
			if (version === this.loadVersion) this.error.set('Ingredient could not be loaded.');
		}
	}
}
