import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogState } from '@angular/material/dialog';
import { afterEach, vi } from 'vitest';
import { ImageSourceDialog } from './image-source-dialog';

describe('ImageSourceDialog', () => {
  let fixture: ComponentFixture<ImageSourceDialog>;
  const close = vi.fn();
  const data = { multiple: true };
  let state: MatDialogState;
  const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

  beforeEach(async () => {
    close.mockReset();
    data.multiple = true;
    state = MatDialogState.OPEN;
    await TestBed.configureTestingModule({
      imports: [ImageSourceDialog],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close, getState: () => state } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ImageSourceDialog);
    fixture.detectChanges();
  });

  afterEach(() => {
    if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard);
    else Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('returns selected image files and rejects non-image files', () => {
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input[type=file]');
    const image = new File(['image'], 'photo.png', { type: 'image/png' });
    const document = new File(['text'], 'text.txt', { type: 'text/plain' });
    Object.defineProperty(input, 'files', { configurable: true, value: [image, document] });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(close).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('image file');
    Object.defineProperty(input, 'files', { configurable: true, value: [image] });
    input.dispatchEvent(new Event('change'));
    expect(close).toHaveBeenCalledWith([image]);
  });

  it('accepts a pasted image and reports when the clipboard has no image', () => {
    const image = new File(['image'], 'clipboard.png', { type: 'image/png' });
    const paste = (items: unknown[]) => {
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: { items, files: [] } });
      fixture.nativeElement.dispatchEvent(event);
    };
    paste([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('image file');
    paste([{ kind: 'file', type: 'image/png', getAsFile: () => image }]);
    expect(close).toHaveBeenCalledWith([image]);
  });

  it('reads an image through the clipboard button and reports permission failures', async () => {
    const blob = new Blob(['image'], { type: 'image/png' });
    const read = vi.fn().mockResolvedValue([{ types: ['text/plain', 'image/png'], getType: () => Promise.resolve(blob) }]);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { read } });
    await fixture.componentInstance.readClipboard();
    const files: File[] = close.mock.calls[0][0];
    expect(files[0].name).toBe('pasted-image.png');
    expect(files[0].type).toBe('image/png');
    close.mockClear();
    read.mockRejectedValue(new Error('Permission denied'));
    await fixture.componentInstance.readClipboard();
    fixture.detectChanges();
    expect(close).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Ctrl+V');
  });

  it('only returns one image when adding to an existing recipe', () => {
    data.multiple = false;
    const first = new File(['first'], 'first.png', { type: 'image/png' });
    const second = new File(['second'], 'second.png', { type: 'image/png' });
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input[type=file]');
    Object.defineProperty(input, 'files', { configurable: true, value: [first, second] });
    input.dispatchEvent(new Event('change'));
    expect(close).toHaveBeenCalledWith([first]);
  });

  it('does not select an image if clipboard access finishes after cancellation', async () => {
    let resolveRead!: (value: unknown[]) => void;
    const read = () => new Promise<unknown[]>((resolve) => { resolveRead = resolve; });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { read } });
    const pending = fixture.componentInstance.readClipboard();
    state = MatDialogState.CLOSING;
    resolveRead([{ types: ['image/png'], getType: () => Promise.resolve(new Blob(['image'])) }]);
    await pending;
    expect(close).not.toHaveBeenCalled();
  });
});
