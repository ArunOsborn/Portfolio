import { Routes } from '@angular/router';
import { HomePage } from './home-page/home-page';
import { Drinkage } from './apps/drinkage/drinkage';
import { PhysicsSim } from './apps/physics-sim/physics-sim';
import { Cookage } from './apps/cookage/cookage';
import { Recipe } from './apps/cookage/recipe/recipe';

const loadNewRecipe = () => import('./apps/cookage/recipe/new-recipe/new-recipe').then((m) => m.NewRecipe);

export const routes: Routes = [
    {
        path: 'home',
        component: HomePage
    },
    {
        path: 'apps/drinkage',
        component: Drinkage
    },
    {
        path: 'apps/physics-sim',
        component: PhysicsSim
    },
    {
        path: 'apps/cookage',
        component: Cookage
    },
    {
        path: 'apps/cookage/recipe/new',
        loadComponent: loadNewRecipe
    },
    {
        path: 'cookage/recipe/new',
        loadComponent: loadNewRecipe
    },
    {
        path: 'apps/cookage/recipe/:recipeId',
        component: Recipe
    },
    {
        path: 'cookage/recipe/:recipeId',
        component: Recipe
    },

    // Redirects
    { path: '**', component: HomePage},
];
