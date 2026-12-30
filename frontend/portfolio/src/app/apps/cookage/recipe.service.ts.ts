import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { lastValueFrom } from 'rxjs/internal/lastValueFrom';

export interface Lookups {
	actions: { name: string }[];
	ingredients: { name: string }[];
	units: { name: string; kilogramsPerUnit: number }[];
}

export interface IngredientSearchResult {
	id: string;
	name: string;
	energyPerKg: number | null;
}

export interface IngredientDetails extends IngredientSearchResult {
	isAllergen: boolean | null;
	components: IngredientComponent[];
	imageUpdatedAt: number | null;
	fatPer100g: number | null;
	saturatedFatPer100g: number | null;
	carbohydratesPer100g: number | null;
	sugarsPer100g: number | null;
	fibrePer100g: number | null;
	proteinPer100g: number | null;
	saltPer100g: number | null;
	aliases: string[];
	recipes: { id: string; name: string }[];
}

export interface IngredientComponent {
	id: string;
	name: string;
	isAllergen: boolean | null;
	containsAllergen: boolean | null;
}

export const INGREDIENT_NUTRIENTS: { label: string; key: keyof Pick<IngredientDetails,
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

@Injectable({
	providedIn: 'root',
})
export class RecipeService {
	http: HttpClient = inject(HttpClient);
	readonly loadedRecipes = signal<any[]>([]);
	readonly searchError = signal(false);

	async searchRecipes(query: string): Promise<any> {
		try {
			const recipes = await lastValueFrom(
				this.http.get<any[]>(`${environment.cookageApiUrl}/recipes/search`, { params: { q: query } }),
			);
			this.loadedRecipes.set(recipes);
			this.searchError.set(false);
			return recipes;
		} catch {
			this.searchError.set(true);
			this.loadedRecipes.set([]);
		}
	}

	getRecipe(id: string): Promise<any> {
		return lastValueFrom(this.http.get(`${environment.cookageApiUrl}/recipes/${id}`));
	}

	getLookups(): Promise<Lookups> {
		return lastValueFrom(this.http.get<Lookups>(`${environment.cookageApiUrl}/recipes/lookups`));
	}

	searchIngredients(query: string): Promise<IngredientSearchResult[]> {
		return lastValueFrom(
			this.http.get<IngredientSearchResult[]>(`${environment.cookageApiUrl}/ingredients/search`, {
				params: { q: query },
			}),
		);
	}

	getIngredient(id: string): Promise<IngredientDetails> {
		return lastValueFrom(
			this.http.get<IngredientDetails>(`${environment.cookageApiUrl}/ingredients/${id}`),
		);
	}

	async updateIngredient(
		id: string,
		update: { isAllergen: boolean | null; componentIds: string[] },
	): Promise<IngredientDetails> {
		return lastValueFrom(this.http.patch<IngredientDetails>(
			`${environment.cookageApiUrl}/ingredients/${id}`, update,
			{ headers: await this.userHeaders() },
		));
	}

	ingredientImageUrl(id: string, imageUpdatedAt: number): string {
		return `${environment.cookageApiUrl}/ingredients/${id}/image?v=${imageUpdatedAt}`;
	}

	async uploadIngredientImage(id: string, file: File): Promise<{ imageUpdatedAt: number }> {
		const form = new FormData();
		form.append('file', file);
		return lastValueFrom(this.http.post<{ imageUpdatedAt: number }>(
			`${environment.cookageApiUrl}/ingredients/${id}/image`, form,
			{ headers: await this.userHeaders() },
		));
	}

	createRecipe(recipe: unknown): Promise<any> {
		return lastValueFrom(this.http.post(`${environment.cookageApiUrl}/recipes`, recipe));
	}

	imageUrl(recipeId: string, imageId: string): string {
		return `${environment.cookageApiUrl}/recipes/${recipeId}/images/${imageId}`;
	}

	// Placeholder until real authentication exists. The backend generates the unguessable
	// user id (POST /users); it is kept in localStorage and sent as the X-User-Id header.
	currentUserId = '';
	currentUserName = '';

	async ensureUser(): Promise<void> {
		if (this.currentUserId || typeof localStorage === 'undefined') return;
		const stored = localStorage.getItem('cookage.user');
		if (stored) {
			try {
				const user = JSON.parse(stored);
				this.currentUserId = user.id;
				this.currentUserName = user.displayName;
				return;
			} catch {
				localStorage.removeItem('cookage.user');
			}
		}
		this.userRequest ??= lastValueFrom(
			this.http.post<{ id: string; displayName: string }>(`${environment.cookageApiUrl}/users`, {}),
		)
			.then((user) => {
				localStorage.setItem('cookage.user', JSON.stringify({ id: user.id, displayName: user.displayName }));
				this.currentUserId = user.id;
				this.currentUserName = user.displayName;
			})
			.finally(() => (this.userRequest = null));
		await this.userRequest;
	}
	private userRequest: Promise<void> | null = null;

	private async userHeaders(): Promise<{ 'X-User-Id': string }> {
		await this.ensureUser();
		return { 'X-User-Id': this.currentUserId };
	}

	async getRating(recipeId: string): Promise<{ average: number | null; count: number; mine: number | null }> {
		return lastValueFrom(
			this.http.get<{ average: number | null; count: number; mine: number | null }>(
				`${environment.cookageApiUrl}/recipes/${recipeId}/rating`,
				{ headers: await this.userHeaders() },
			),
		);
	}

	async rateRecipe(
		recipeId: string,
		stars: number,
	): Promise<{ average: number | null; count: number; mine: number | null }> {
		return lastValueFrom(
			this.http.put<{ average: number | null; count: number; mine: number | null }>(
				`${environment.cookageApiUrl}/recipes/${recipeId}/rating`,
				{ stars },
				{ headers: await this.userHeaders() },
			),
		);
	}

	async deleteImage(recipeId: string, imageId: string): Promise<void> {
		await lastValueFrom(
			this.http.delete(`${environment.cookageApiUrl}/recipes/${recipeId}/images/${imageId}`, {
				headers: await this.userHeaders(),
			}),
		);
	}

	// XMLHttpRequest is used because HttpClient's fetch backend can't report upload progress
	async uploadImage(recipeId: string, file: File, onProgress: (fraction: number) => void): Promise<any> {
		const headers = await this.userHeaders();
		const form = new FormData();
		form.append('file', file);
		return new Promise((resolve, reject) => {
			const xhr = new XMLHttpRequest();
			xhr.open('POST', `${environment.cookageApiUrl}/recipes/${recipeId}/images`);
			xhr.setRequestHeader('X-User-Id', headers['X-User-Id']);
			xhr.upload.onprogress = (event) => {
				if (event.lengthComputable) onProgress(event.loaded / event.total);
			};
			xhr.onload = () => {
				if (xhr.status >= 200 && xhr.status < 300) resolve(JSON.parse(xhr.responseText));
				else reject(new Error(`Upload failed with status ${xhr.status}`));
			};
			xhr.onerror = () => reject(new Error('Upload failed'));
			xhr.send(form);
		});
	}
}
