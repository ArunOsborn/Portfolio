import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RecipeStepsListView } from './recipe-steps-list-view';

describe('RecipeStepsListView', () => {
  let component: RecipeStepsListView;
  let fixture: ComponentFixture<RecipeStepsListView>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RecipeStepsListView]
    })
    .compileComponents();

    fixture = TestBed.createComponent(RecipeStepsListView);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
