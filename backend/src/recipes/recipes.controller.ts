import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UnauthorizedException,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { CreateRecipeDto } from './dto/create-recipe.dto';
import { UpdateRecipeDto } from './dto/update-recipe.dto';
import { Recipe, RecipeImage } from './entities';
import { RecipesService } from './recipes.service';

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

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number): Promise<Recipe> {
    return this.recipesService.findOne(id);
  }

  @Get(':id/rating')
  getRating(
    @Param('id', ParseIntPipe) id: number,
    @Headers('x-user-id') userId?: string,
  ) {
    return this.recipesService.getRating(id, userId?.trim() || undefined);
  }

  // Stricter limit than the global one: each call writes to the database
  @Put(':id/rating')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  rate(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { stars?: unknown },
    @Headers('x-user-id') userId?: string,
  ) {
    return this.recipesService.rate(id, this.requireUser(userId), body?.stars);
  }

  @Get(':id/images/:imageId')
  async getImage(
    @Param('id', ParseIntPipe) id: number,
    @Param('imageId', ParseIntPipe) imageId: number,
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
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file: Express.Multer.File,
    @Headers('x-user-id') userId?: string,
  ): Promise<RecipeImage> {
    return this.recipesService.addImage(id, file, this.requireUser(userId));
  }

  @Delete(':id/images/:imageId')
  @HttpCode(204)
  async removeImage(
    @Param('id', ParseIntPipe) id: number,
    @Param('imageId', ParseIntPipe) imageId: number,
    @Headers('x-user-id') userId?: string,
  ): Promise<void> {
    await this.recipesService.removeImage(
      id,
      imageId,
      this.requireUser(userId),
    );
  }

  private requireUser(userId?: string): string {
    if (!userId?.trim()) {
      throw new UnauthorizedException('X-User-Id header is required');
    }
    return userId.trim();
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRecipeDto,
  ): Promise<Recipe> {
    return this.recipesService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.recipesService.remove(id);
  }
}
