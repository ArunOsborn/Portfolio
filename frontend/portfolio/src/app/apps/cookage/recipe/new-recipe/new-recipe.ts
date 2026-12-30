import { useCookageTheme } from '../../cookage-theme';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { MatAutocompleteModule, MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatChipInputEvent, MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule } from '@angular/material/table';
import { firstValueFrom } from 'rxjs';
import { Lookups, RecipeService } from '../../recipe.service.ts';
import { ConfirmationDialog } from '../../confirmation-dialog/confirmation-dialog';
import { IngredientQuantityDialog, IngredientQuantityResult } from './ingredient-quantity-dialog';
import { escapedInstructionTerm } from '../instruction-terms';
import { ImageSourceDialog, ImageSourceDialogData } from '../image-source-dialog';

interface StepIngredient extends IngredientQuantityResult {
  name: string;
}

interface StepRow {
  id: number;
  instruction: string;
  action: string;
  ingredients: StepIngredient[];
  ingredientQuery: string;
}

interface IngredientSuggestion {
  quantity: number | null;
  unitName: string;
}

interface PendingImage {
  file: File;
  previewUrl: string;
}

const QUANTITY_PATTERN = '(?:\\d+\\s+)?(?:\\d+\\s*\\/\\s*\\d+|\\d+(?:[.,]\\d+)?|[¼½¾])';
const FRACTION_VALUES: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75 };

@Component({
  selector: 'app-new-recipe',
  imports: [
    FormsModule,
    RouterLink,
    DragDropModule,
    MatAutocompleteModule,
    MatButtonModule,
    MatChipsModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatTableModule,
  ],
  templateUrl: './new-recipe.html',
  styleUrl: './new-recipe.scss',
})
export class NewRecipe implements OnInit {
  private recipeService = inject(RecipeService);
  private dialog = inject(MatDialog);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  constructor() {
  	useCookageTheme();
  }
  private nextRowId = 0;

  readonly columns = ['drag', 'instruction', 'action', 'ingredients', 'remove'];

  name = signal('');
  story = signal('');
  steps = signal<StepRow[]>([this.createRow()]);
  images = signal<PendingImage[]>([]);
  lookups = signal<Lookups>({ actions: [], ingredients: [], units: [] });
  saving = signal(false);
  error = signal<string | null>(null);
  canSave = computed(() => !!this.name().trim() && !this.saving());

  async ngOnInit(): Promise<void> {
    try {
      this.lookups.set(await this.recipeService.getLookups());
    } catch {
      this.error.set('Existing actions and ingredients could not be loaded.');
    }
  }

  private createRow(): StepRow {
    return { id: this.nextRowId++, instruction: '', action: '', ingredients: [], ingredientQuery: '' };
  }

  addStep(): void {
    this.steps.update((steps) => [...steps, this.createRow()]);
  }

  removeStep(row: StepRow): void {
    this.steps.update((steps) => steps.filter((step) => step !== row));
  }

  dropStep(event: CdkDragDrop<StepRow[]>): void {
    const steps = [...this.steps()];
    moveItemInArray(steps, event.previousIndex, event.currentIndex);
    this.steps.set(steps);
  }

  filteredActions(query: string): string[] {
    const text = query.trim().toLowerCase();
    return this.lookups().actions.map((a) => a.name).filter((name) => name.toLowerCase().includes(text));
  }

  suggestedActions(instruction: string, selectedAction: string): string[] {
    const selected = selectedAction.trim().toLowerCase();
    return this.lookups().actions
      .map((action) => action.name)
      .filter((name) => name.trim().toLowerCase() !== selected && this.instructionContainsTerm(instruction, name));
  }

  suggestAction(row: StepRow, action: string): void {
    row.action = action;
  }

  private instructionContainsTerm(instruction: string, term: string): boolean {
    const words = escapedInstructionTerm(term);
    if (!words) return false;

    return new RegExp(`(?:^|[^\\p{L}\\p{N}_])${words}(?=$|[^\\p{L}\\p{N}_])`, 'iu').test(instruction);
  }

  isNewAction(query: string): boolean {
    const text = query.trim().toLowerCase();
    return !!text && !this.lookups().actions.some((a) => a.name.toLowerCase() === text);
  }

  filteredIngredients(query: string): string[] {
    const text = query.trim().toLowerCase();
    return this.lookups().ingredients.map((i) => i.name).filter((name) => name.toLowerCase().includes(text));
  }

