import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject } from '@angular/core';

const THEME_CLASS = 'cookage-theme';
let users = 0;

// Applies the Cookage theme to <body> (so dialogs in the overlay get it too)
// for as long as the calling component is alive.
export function useCookageTheme(): void {
	const body = inject(DOCUMENT).body;
	users++;
	body.classList.add(THEME_CLASS);
	inject(DestroyRef).onDestroy(() => {
		if (--users === 0) body.classList.remove(THEME_CLASS);
	});
}
