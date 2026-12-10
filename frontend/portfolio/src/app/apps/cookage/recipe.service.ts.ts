import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { lastValueFrom } from 'rxjs/internal/lastValueFrom';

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

	imageUrl(recipeId: number, imageId: number): string {
		return `${environment.cookageApiUrl}/recipes/${recipeId}/images/${imageId}`;
	}

	uploadImage(recipeId: number, file: File): Promise<any> {
		const form = new FormData();
		form.append('file', file);
		return lastValueFrom(this.http.post(`${environment.cookageApiUrl}/recipes/${recipeId}/images`, form));
	}
}