  suggestedIngredients(instruction: string, selectedIngredients: StepIngredient[]): string[] {
    const selected = new Set(selectedIngredients.map((ingredient) => ingredient.name.toLowerCase()));
    return this.lookups().ingredients
      .map((ingredient) => ingredient.name)
      .filter((name) => !selected.has(name.toLowerCase()) && this.instructionContainsTerm(instruction, name));
  }

  isNewIngredient(query: string): boolean {
    const text = query.trim().toLowerCase();
    return !!text && !this.lookups().ingredients.some((i) => i.name.toLowerCase() === text);
  }

  suggestIngredient(row: StepRow, ingredientName: string): void {
    void this.addIngredient(row, ingredientName, this.ingredientDetailsFromInstruction(row.instruction, ingredientName));
  }

  private ingredientDetailsFromInstruction(instruction: string, ingredientName: string): IngredientSuggestion {
    const term = escapedInstructionTerm(ingredientName);
    if (!term) return { quantity: null, unitName: '' };
    const ingredientPattern = new RegExp(`(?<![\\p{L}\\p{N}_])${term}(?![\\p{L}\\p{N}_])`, 'giu');
    const units = this.lookups().units.map((unit) => unit.name).sort((a, b) => b.length - a.length);
    if (!units.length) return { quantity: null, unitName: '' };

    const unitAliases = new Map(units.map((unit) => [unit.toLowerCase(), unit]));
    for (const unit of units) {
      for (const alias of [this.pluralUnitName(unit), this.singularUnitName(unit)]) {
        if (!unitAliases.has(alias.toLowerCase())) unitAliases.set(alias.toLowerCase(), unit);
      }
    }
    const unitPattern = [...unitAliases.keys()]
      .sort((a, b) => b.length - a.length)
      .map((unit) => escapedInstructionTerm(unit))
      .join('|');
    for (const match of instruction.matchAll(ingredientPattern)) {
      const start = match.index ?? 0;
      const end = start + match[0].length;
      const before = instruction.slice(Math.max(0, start - 100), start);
      const after = instruction.slice(end, end + 100);
      const prefixMatch = new RegExp(
        `(?:^|[^\\p{L}\\p{N}_])(?:(?<quantity>${QUANTITY_PATTERN})\\s+)?(?<unit>${unitPattern})(?:\\s+of)?\\s*$`,
        'iu',
      ).exec(before);
      const suffixMatch = new RegExp(
        `^\\s*(?:[,;:(-]\\s*)?(?:(?<quantity>${QUANTITY_PATTERN})\\s+)?(?<unit>${unitPattern})(?=$|[^\\p{L}\\p{N}_])`,
        'iu',
      ).exec(after);
      const nearbyMatch = prefixMatch ?? suffixMatch;
      const groups = nearbyMatch?.groups;
      const matchedUnit = groups?.['unit'];
      if (!groups || !matchedUnit) continue;
      const unitName = unitAliases.get(matchedUnit.toLowerCase());
      if (!unitName) continue;

      return {
        quantity: this.parseQuantity(groups['quantity']),
        unitName,
      };
    }

    return { quantity: null, unitName: '' };
  }

  private pluralUnitName(unit: string): string {
    if (/[^aeiou]y$/i.test(unit)) return `${unit.slice(0, -1)}ies`;
    if (/(?:s|x|z|ch|sh)$/i.test(unit)) return `${unit}es`;
    return `${unit}s`;
  }

  private singularUnitName(unit: string): string {
    if (/ies$/i.test(unit)) return `${unit.slice(0, -3)}y`;
    if (/(?:ches|shes|xes|zes|sses)$/i.test(unit)) return unit.slice(0, -2);
    if (/s$/i.test(unit) && !/ss$/i.test(unit)) return unit.slice(0, -1);
    return unit;
  }

