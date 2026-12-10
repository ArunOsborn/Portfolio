import { Component, input } from '@angular/core';

@Component({
  selector: 'app-recipe-steps-list-view',
  imports: [],
  templateUrl: './recipe-steps-list-view.html',
  styleUrl: './recipe-steps-list-view.scss',
})
export class RecipeStepsListView {
  steps = input<any[]>([]);
}
