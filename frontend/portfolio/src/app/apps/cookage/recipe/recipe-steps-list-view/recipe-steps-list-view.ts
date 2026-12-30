import { OverlayModule, ConnectedPosition } from '@angular/cdk/overlay';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { escapedInstructionTerm } from '../instruction-terms';

interface Ingredient {
  id: string;
  name: string;
  aliases?: { name: string }[];
}

interface Step {
  id: string;
  instruction: string;
  ingredients?: { ingredient: Ingredient; quantity: number; unit: { name: string } }[];
  actions?: { id: string; name: string }[];
}

interface InstructionPart {
  text: string;
  ingredientId?: string;
}

@Component({
  selector: 'app-recipe-steps-list-view',
  imports: [DecimalPipe, RouterLink, MatButtonModule, MatCardModule, MatIconModule, OverlayModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closeCards()' },
  templateUrl: './recipe-steps-list-view.html',
  styleUrl: './recipe-steps-list-view.scss',
})
export class RecipeStepsListView {
  readonly steps = input<Step[]>([]);
  readonly openCards = signal<ReadonlySet<string>>(new Set());
  readonly positions: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top' },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom' },
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top' },
    { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom' },
  ];
  private readonly hovered = new Set<string>();
  private readonly focused = new Set<string>();
  private readonly closeTimers = new Map<string, ReturnType<typeof setTimeout>>();

  readonly displayedSteps = computed(() => {
    const steps = this.steps();
    const ingredients = steps.flatMap((step) => (step.ingredients ?? []).map((entry) => entry.ingredient));
    return steps.map((step) => ({
      ...step,
      parts: this.linkInstruction(step.instruction, [
        ...(step.ingredients ?? []).map((entry) => entry.ingredient),
        ...ingredients,
      ]),
    }));
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      for (const timer of this.closeTimers.values()) clearTimeout(timer);
    });
  }

  private linkInstruction(instruction: string, ingredients: Ingredient[]): InstructionPart[] {
    const terms = new Map<string, string>();
    for (const ingredient of ingredients) {
      for (const name of [ingredient.name, ...(ingredient.aliases ?? []).map((alias) => alias.name)]) {
        const term = name.trim().replace(/\s+/g, ' ').toLowerCase();
        if (term && !terms.has(term)) terms.set(term, ingredient.id);
      }
    }

    // Explicit names and aliases take precedence over generated plurals.
    for (const [term, id] of [...terms]) {
      for (const plural of this.pluralTerms(term)) {
        if (!terms.has(plural)) terms.set(plural, id);
      }
    }
    if (!terms.size) return [{ text: instruction }];

    const orderedTerms = [...terms.entries()].sort(([a], [b]) => b.length - a.length);
    const alternatives = orderedTerms
      .map(([term]) => `(${escapedInstructionTerm(term)})`)
      .join('|');
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${alternatives})(?![\\p{L}\\p{N}_])`, 'giu');
    const parts: InstructionPart[] = [];
    let end = 0;
    for (const match of instruction.matchAll(pattern)) {
      if (match.index > end) parts.push({ text: instruction.slice(end, match.index) });
      const matchedTerm = match.slice(1).findIndex((group) => group !== undefined);
      parts.push({ text: match[0], ingredientId: orderedTerms[matchedTerm][1] });
      end = match.index + match[0].length;
    }
    if (end < instruction.length) parts.push({ text: instruction.slice(end) });
    return parts;
  }

  private pluralTerms(term: string): string[] {
    if (!/\p{L}$/u.test(term)) return [];
    if (/(?:ss|x|z|ch|sh)$/i.test(term)) return [`${term}es`];
    if (/s$/i.test(term)) return [];
    if (/[^aeiou]y$/i.test(term)) return [`${term.slice(0, -1)}ies`];
    if (/o$/i.test(term)) return [`${term}s`, `${term}es`];
    return [`${term}s`];
  }

  showCard(id: string, source: 'hover' | 'focus'): void {
    (source === 'hover' ? this.hovered : this.focused).add(id);
    const timer = this.closeTimers.get(id);
    if (timer) clearTimeout(timer);
    this.closeTimers.delete(id);
    this.openCards.update((open) => new Set(open).add(id));
  }

  focusCard(id: string, event: Event): void {
    (event.currentTarget as HTMLButtonElement).focus();
    this.showCard(id, 'focus');
  }

  leaveCard(id: string, source: 'hover' | 'focus'): void {
    (source === 'hover' ? this.hovered : this.focused).delete(id);
    const previous = this.closeTimers.get(id);
    if (previous) clearTimeout(previous);
    this.closeTimers.set(id, setTimeout(() => {
      this.closeTimers.delete(id);
      if (this.hovered.has(id) || this.focused.has(id)) return;
      this.openCards.update((open) => {
        const next = new Set(open);
        next.delete(id);
        return next;
      });
    }, 150));
  }

  closeCards(): void {
    for (const timer of this.closeTimers.values()) clearTimeout(timer);
    this.closeTimers.clear();
    this.hovered.clear();
    this.focused.clear();
    this.openCards.set(new Set());
  }
}
