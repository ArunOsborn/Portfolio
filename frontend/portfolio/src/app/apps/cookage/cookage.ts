import { Component, inject, OnInit } from '@angular/core';
import { CookageSearchBar } from './cookage-search-bar/cookage-search-bar';
import { RecipeService } from './recipe.service.ts';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { Formatter } from '../../formatter';
import { RouterModule } from '@angular/router';
import { useCookageTheme } from './cookage-theme';

@Component({
	selector: 'app-cookage',
	imports: [CommonModule, CookageSearchBar, MatButtonModule, RouterModule],
	templateUrl: './cookage.html',
	styleUrl: './cookage.scss',
})
export class Cookage implements OnInit {
	recipeService: RecipeService = inject(RecipeService);
	formatterService: Formatter = inject(Formatter);

	constructor() {
		useCookageTheme();
	}

	ngOnInit(): void {
		this.recipeService.searchRecipes('');
	}

	firstLine(text: string | null): string {
		return text?.trim().split(/\r?\n/)[0] ?? '';
	}
}
