import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatAutocompleteModule } from '@angular/material/autocomplete';

export interface IngredientQuantityResult {
  quantity: number;
  unit: { name: string; kilogramsPerUnit: number };
}

@Component({
  selector: 'app-ingredient-quantity-dialog',
  imports: [FormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatAutocompleteModule],
  template: `
    <h2 mat-dialog-title>{{ data.ingredientName }}</h2>
    <mat-dialog-content class="fields">
      <mat-form-field>
        <mat-label>Quantity</mat-label>
        <input matInput type="number" min="0" [ngModel]="quantity()" (ngModelChange)="quantity.set($event)" />
      </mat-form-field>

      <mat-form-field>
        <mat-label>Unit</mat-label>
        <input matInput [ngModel]="unitName()" (ngModelChange)="unitName.set($event)" [matAutocomplete]="unitAuto" />
        <mat-autocomplete #unitAuto="matAutocomplete">
          @for (unit of filteredUnits(); track unit.name) {
            <mat-option [value]="unit.name">{{ unit.name }}</mat-option>
          }
        </mat-autocomplete>
      </mat-form-field>

      @if (isNewUnit()) {
        <mat-form-field>
          <mat-label>Kilograms per "{{ unitName().trim() }}"</mat-label>
          <input matInput type="number" min="0" [ngModel]="kilogramsPerUnit()" (ngModelChange)="kilogramsPerUnit.set($event)" />
        </mat-form-field>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Cancel</button>
      <button mat-flat-button [disabled]="!valid()" (click)="confirm()">Add</button>
    </mat-dialog-actions>
  `,
  styles: `.fields { display: flex; flex-direction: column; min-width: 280px; }`,
})
export class IngredientQuantityDialog {
  data: {
    ingredientName: string;
    units: { name: string; kilogramsPerUnit: number }[];
    quantity?: number | null;
    unitName?: string;
  } = inject(MAT_DIALOG_DATA);
  private dialogRef = inject<MatDialogRef<IngredientQuantityDialog, IngredientQuantityResult>>(MatDialogRef);

  quantity = signal<number | null>(this.data.quantity ?? null);
  unitName = signal(this.data.unitName ?? '');
  kilogramsPerUnit = signal<number | null>(null);

  private existingUnit = computed(() =>
    this.data.units.find((unit) => unit.name.toLowerCase() === this.unitName().trim().toLowerCase()),
  );
  isNewUnit = computed(() => !!this.unitName().trim() && !this.existingUnit());
  filteredUnits = computed(() =>
    this.data.units.filter((unit) => unit.name.toLowerCase().includes(this.unitName().trim().toLowerCase())),
  );
  valid = computed(() => {
    if ((this.quantity() ?? 0) <= 0 || !this.unitName().trim()) return false;
    return !this.isNewUnit() || (this.kilogramsPerUnit() ?? 0) > 0;
  });

  confirm(): void {
    const existing = this.existingUnit();
    this.dialogRef.close({
      quantity: this.quantity()!,
      unit: existing ?? { name: this.unitName().trim(), kilogramsPerUnit: this.kilogramsPerUnit()! },
    });
  }
}
