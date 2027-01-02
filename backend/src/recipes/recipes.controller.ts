import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  ServiceUnavailableException,
  UploadedFiles,
  UploadedFile,
  UnauthorizedException,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { CreateRecipeDto } from './dto/create-recipe.dto';
import { UpdateRecipeDto } from './dto/update-recipe.dto';
import { Recipe, RecipeImage } from './entities';
import { ShortIdPipe, USER_ID_PATTERN } from './entities/short-id';
import { RecipesService } from './recipes.service';
import configuration from 'src/config/configuration';

@Controller('recipes')
export class RecipesController {
  constructor(private readonly recipesService: RecipesService) {}

  @Post()
  create(@Body() dto: CreateRecipeDto): Promise<Recipe> {
    return this.recipesService.create(dto);
  }

  @Get()
  findAll(): Promise<Recipe[]> {
    return this.recipesService.findAll();
  }

  @Get('search')
  search(@Query('q') query = '') {
    return this.recipesService.search(query);
  }

  // Declared before ':id' so it isn't parsed as a recipe id
  @Get('lookups')
  lookups() {
    return this.recipesService.lookups();
  }

  @Post('import')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @UseInterceptors(
    FilesInterceptor('images', 10, {
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  importRecipe(
    @Body('candidate') candidateJson: string | undefined,
    @UploadedFiles() images: Express.Multer.File[],
    @Headers('x-import-token') token?: string,
  ): Promise<Recipe> {
    this.requireImportToken(token);
    if (!candidateJson) {
      throw new BadRequestException('candidate multipart field is required');
    }
    let candidate: unknown;
    try {
      candidate = JSON.parse(candidateJson) as unknown;
    } catch {
      throw new BadRequestException('candidate must be valid JSON');
    }
    return this.recipesService.importApproved(candidate, images ?? []);
  }

  @Get(':id')
  findOne(@Param('id', ShortIdPipe) id: string): Promise<Recipe> {
    return this.recipesService.findOne(id);
  }

  @Get(':id/rating')
  getRating(
    @Param('id', ShortIdPipe) id: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const user = userId?.trim();
    return this.recipesService.getRating(
      id,
      user && USER_ID_PATTERN.test(user) ? user : undefined,
    );
  }

  // Stricter limit than the global one: each call writes to the database
  @Put(':id/rating')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  rate(
    @Param('id', ShortIdPipe) id: string,
    @Body() body: { stars?: unknown },
    @Headers('x-user-id') userId?: string,
  ) {
    return this.recipesService.rate(id, this.requireUser(userId), body?.stars);
  }

  @Get(':id/images/:imageId')
  async getImage(
    @Param('id', ShortIdPipe) id: string,
    @Param('imageId', ShortIdPipe) imageId: string,
    @Res() res: Response,
  ): Promise<void> {
    const image = await this.recipesService.findImage(id, imageId);
    res.setHeader('Content-Type', image.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(image.data);
  }

  @Post(':id/images')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  uploadImage(
    @Param('id', ShortIdPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @Headers('x-user-id') userId?: string,
  ): Promise<RecipeImage> {
    return this.recipesService.addImage(id, file, this.requireUser(userId));
  }

  @Delete(':id/images/:imageId')
  @HttpCode(204)
  async removeImage(
    @Param('id', ShortIdPipe) id: string,
    @Param('imageId', ShortIdPipe) imageId: string,
    @Headers('x-user-id') userId?: string,
  ): Promise<void> {
    await this.recipesService.removeImage(
      id,
      imageId,
      this.requireUser(userId),
    );
  }

  private requireUser(userId?: string): string {
    const id = userId?.trim();
    if (!id || !USER_ID_PATTERN.test(id)) {
      throw new UnauthorizedException(
        'A valid X-User-Id header is required (create one with POST /users)',
      );
    }
    return id;
  }

  @Patch(':id')
  update(
    @Param('id', ShortIdPipe) id: string,
    @Body() dto: UpdateRecipeDto,
  ): Promise<Recipe> {
    return this.recipesService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ShortIdPipe) id: string): Promise<void> {
    await this.recipesService.remove(id);
  }

  private requireImportToken(received?: string): void {
    const expected = configuration.RECIPE_IMPORT_TOKEN;
    if (!expected) {
      throw new ServiceUnavailableException(
        'Recipe importing is not configured',
      );
    }
    const receivedBuffer = Buffer.from(received?.trim() ?? '');
    const expectedBuffer = Buffer.from(expected);
    if (
      receivedBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(receivedBuffer, expectedBuffer)
    ) {
      throw new UnauthorizedException('Invalid import token');
    }
  }
}
