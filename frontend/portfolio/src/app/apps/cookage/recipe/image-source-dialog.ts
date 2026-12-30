import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef, MatDialogState } from '@angular/material/dialog';

export interface ImageSourceDialogData {
  multiple: boolean;
}

@Component({
  selector: 'app-image-source-dialog',
  imports: [MatButtonModule, MatDialogModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(paste)': 'onPaste($event)' },
  template: `
    <h2 mat-dialog-title>Add {{ data.multiple ? 'pictures' : 'an image' }}</h2>
    <mat-dialog-content>
      <p>Choose an image from your device or paste one from your clipboard.</p>
      <div class="choices">
        <button mat-stroked-button type="button" [disabled]="reading()" (click)="fileInput.click()">
          Upload from device
        </button>
        <button mat-stroked-button type="button" [disabled]="reading()" (click)="readClipboard()">
          {{ reading() ? 'Reading clipboard...' : 'Paste from clipboard' }}
        </button>
      </div>
      <input #fileInput type="file" accept="image/*" [multiple]="data.multiple" hidden
        (change)="onFileSelected($event)" />
      <p>You can also paste with Ctrl+V or Command+V while this dialog is open.</p>
      @if (error()) {
        <p role="alert">{{ error() }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close>Cancel</button>
    </mat-dialog-actions>
  `,
  styles: `
    .choices { display: flex; flex-wrap: wrap; gap: 0.75rem; }
  `,
})
export class ImageSourceDialog {
  readonly data = inject<ImageSourceDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<ImageSourceDialog, File[]>);
  private readonly destroyRef = inject(DestroyRef);
  readonly error = signal<string | null>(null);
  readonly reading = signal(false);

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (files.length) this.selectImages(files);
  }

  onPaste(event: ClipboardEvent): void {
    event.preventDefault();
    const clipboard = event.clipboardData;
    const files = Array.from(clipboard?.items ?? [])
      .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter((file): file is File => file !== null);
    this.selectImages(files.length ? files : Array.from(clipboard?.files ?? []));
  }

  async readClipboard(): Promise<void> {
    if (!navigator.clipboard?.read) {
      this.error.set('Clipboard access is unavailable. Use Ctrl+V or Command+V to paste an image.');
      return;
    }
    this.error.set(null);
    this.reading.set(true);
    try {
      const items = await navigator.clipboard.read();
      const images = items
        .map((item) => ({ item, type: item.types.find((type) => type.startsWith('image/')) }))
        .filter((image): image is { item: ClipboardItem; type: string } => !!image.type);
      const selected = this.data.multiple ? images : images.slice(0, 1);
      const files = await Promise.all(selected.map(async ({ item, type }) => {
        const blob = await item.getType(type);
        const extension = type.slice('image/'.length).split('+')[0].replace(/[^a-z0-9]/gi, '') || 'image';
        return new File([blob], `pasted-image.${extension}`, { type });
      }));
      if (this.isOpen()) this.selectImages(files);
    } catch {
      if (this.isOpen()) {
        this.error.set('Clipboard access failed. Allow access or use Ctrl+V or Command+V to paste an image.');
      }
    } finally {
      if (this.isOpen()) this.reading.set(false);
    }
  }

  private isOpen(): boolean {
    return !this.destroyRef.destroyed && this.dialogRef.getState() === MatDialogState.OPEN;
  }

  private selectImages(files: File[]): void {
    if (!files.length || files.some((file) => !file.type.startsWith('image/'))) {
      this.error.set('Select or paste an image file.');
      return;
    }
    this.dialogRef.close(this.data.multiple ? files : files.slice(0, 1));
  }
}
