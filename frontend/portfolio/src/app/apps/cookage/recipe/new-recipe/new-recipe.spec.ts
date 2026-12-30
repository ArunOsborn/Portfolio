import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { Lookups, RecipeService } from '../../recipe.service.ts';
import { NewRecipe } from './new-recipe';

describe('NewRecipe ingredient suggestions', () => {
	let component: NewRecipe;
	let fixture: ComponentFixture<NewRecipe>;
	let dialogOptions: unknown;
	let dialogResult: unknown;
	const uploadImage = vi.fn().mockResolvedValue({ id: 'image001' });
	const lookups: Lookups = {
		actions: [],
		ingredients: [{ name: 'flour' }, { name: 'olive oil' }],
		units: [{ name: 'cup', kilogramsPerUnit: 0.24 }],
	};

	beforeEach(async () => {
		dialogOptions = undefined;
		dialogResult = null;
		uploadImage.mockClear();
		await TestBed.configureTestingModule({
			imports: [NewRecipe],
			providers: [
				provideRouter([]),
				{ provide: RecipeService, useValue: {
					getLookups: () => Promise.resolve(lookups),
					ensureUser: () => Promise.resolve(),
					createRecipe: () => Promise.resolve({ id: 'recipe01' }),
					currentUserName: 'Test',
					uploadImage,
				} },
				{
					provide: MatDialog,
					useValue: {
						open: (_component: unknown, options: unknown) => {
							dialogOptions = options;
							return { afterClosed: () => of(dialogResult) };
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

	it('previews and uploads clipboard images when saving', async () => {
		const image = new File(['image'], 'clipboard.png', { type: 'image/png' });
		dialogResult = [image];
		const createObjectURL = vi.fn().mockReturnValue('blob:preview');
		const revokeObjectURL = vi.fn();
		const original = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
		const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
		Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
		Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
		const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
		try {
			await component.addImages();
			expect(dialogOptions).toEqual({ data: { multiple: true } });
			expect(component.images()).toEqual([{ file: image, previewUrl: 'blob:preview' }]);
			expect(createObjectURL).toHaveBeenCalledWith(image);
			component.name.set('Soup');
			component.steps()[0].instruction = 'Mix.';
			await component.save();
			expect(uploadImage).toHaveBeenCalledWith('recipe01', image, expect.any(Function));
			expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview');
			expect(navigate).toHaveBeenCalledWith(['/apps/cookage/recipe', 'recipe01']);
		} finally {
			navigate.mockRestore();
			if (original) Object.defineProperty(URL, 'createObjectURL', original);
			else Reflect.deleteProperty(URL, 'createObjectURL');
			if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
			else Reflect.deleteProperty(URL, 'revokeObjectURL');
		}
	});
});
