import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Lookups, RecipeService } from '../../recipe.service.ts';
import { NewRecipe } from './new-recipe';

describe('NewRecipe ingredient suggestions', () => {
	let component: NewRecipe;
	let fixture: ComponentFixture<NewRecipe>;
	let dialogOptions: unknown;
	const lookups: Lookups = {
		actions: [],
		ingredients: [{ name: 'flour' }, { name: 'olive oil' }],
		units: [{ name: 'cup', kilogramsPerUnit: 0.24 }],
	};

	beforeEach(async () => {
		dialogOptions = undefined;
		await TestBed.configureTestingModule({
			imports: [NewRecipe],
			providers: [
				provideRouter([]),
				{ provide: RecipeService, useValue: { getLookups: () => Promise.resolve(lookups) } },
				{
					provide: MatDialog,
					useValue: {
						open: (_component: unknown, options: unknown) => {
							dialogOptions = options;
							return { afterClosed: () => of(null) };
						},
					},
				},
			],
		}).compileComponents();

		fixture = TestBed.createComponent(NewRecipe);
		component = fixture.componentInstance;
		fixture.detectChanges();
		await fixture.whenStable();
		component.lookups.set(lookups);
	});

	it('suggests matching ingredients but excludes ones already selected', () => {
		expect(component.suggestedIngredients('Fold the flour into the olive oil.', [])).toEqual(['flour', 'olive oil']);
		expect(
			component.suggestedIngredients('Fold the flour into the olive oil.', [
				{ name: 'flour', quantity: 1, unit: lookups.units[0] },
			]),
		).toEqual(['olive oil']);
	});

	it('prefills a nearby known unit and mixed-fraction quantity', () => {
		const row = component.steps()[0];
		row.instruction = 'Add 1 ½ cups of flour.';

		component.suggestIngredient(row, 'flour');

		expect(dialogOptions).toEqual({
			data: {
				ingredientName: 'flour',
				units: lookups.units,
				quantity: 1.5,
				unitName: 'cup',
			},
		});
	});
});
