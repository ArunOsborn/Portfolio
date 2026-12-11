import { Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

interface DialogImage {
  id: string;
  url: string;
  canDelete: boolean;
}

@Component({
  selector: 'app-recipe-images-dialog',
  imports: [MatDialogModule, MatButtonModule, MatIconModule],
  template: `
    <h2 mat-dialog-title>More images</h2>
    <mat-dialog-content>
      <div class="images">
        @for (image of images(); track image.id) {
          <div class="image-wrapper">
            <img [src]="image.url" [alt]="data.name" />
            @if (image.canDelete) {
              <button mat-mini-fab class="delete-button" aria-label="Remove image" (click)="remove(image.id)">
                <mat-icon>close</mat-icon>
              </button>
            }
          </div>
        }
      </div>
    </mat-dialog-content>
    <mat-dialog-actions>
      <button mat-button mat-dialog-close>Close</button>
    </mat-dialog-actions>
  `,
  styles: `
    .images { display: flex; flex-wrap: wrap; gap: 1rem; }
    .image-wrapper { position: relative; }
    img { max-width: 300px; max-height: 300px; object-fit: cover; border-radius: 8px; }
    .delete-button { position: absolute; top: 0.25rem; right: 0.25rem; transform: scale(0.7); transform-origin: top right; }
  `,
})
export class RecipeImagesDialog {
  data: { name: string; images: DialogImage[]; remove: (imageId: string) => Promise<boolean> } = inject(MAT_DIALOG_DATA);
  images = signal<DialogImage[]>(this.data.images);

  async remove(imageId: string): Promise<void> {
    if (await this.data.remove(imageId)) {
      this.images.update((images) => images.filter((image) => image.id !== imageId));
    }
  }
}