  private parseQuantity(rawQuantity: string | undefined): number | null {
    const text = rawQuantity?.trim();
    if (!text) return null;
    if (text in FRACTION_VALUES) return FRACTION_VALUES[text];

    const mixedUnicodeFraction = /^(\d+)\s+([¼½¾])$/.exec(text);
    if (mixedUnicodeFraction) {
      return Number(mixedUnicodeFraction[1]) + FRACTION_VALUES[mixedUnicodeFraction[2]];
    }

    const fraction = /^(\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(text) ?? /^(\d+)\s*\/\s*(\d+)$/.exec(text);
    if (fraction) {
      const value =
        fraction.length === 4
          ? Number(fraction[1]) + Number(fraction[2]) / Number(fraction[3])
          : Number(fraction[1]) / Number(fraction[2]);
      return Number.isFinite(value) && value > 0 ? value : null;
    }

    const value = Number(text.replace(',', '.'));
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  // Clearing the native input as well as the model: when the model was already empty
  // (e.g. picking from an unfiltered list) ngModel won't rewrite the input's text
  ingredientTyped(row: StepRow, event: MatChipInputEvent, input: HTMLInputElement): void {
    input.value = '';
    void this.addIngredient(row, event.value);
  }

  ingredientSelected(row: StepRow, event: MatAutocompleteSelectedEvent, input: HTMLInputElement): void {
    input.value = '';
    void this.addIngredient(row, event.option.value);
  }

  removeIngredient(row: StepRow, ingredient: StepIngredient): void {
    row.ingredients = row.ingredients.filter((item) => item !== ingredient);
  }

  private async addIngredient(
    row: StepRow,
    rawName: string,
    suggestion?: IngredientSuggestion,
  ): Promise<void> {
    const typed = rawName.trim();
    row.ingredientQuery = '';
    if (!typed) return;

    const existing = this.lookups().ingredients.find((i) => i.name.toLowerCase() === typed.toLowerCase());
    const name = existing?.name ?? typed;
    if (row.ingredients.some((item) => item.name.toLowerCase() === name.toLowerCase())) return;

    if (!existing) {
      const confirmRef = this.dialog.open<ConfirmationDialog, unknown, boolean>(ConfirmationDialog);
      confirmRef.componentRef?.setInput('query', `"${name}" is not an existing ingredient. Add it as a new ingredient?`);
      if (!(await firstValueFrom(confirmRef.afterClosed()))) return;
    }

    const quantityRef = this.dialog.open<IngredientQuantityDialog, unknown, IngredientQuantityResult>(
      IngredientQuantityDialog,
      {
        data: {
          ingredientName: name,
          units: this.lookups().units,
          quantity: suggestion?.quantity,
          unitName: suggestion?.unitName,
        },
      },
    );
    const result = await firstValueFrom(quantityRef.afterClosed());
    if (!result) return;

    row.ingredients = [...row.ingredients, { name, ...result }];
    this.lookups.update((lookups) => ({
      ...lookups,
      ingredients: existing ? lookups.ingredients : [...lookups.ingredients, { name }],
      units: lookups.units.some((unit) => unit.name === result.unit.name)
        ? lookups.units
        : [...lookups.units, result.unit],
    }));
  }

  async addImages(): Promise<void> {
    const dialogRef = this.dialog.open<ImageSourceDialog, ImageSourceDialogData, File[]>(
      ImageSourceDialog, { data: { multiple: true } },
    );
    const files = await firstValueFrom(dialogRef.afterClosed());
    if (!files?.length || this.destroyRef.destroyed) return;
    const added = files.map((file) => ({ file, previewUrl: URL.createObjectURL(file) }));
    this.images.update((images) => [...images, ...added]);
  }

  removeImage(image: PendingImage): void {
    URL.revokeObjectURL(image.previewUrl);
    this.images.update((images) => images.filter((item) => item !== image));
  }

  async save(): Promise<void> {
    const steps = this.steps();
    if (steps.some((step) => !step.instruction.trim())) {
      this.error.set('Every step needs an instruction.');
      return;
    }

    this.error.set(null);
    this.saving.set(true);
    let recipe: { id: string };
    try {
      await this.recipeService.ensureUser();
      recipe = await this.recipeService.createRecipe({
        name: this.name().trim(),
        story: this.story().trim() || null,
        authorName: this.recipeService.currentUserName || 'Anonymous',
        steps: steps.map((step, index) => ({
          order: index,
          instruction: step.instruction.trim(),
          actions: step.action.trim() ? [{ name: step.action.trim() }] : [],
          ingredients: step.ingredients.map(({ name, quantity, unit }) => ({ name, quantity, unit })),
        })),
      });
    } catch {
      this.error.set('The recipe could not be saved.');
      this.saving.set(false);
      return;
    }

    // The recipe exists at this point, so a failed upload can be retried from its page
    for (const image of this.images()) {
      try {
        await this.recipeService.uploadImage(recipe.id, image.file, () => {});
      } catch {
        break;
      }
    }
    this.images().forEach((image) => URL.revokeObjectURL(image.previewUrl));
    await this.router.navigate(['/apps/cookage/recipe', recipe.id]);
  }
}
