import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { IngredientDetails, RecipeService } from '../recipe.service.ts';
import { Recipe } from './recipe';

describe('Recipe ingredient card', () => {
  let fixture: ComponentFixture<Recipe>;
  const details: IngredientDetails = {
    id: 'abcd1234', name: 'Carrot', isAllergen: null, components: [], energyPerKg: 1673600, imageUpdatedAt: 123,
    fatPer100g: 0, saturatedFatPer100g: null, carbohydratesPer100g: 9.6,
    sugarsPer100g: 4.7, fibrePer100g: 2.8, proteinPer100g: 0.9,
    saltPer100g: 0.1, aliases: [], recipes: [],
  };
  const getIngredient = vi.fn<(id: string) => Promise<IngredientDetails>>();
  const uploadImage = vi.fn<(id: string, file: File, progress: (fraction: number) => void) => Promise<{ id: string }>>();

  let extraIngredients: unknown[] = [];

  beforeEach(async () => {
    getIngredient.mockReset().mockResolvedValue(details);
    uploadImage.mockReset().mockResolvedValue({ id: 'image001' });
    await TestBed.configureTestingModule({
      imports: [Recipe],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ recipeId: 'recipe01' })) } },
        { provide: RecipeService, useValue: {
          ensureUser: () => Promise.resolve(),
          getRecipe: () => Promise.resolve({
            id: 'recipe01', name: 'Soup', images: [],
            steps: [{ id: 'step0001', instruction: 'Add carrot.', ingredients: [
              { ingredient: details, quantity: 1, unit: { id: 'unit0001', name: 'gram' } },
              ...extraIngredients,
            ] }],
          }),
          getRating: () => Promise.resolve({ average: null, count: 0, mine: null }),
          getIngredient,
          uploadImage,
          imageUrl: (id: string, imageId: string) => `/recipes/${id}/images/${imageId}`,
          ingredientImageUrl: (id: string, version: number) => `/ingredients/${id}/image?v=${version}`,
        } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Recipe);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.recipe()).not.toBeNull());
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('shows nutrition and image on hover and closes when the pointer leaves', async () => {
    const item: HTMLElement = fixture.nativeElement.querySelector('.ingredients li');
    item.dispatchEvent(new MouseEvent('mouseenter', { clientX: 100, clientY: 100 }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const card: HTMLElement = fixture.nativeElement.querySelector('[role=tooltip]');
    expect(card.textContent).toContain('167.36 kJ / 40 kcal');
    expect(card.textContent).toContain('0 g');
    expect(card.textContent).toContain('Unknown');
    expect(card.querySelector('img')?.getAttribute('src')).toBe('/ingredients/abcd1234/image?v=123');
    expect(fixture.componentInstance.cardPosition().left).toBe(116);
    item.dispatchEvent(new MouseEvent('mouseleave'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=tooltip]')).toBeNull();
    item.dispatchEvent(new MouseEvent('mouseenter'));
    expect(getIngredient).toHaveBeenCalledTimes(1);
  });

  it('supports focus and Escape, and reports request failures', async () => {
    getIngredient.mockRejectedValue(new Error('offline'));
    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('.ingredients a');
    link.dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.ingredientError()).not.toBeNull());
    await fixture.whenStable();
    fixture.detectChanges();
    expect(link.getAttribute('aria-describedby')).toBe('ingredient-card-0');
    expect(fixture.nativeElement.querySelector('[role=tooltip]').textContent).toContain('could not be loaded');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=tooltip]')).toBeNull();
  });

  it('does not show an earlier response after moving to another ingredient', async () => {
    let resolveFirst!: (value: IngredientDetails) => void;
    getIngredient.mockImplementation((id) => id === details.id
      ? new Promise((resolve) => { resolveFirst = resolve; })
      : Promise.resolve({ ...details, id, name: 'Onion', imageUpdatedAt: null }));
    fixture.componentInstance.ingredients.update((items) => [
      ...items, { id: 'onion001', name: 'Onion', quantity: 1, unit: 'gram', energyPerKg: null, containsAllergen: false },
    ]);
    fixture.detectChanges();
    const items: NodeListOf<HTMLElement> = fixture.nativeElement.querySelectorAll('.ingredients li');
    items[0].dispatchEvent(new MouseEvent('mouseenter'));
    items[0].dispatchEvent(new MouseEvent('mouseleave'));
    items[1].dispatchEvent(new MouseEvent('mouseenter'));
    await vi.waitFor(() => expect(fixture.componentInstance.ingredientDetails()?.name).toBe('Onion'));
    resolveFirst(details);
    await Promise.resolve();
    fixture.detectChanges();
    expect(fixture.componentInstance.ingredientDetails()?.name).toBe('Onion');
    expect(fixture.nativeElement.querySelector('[role=tooltip]').textContent).toContain('No image available');
  });

  it('bolds only ingredients that are or contain allergens', async () => {
    extraIngredients = [{
      ingredient: { id: 'sauce001', name: 'Sauce', containsAllergen: true },
      quantity: 1, unit: { id: 'unit0001', name: 'gram' },
    }];
    fixture.componentInstance.ngOnInit();
    await vi.waitFor(() => expect(fixture.componentInstance.ingredients()).toHaveLength(2));
    extraIngredients = [];
    fixture.detectChanges();
    const links: NodeListOf<HTMLAnchorElement> = fixture.nativeElement.querySelectorAll('.ingredients a');
    expect(links[0].querySelector('b, mat-icon')).toBeNull();
    expect(links[1].querySelector('b')?.textContent).toBe('Sauce');
    expect(links[1].querySelector('mat-icon')?.classList).toContain('material-symbols-outlined');
    expect(links[1].textContent).toContain('(allergen)');
  });

  it('uploads the image selected through the image-source dialog', async () => {
    const image = new File(['image'], 'clipboard.png', { type: 'image/png' });
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('[aria-label="Add image"]');
    button.click();
    fixture.detectChanges();
    const dialog = document.querySelector<HTMLElement>('mat-dialog-container')!;
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
      value: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => image }], files: [] },
    });
    dialog.querySelector('app-image-source-dialog')!.dispatchEvent(event);
    await vi.waitFor(() => expect(uploadImage).toHaveBeenCalledWith('recipe01', image, expect.any(Function)));
    await vi.waitFor(() => expect(fixture.componentInstance.recipe().images).toHaveLength(1));
  });
});
