import { Controller, Get, Param, Query } from '@nestjs/common';
import { ShortIdPipe } from './entities/short-id';
import { RecipesService } from './recipes.service';

@Controller('ingredients')
export class IngredientsController {
	constructor(private readonly recipesService: RecipesService) {}

	@Get('search')
	search(@Query('q') query = '') {
		return this.recipesService.searchIngredients(query);
	}

	@Get(':id')
	findOne(@Param('id', ShortIdPipe) id: string) {
		return this.recipesService.findIngredient(id);
	}
}
