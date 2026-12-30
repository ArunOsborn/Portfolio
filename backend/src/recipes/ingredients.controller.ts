import {
	Controller,
	Body,
	Get,
	Headers,
	Param,
	Patch,
	Post,
	Query,
	Res,
	UnauthorizedException,
	UploadedFile,
	UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { ShortIdPipe, USER_ID_PATTERN } from './entities/short-id';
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

	@Patch(':id')
	@Throttle({ default: { limit: 20, ttl: 60_000 } })
	update(
		@Param('id', ShortIdPipe) id: string,
		@Body() body: unknown,
		@Headers('x-user-id') userId?: string,
	) {
		return this.recipesService.updateIngredient(id, body, this.requireUser(userId));
	}

	@Get(':id/image')
	async image(
		@Param('id', ShortIdPipe) id: string,
		@Res() res: Response,
	): Promise<void> {
		const data = await this.recipesService.findIngredientImage(id);
		res.setHeader('Content-Type', 'image/webp');
		res.setHeader('Cache-Control', 'no-store');
		res.send(data);
	}

	@Post(':id/image')
	@Throttle({ default: { limit: 10, ttl: 60_000 } })
	@UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
	uploadImage(
		@Param('id', ShortIdPipe) id: string,
		@UploadedFile() file: Express.Multer.File,
		@Headers('x-user-id') userId?: string,
	) {
		return this.recipesService.uploadIngredientImage(id, file, this.requireUser(userId));
	}

	private requireUser(userId?: string): string {
		const user = userId?.trim();
		if (!user || !USER_ID_PATTERN.test(user)) {
			throw new UnauthorizedException(
				'A valid X-User-Id header is required (create one with POST /users)',
			);
		}
		return user;
	}
}
