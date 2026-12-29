import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { IngredientDetails, RecipeService } from '../recipe.service.ts';
import { Ingredient } from './ingredient';
import { vi } from 'vitest';

describe('Ingredient', () => {
	let fixture: ComponentFixture<Ingredient>;
	const uploadIngredientImage = vi.fn<(id: string, file: File) => Promise<{ imageUpdatedAt: number }>>();
	const ingredient: IngredientDetails = {
		id: 'abcd1234',
		name: 'Flour',
		energyPerKg: null,
		imageUpdatedAt: null,
		fatPer100g: null,
		saturatedFatPer100g: null,
		carbohydratesPer100g: null,
		sugarsPer100g: null,
		fibrePer100g: null,
		proteinPer100g: null,
		saltPer100g: null,
		aliases: [],
		recipes: [],
	};

	beforeEach(async () => {
		uploadIngredientImage.mockReset();
		await TestBed.configureTestingModule({
			imports: [Ingredient],
			providers: [
				provideRouter([]),
				{ provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ ingredientId: ingredient.id })) } },
				{ provide: RecipeService, useValue: {
					getIngredient: () => Promise.resolve(ingredient),
					uploadIngredientImage,
					ingredientImageUrl: (id: string, version: number) => `/ingredients/${id}/image?v=${version}`,
				} },
			],
		}).compileComponents();
		fixture = TestBed.createComponent(Ingredient);
		fixture.detectChanges();
		await fixture.whenStable();
		fixture.detectChanges();
	});

	it('shows unknown for every missing nutrition value', () => {
		const rows: HTMLTableRowElement[] = Array.from(fixture.nativeElement.querySelectorAll('tbody tr'));
		expect(rows).toHaveLength(8);
		for (const row of rows) expect(row.cells[1].textContent?.trim()).toBe('Unknown');
	});

	it('converts energy to per 100 g and displays nutrient values including zero', () => {
		fixture.componentInstance.ingredient.set({
			...ingredient,
			energyPerKg: 1_673_600,
			fatPer100g: 0,
			saturatedFatPer100g: 1.2,
			carbohydratesPer100g: 20,
			sugarsPer100g: 2,
			fibrePer100g: 3,
			proteinPer100g: 4,
			saltPer100g: 0.1,
		});
		fixture.detectChanges();
		const rows: HTMLTableRowElement[] = Array.from(fixture.nativeElement.querySelectorAll('tbody tr'));
		expect(rows.map((row) => row.cells[1].textContent?.trim().replace(/\s+/g, ' '))).toEqual([
			'167.36 kJ / 40 kcal', '0 g', '1.2 g', '20 g', '2 g', '3 g', '4 g', '0.1 g',
		]);
	});

	it('shows an uploaded image and reports upload failures', async () => {
		const input: HTMLInputElement = fixture.nativeElement.querySelector('input[type=file]');
		const file = new File(['image'], 'carrot.png', { type: 'image/png' });
		Object.defineProperty(input, 'files', { configurable: true, value: [file] });
		uploadIngredientImage.mockResolvedValueOnce({ imageUpdatedAt: 123 });
		input.dispatchEvent(new Event('change'));
		await vi.waitFor(() => expect(fixture.componentInstance.ingredient()?.imageUpdatedAt).toBe(123));
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('.ingredient-image').getAttribute('src'))
			.toBe('/ingredients/abcd1234/image?v=123');
		expect(uploadIngredientImage).toHaveBeenCalledWith('abcd1234', file);

		uploadIngredientImage.mockRejectedValueOnce(new Error('offline'));
		input.dispatchEvent(new Event('change'));
		await vi.waitFor(() => expect(fixture.componentInstance.uploadError()).not.toBeNull());
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('could not be uploaded');
	});
});
