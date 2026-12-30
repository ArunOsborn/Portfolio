import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { IngredientDetails, IngredientSearchResult, RecipeService } from '../recipe.service.ts';
import { Ingredient } from './ingredient';
import { vi } from 'vitest';

describe('Ingredient', () => {
	let fixture: ComponentFixture<Ingredient>;
	const uploadIngredientImage = vi.fn<(id: string, file: File) => Promise<{ imageUpdatedAt: number }>>();
	const searchIngredients = vi.fn<(query: string) => Promise<IngredientSearchResult[]>>();
	const updateIngredient = vi.fn<(id: string, update: { isAllergen: boolean | null; componentIds: string[] }) => Promise<IngredientDetails>>();
	const ingredient: IngredientDetails = {
		id: 'abcd1234',
		name: 'Flour',
		isAllergen: null,
		components: [],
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
		searchIngredients.mockReset();
		updateIngredient.mockReset();
		await TestBed.configureTestingModule({
			imports: [Ingredient],
			providers: [
				provideRouter([]),
				{ provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ ingredientId: ingredient.id })) } },
				{ provide: RecipeService, useValue: {
					getIngredient: () => Promise.resolve(ingredient),
					uploadIngredientImage,
					searchIngredients,
					updateIngredient,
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

	it('highlights direct and nested allergens and identifies incomplete information', () => {
		fixture.componentInstance.ingredient.set({
			...ingredient,
			components: [
				{ id: 'milk0001', name: 'Milk', isAllergen: true, containsAllergen: true },
				{ id: 'cream001', name: 'Cream', isAllergen: false, containsAllergen: true },
				{ id: 'oil00001', name: 'Oil', isAllergen: null, containsAllergen: null },
				{ id: 'salt0001', name: 'Salt', isAllergen: false, containsAllergen: false },
			],
		});
		fixture.detectChanges();
		const items: HTMLLIElement[] = Array.from(fixture.nativeElement.querySelectorAll('.component-list li'));
		expect(items[0].querySelector('strong')?.textContent).toContain('(allergen)');
		expect(items[1].querySelector('strong')?.textContent).toContain('(contains a known allergen)');
		expect(items[2].textContent).toContain('allergen information incomplete');
		expect(items[2].querySelector('strong')).toBeNull();
		expect(items[3].querySelector('strong')).toBeNull();
		expect(items[0].querySelector('a')?.getAttribute('href')).toBe('/cookage/ingredient/milk0001');
	});

	it('searches, edits, and saves an allergen status and component list', async () => {
		const component = fixture.componentInstance;
		searchIngredients.mockResolvedValue([
			{ id: 'milk0001', name: 'Milk', energyPerKg: null },
			{ id: ingredient.id, name: ingredient.name, energyPerKg: null },
		]);
		updateIngredient.mockResolvedValue({
			...ingredient, isAllergen: true,
			components: [{ id: 'milk0001', name: 'Milk', isAllergen: true, containsAllergen: true }],
		});
		fixture.nativeElement.querySelector('[aria-controls="ingredient-details-editor"]').click();
		fixture.detectChanges();
		component.allergenControl.setValue('yes');
		component.componentQuery.setValue('milk');
		await component.searchComponents();
		fixture.detectChanges();
		expect(fixture.nativeElement.querySelectorAll('[aria-label="Ingredient search results"] li')).toHaveLength(1);
		fixture.nativeElement.querySelector('[aria-label="Add Milk"]').click();
		fixture.detectChanges();
		await component.saveDetails();
		fixture.detectChanges();
		expect(updateIngredient).toHaveBeenCalledWith(ingredient.id, { isAllergen: true, componentIds: ['milk0001'] });
		expect(fixture.nativeElement.querySelector('.component-list strong').textContent).toContain('Milk');
		expect(component.editing()).toBe(false);
	});

	it('reports search and save failures without discarding edits', async () => {
		const component = fixture.componentInstance;
		component.toggleEditing();
		component.componentQuery.setValue('milk');
		searchIngredients.mockRejectedValue(new Error('offline'));
		await component.searchComponents();
		expect(component.searchError()).toBe('Ingredients could not be searched.');
		component.allergenControl.setValue('yes');
		updateIngredient.mockRejectedValue(new Error('offline'));
		await component.saveDetails();
		expect(component.saveError()).toBe('Ingredient details could not be saved.');
		expect(component.editing()).toBe(true);
		expect(component.allergenControl.value).toBe('yes');
	});

	it('ignores a search response after the search text changes', async () => {
		const component = fixture.componentInstance;
		let resolveSearch!: (results: IngredientSearchResult[]) => void;
		searchIngredients.mockReturnValue(new Promise((resolve) => { resolveSearch = resolve; }));
		component.toggleEditing();
		component.componentQuery.setValue('milk');
		const pending = component.searchComponents();
		component.componentQuery.setValue('salt');
		component.clearSearch();
		resolveSearch([{ id: 'milk0001', name: 'Milk', energyPerKg: null }]);
		await pending;
		expect(component.searchResults()).toEqual([]);
		expect(component.searched()).toBe(false);
	});
});
