import { OverlayContainer } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RecipeStepsListView } from './recipe-steps-list-view';

describe('RecipeStepsListView', () => {
  let fixture: ComponentFixture<RecipeStepsListView>;
  let overlay: HTMLElement;
  const flour = { id: 'flour001', name: 'flour', aliases: [{ name: 'plain flour' }] };
  const oil = { id: 'oil00001', name: 'oil' };
  const oliveOil = { id: 'oil00002', name: 'olive oil' };
  const egg = { id: 'egg00001', name: 'egg' };
  const ingredient = (value: typeof oil) => ({ ingredient: value, quantity: 2, unit: { name: 'cup' } });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RecipeStepsListView],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(RecipeStepsListView);
    overlay = TestBed.inject(OverlayContainer).getContainerElement();
    fixture.componentRef.setInput('steps', [
      {
        id: 'step0001',
        instruction: 'Mix PLAIN  FLOUR, olive oil and eggs. Flourish the flour!',
        ingredients: [ingredient(flour), ingredient(oil), ingredient(oliveOil), ingredient(egg)],
        actions: [{ id: 'action01', name: 'Mix' }, { id: 'action02', name: 'Fold' }],
      },
      {
        id: 'step0002',
        instruction: 'Add flour and oil.',
        ingredients: [],
        actions: [],
      },
    ]);
    fixture.detectChanges();
  });

  it('links whole ingredient names and aliases throughout the recipe, preserving the instruction', () => {
    const items: NodeListOf<HTMLLIElement> = fixture.nativeElement.querySelectorAll('.steps > li');
    const links = Array.from(items[0].querySelectorAll('a'));
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['PLAIN  FLOUR', '/cookage/ingredient/flour001'],
      ['olive oil', '/cookage/ingredient/oil00002'],
      ['eggs', '/cookage/ingredient/egg00001'],
      ['flour', '/cookage/ingredient/flour001'],
    ]);
    const copy = items[0].cloneNode(true) as HTMLElement;
    copy.querySelector('button')?.remove();
    expect(copy.textContent).toBe('Mix PLAIN  FLOUR, olive oil and eggs. Flourish the flour!');
    expect(Array.from(items[1].querySelectorAll('a')).map((link) => link.textContent)).toEqual(['flour', 'oil']);
  });

  it('handles punctuation, Unicode boundaries, and common plurals without linking partial words', () => {
    fixture.componentRef.setInput('steps', [{
      id: 'step0003',
      instruction: 'Use milk (skimmed), tomatoes, curry and CURRIES; skip écurry.',
      ingredients: [
        ingredient({ id: 'milk0001', name: 'milk (skimmed)' }),
        ingredient({ id: 'tomato01', name: 'tomato' }),
        ingredient({ id: 'curry001', name: 'curry' }),
      ],
    }]);
    fixture.detectChanges();
    const links: HTMLAnchorElement[] = Array.from(fixture.nativeElement.querySelectorAll('a'));
    expect(links.map((link) => link.textContent)).toEqual([
      'milk (skimmed)', 'tomatoes', 'curry', 'CURRIES',
    ]);
  });

  it('shows step actions and quantities on hover, stays open over the card, and closes on Escape', async () => {
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    button.dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();
    const card = overlay.querySelector<HTMLElement>('[role=tooltip]');
    expect(card?.textContent).toContain('Mix');
    expect(card?.textContent).toContain('Fold');
    expect(card?.textContent).toContain('2 cup flour');
    expect(button.getAttribute('aria-describedby')).toBe('step-details-step0001');
    button.dispatchEvent(new MouseEvent('mouseleave'));
    card?.dispatchEvent(new MouseEvent('mouseenter'));
    await new Promise((resolve) => setTimeout(resolve, 200));
    fixture.detectChanges();
    expect(overlay.querySelector('[role=tooltip]')).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(overlay.querySelector('[role=tooltip]')).toBeNull();
  });

  it('supports keyboard focus and indicates missing action and ingredient data', async () => {
    const buttons: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll('button');
    buttons[1].focus();
    fixture.detectChanges();
    const card = overlay.querySelector<HTMLElement>('[role=tooltip]');
    expect(card?.textContent?.match(/None specified/g)).toHaveLength(2);
    buttons[1].dispatchEvent(new MouseEvent('mouseenter'));
    buttons[1].dispatchEvent(new MouseEvent('mouseleave'));
    await new Promise((resolve) => setTimeout(resolve, 200));
    fixture.detectChanges();
    expect(overlay.querySelector('[role=tooltip]')).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(overlay.querySelector('[role=tooltip]')).toBeNull();
    buttons[1].click();
    fixture.detectChanges();
    expect(overlay.querySelector('[role=tooltip]')).not.toBeNull();
    buttons[1].blur();
    await new Promise((resolve) => setTimeout(resolve, 200));
    fixture.detectChanges();
    expect(overlay.querySelector('[role=tooltip]')).toBeNull();
  });
});
