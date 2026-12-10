import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-recipe-images-dialog',
  imports: [MatDialogModule, MatButtonModule],
  template: `
    <h2 mat-dialog-title>More images</h2>
    <mat-dialog-content>
      <div class="images">
        @for (url of data.urls; track url) {
          <img [src]="url" [alt]="data.name" />
        }
      </div>
    </mat-dialog-content>
    <mat-dialog-actions>
      <button mat-button mat-dialog-close>Close</button>
    </mat-dialog-actions>
  `,
  styles: `
    .images { display: flex; flex-wrap: wrap; gap: 1rem; }
    img { max-width: 300px; max-height: 300px; object-fit: cover; border-radius: 8px; }
  `,
})
export class RecipeImagesDialog {
  data: { name: string; urls: string[] } = inject(MAT_DIALOG_DATA);
}
