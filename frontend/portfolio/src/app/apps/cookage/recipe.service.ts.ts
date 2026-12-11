import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { lastValueFrom } from 'rxjs/internal/lastValueFrom';

export interface Lookups {
	actions: { name: string }[];
	ingredients: { name: string }[];
	units: { name: string; kilogramsPerUnit: number }[];
}

@Injectable({
	providedIn: 'root',
})
export class RecipeService {
	http: HttpClient = inject(HttpClient);
	loadedRecipes: any[] = [];

	async searchRecipes(query: string): Promise<any> {
		const recipes = await lastValueFrom(this.http.get(`${environment.cookageApiUrl}/search?q=${query}`));
		this.loadedRecipes = recipes as any[];
		return recipes;
	}

	getRecipe(id: number): Promise<any> {
		return lastValueFrom(this.http.get(`${environment.cookageApiUrl}/recipes/${id}`));
	}

	getLookups(): Promise<Lookups> {
		return lastValueFrom(this.http.get<Lookups>(`${environment.cookageApiUrl}/recipes/lookups`));
	}

	createRecipe(recipe: unknown): Promise<any> {
		return lastValueFrom(this.http.post(`${environment.cookageApiUrl}/recipes`, recipe));
	}

	imageUrl(recipeId: number, imageId: number): string {
		return `${environment.cookageApiUrl}/recipes/${recipeId}/images/${imageId}`;
	}

	// Placeholder until real authentication exists; sent as the X-User-Id header
	readonly currentUserId = 'demo';

	async deleteImage(recipeId: number, imageId: number): Promise<void> {
		await lastValueFrom(
			this.http.delete(`${environment.cookageApiUrl}/recipes/${recipeId}/images/${imageId}`, {
				headers: { 'X-User-Id': this.currentUserId },
			}),
		);
	}

	// XMLHttpRequest is used because HttpClient's fetch backend can't report upload progress
	uploadImage(recipeId: number, file: File, onProgress: (fraction: number) => void): Promise<any> {
		const form = new FormData();
		form.append('file', file);
		return new Promise((resolve, reject) => {
			const xhr = new XMLHttpRequest();
			xhr.open('POST', `${environment.cookageApiUrl}/recipes/${recipeId}/images`);
			xhr.setRequestHeader('X-User-Id', this.currentUserId);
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
