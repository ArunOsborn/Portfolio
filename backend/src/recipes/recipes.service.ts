import {
	BadRequestException,
	ForbiddenException,
	Injectable,
	NotFoundException,
	UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { createHash } from 'node:crypto';
import {
	CreateActionDto,
	CreateRecipeDto,
	CreateStepIngredientDto,
} from './dto/create-recipe.dto';
import { UpdateRecipeDto } from './dto/update-recipe.dto';
import { ImportRecipeDto } from './dto/import-recipe.dto';
import {
	Action,
	Equipment,
	Ingredient,
	IngredientIngredient,
	IngredientAlias,
	QuantityUnit,
	Recipe,
	RecipeImage,
	RecipeIngredient,
	RecipeRating,
	RecipeStep,
	StepIngredient,
	User,
} from './entities';
import { convertToJxl, JXL_MIME_TYPE } from './image-converter';
import { generateShortId, generateUserId, SHORT_ID_PATTERN } from './entities/short-id';
import sharp from 'sharp';

export interface RatingSummary {
	average: number | null;
	count: number;
	mine: number | null;
}

export interface IngredientSearchResult {
	id: string;
	name: string;
	energyPerKg: number | null;
}

export interface IngredientDetails extends IngredientSearchResult {
	isAllergen: boolean | null;
	components: { id: string; name: string; isAllergen: boolean | null; containsAllergen: boolean | null }[];
	imageUpdatedAt: number | null;
	fatPer100g: number | null;
	saturatedFatPer100g: number | null;
	carbohydratesPer100g: number | null;
	sugarsPer100g: number | null;
	fibrePer100g: number | null;
	proteinPer100g: number | null;
	saltPer100g: number | null;
	aliases: string[];
	recipes: Pick<Recipe, 'id' | 'name'>[];
}

const INGREDIENT_NUTRITION_FIELDS = [
	'energyPerKg',
	'fatPer100g',
	'saturatedFatPer100g',
	'carbohydratesPer100g',
	'sugarsPer100g',
	'fibrePer100g',
	'proteinPer100g',
	'saltPer100g',
] as const;

@Injectable()
export class RecipesService {
	constructor(
		@InjectRepository(Recipe)
		private readonly recipesRepository: Repository<Recipe>,
	) {}

	async create(dto: CreateRecipeDto): Promise<Recipe> {
		this.validateRecipe(dto);

		return this.recipesRepository.manager.transaction(async (manager) => {
			const recipe = manager.create(Recipe, {
				name: dto.name.trim(),
				description: dto.description?.trim() || null,
				story: dto.story?.trim() || null,
				authorName: dto.authorName.trim(),
				isCommunityAdded: dto.isCommunityAdded ?? false,
				linkToOriginalWebsite: dto.linkToOriginalWebsite?.trim() || null,
			});

			await manager.save(recipe);
			await this.replaceSteps(manager, recipe, dto.steps ?? []);
			return this.findOneWithManager(manager, recipe.id);
		});
	}

	async importApproved(
		input: unknown,
		files: Express.Multer.File[],
	): Promise<Recipe> {
		const candidate = this.parseImportCandidate(input);
		if (files.length !== candidate.images.length) {
			throw new BadRequestException(
				`Expected ${candidate.images.length} image file(s), received ${files.length}`,
			);
		}
		const sourceUrl = this.normaliseImportUrl(candidate.sourceUrl);
		const importKey = createHash('sha256').update(sourceUrl).digest('hex');
		const convertedImages = await Promise.all(
			files.map(async (file) => {
				if (!file.mimetype?.startsWith('image/')) {
					throw new BadRequestException('Import images must be image files');
				}
				return convertToJxl(file.buffer);
			}),
		);

		return this.recipesRepository.manager.transaction(async (manager) => {
			let recipe = await manager.findOneBy(Recipe, { importKey });
			if (recipe) {
				recipe.name = candidate.name;
				recipe.description = candidate.description ?? null;
				recipe.story = candidate.story ?? null;
				recipe.authorName = candidate.authorName;
				recipe.linkToOriginalWebsite = sourceUrl;
			} else {
				recipe = manager.create(Recipe, {
					name: candidate.name,
					description: candidate.description ?? null,
					story: candidate.story ?? null,
					authorName: candidate.authorName,
					isCommunityAdded: false,
					linkToOriginalWebsite: sourceUrl,
					importKey,
				});
			}
			recipe = await manager.save(recipe);

			await manager.delete(RecipeIngredient, { recipe: { id: recipe.id } });
			for (const [order, item] of candidate.ingredients.entries()) {
				const ingredient = await this.resolveImportedIngredient(
					manager,
					item.name,
				);
				await manager.save(
					manager.create(RecipeIngredient, {
						recipe,
						ingredient,
						order,
						rawText: item.rawText,
						quantity: item.quantity ?? null,
						quantityMax: item.quantityMax ?? null,
						unitName: item.unit ?? null,
					}),
				);
			}
			await this.replaceSteps(
				manager,
				recipe,
				candidate.steps.map((step) => ({
					order: step.order,
					instruction: step.instruction,
					actions: step.actions ?? [],
					ingredients: [],
				})),
			);

			await manager.delete(RecipeImage, { recipe: { id: recipe.id } });
			const importer = await this.getOrCreateImporter(manager);
			for (const [index, data] of convertedImages.entries()) {
				await manager.save(
					manager.create(RecipeImage, {
						recipe,
						user: importer,
						name: files[index].originalname || `import-${index + 1}.jxl`,
						mimeType: JXL_MIME_TYPE,
						data,
						uploadedAt: Date.now() + index,
					}),
				);
			}
			return this.findOneWithManager(manager, recipe.id);
		});
	}

	async findAll(): Promise<Recipe[]> {
		return this.recipesRepository.find({
			relations: this.recipeRelations,
			order: {
				name: 'ASC',
				steps: { order: 'ASC' },
			},
		});
	}

	async lookups(): Promise<{
		actions: { name: string }[];
		ingredients: { name: string }[];
		units: { name: string; kilogramsPerUnit: number }[];
	}> {
		const manager = this.recipesRepository.manager;
		const [actions, ingredients, units] = await Promise.all([
			manager.find(Action, { select: { name: true }, order: { name: 'ASC' } }),
			manager.find(Ingredient, {
				select: { name: true },
				order: { name: 'ASC' },
			}),
			manager.find(QuantityUnit, {
				select: { name: true, kilogramsPerUnit: true },
				order: { name: 'ASC' },
			}),
		]);
		return { actions, ingredients, units };
	}

	async searchIngredients(query: string): Promise<IngredientSearchResult[]> {
		const trimmedQuery = query.trim().toLowerCase();
		const term = `%${trimmedQuery.replace(/[\\%_]/g, '\\$&')}%`;
		const ingredients = this.recipesRepository.manager
			.getRepository(Ingredient)
			.createQueryBuilder('ingredient')
			.leftJoin('ingredient.aliases', 'alias')
			.select(['ingredient.id', 'ingredient.name', 'ingredient.energyPerKg'])
			.distinct(true);

		if (trimmedQuery) {
			ingredients.where(
				"(LOWER(ingredient.name) LIKE :term ESCAPE '\\' OR LOWER(alias.name) LIKE :term ESCAPE '\\')",
				{ term },
			);
		}

		return (await ingredients.orderBy('ingredient.name', 'ASC').getMany()).map(
			({ id, name, energyPerKg }) => ({ id, name, energyPerKg }),
		);
	}

	async findIngredient(id: string): Promise<IngredientDetails> {
		const ingredient = await this.recipesRepository.manager.findOne(Ingredient, {
			where: { id },
			relations: {
				aliases: true,
				recipeEntries: { step: { recipe: true } },
			},
		});
		if (!ingredient) throw new NotFoundException(`Ingredient ${id} not found`);

		const recipes = new Map<string, Pick<Recipe, 'id' | 'name'>>();
		for (const entry of ingredient.recipeEntries ?? []) {
			const recipe = entry.step?.recipe;
			if (recipe) recipes.set(recipe.id, { id: recipe.id, name: recipe.name });
		}

		const links = await this.recipesRepository.manager.find(IngredientIngredient, {
			where: { ingredientId: id },
			relations: { component: true },
		});
		const statusById = await this.findAllergenStatuses(links.map((link) => link.componentId));
		const components = links.map(({ component }) => ({
			id: component.id,
			name: component.name,
			isAllergen: component.isAllergen,
			containsAllergen: statusById.get(component.id) ?? null,
		})).sort((a, b) => a.name.localeCompare(b.name));

		return {
			id: ingredient.id,
			name: ingredient.name,
			isAllergen: ingredient.isAllergen,
			components,
			energyPerKg: ingredient.energyPerKg,
			imageUpdatedAt: ingredient.imageUpdatedAt,
			fatPer100g: ingredient.fatPer100g,
			saturatedFatPer100g: ingredient.saturatedFatPer100g,
			carbohydratesPer100g: ingredient.carbohydratesPer100g,
			sugarsPer100g: ingredient.sugarsPer100g,
			fibrePer100g: ingredient.fibrePer100g,
			proteinPer100g: ingredient.proteinPer100g,
			saltPer100g: ingredient.saltPer100g,
			aliases: (ingredient.aliases ?? []).map((alias) => alias.name).sort(),
			recipes: [...recipes.values()].sort((a, b) => a.name.localeCompare(b.name)),
		};
	}

	async updateIngredient(id: string, input: unknown, userId: string): Promise<IngredientDetails> {
		if (!input || typeof input !== 'object' || Array.isArray(input)) {
			throw new BadRequestException('Expected an ingredient update object');
		}
		const body = input as Record<string, unknown>;
		const fields = Object.keys(body);
		if (!fields.length || fields.some((field) => field !== 'isAllergen' && field !== 'componentIds')) {
			throw new BadRequestException('Provide isAllergen and/or componentIds');
		}
		let isAllergen: boolean | null | undefined;
		if ('isAllergen' in body) {
			const value = body.isAllergen;
			if (value !== null && typeof value !== 'boolean') {
				throw new BadRequestException('isAllergen must be true, false, or null');
			}
			isAllergen = value;
		}
		let componentIds: string[] | undefined;
		if ('componentIds' in body) {
			const ids: unknown = body.componentIds;
			if (!Array.isArray(ids) || !ids.every(
				(value: unknown): value is string => typeof value === 'string' && SHORT_ID_PATTERN.test(value),
			)) {
				throw new BadRequestException('componentIds must contain valid ingredient ids');
			}
			componentIds = ids;
			if (new Set(componentIds).size !== componentIds.length) {
				throw new BadRequestException('Duplicate components are not allowed');
			}
			if (componentIds.includes(id)) {
				throw new BadRequestException('An ingredient cannot contain itself');
			}
		}

		await this.recipesRepository.manager.transaction(async (manager) => {
			await this.requireUser(manager, userId);
			if (!(await manager.existsBy(Ingredient, { id }))) {
				throw new NotFoundException(`Ingredient ${id} not found`);
			}
			if (componentIds) {
				const found = componentIds.length
					? await manager.findBy(Ingredient, { id: In(componentIds) })
					: [];
				if (found.length !== componentIds.length) {
					throw new BadRequestException('One or more components do not exist');
				}
				const ancestors: { id: string }[] = await manager.query(
					`WITH RECURSIVE ancestors(id) AS (
						SELECT ingredient_id FROM ingredient_ingredient WHERE component_id = ?
						UNION
						SELECT link.ingredient_id FROM ingredient_ingredient link
						JOIN ancestors ON link.component_id = ancestors.id
					) SELECT id FROM ancestors`,
					[id],
				);
				const ancestorIds = new Set(ancestors.map((ancestor) => ancestor.id));
				if (componentIds.some((componentId) => ancestorIds.has(componentId))) {
					throw new BadRequestException('Ingredient composition cannot contain cycles');
				}
				await manager.delete(IngredientIngredient, { ingredientId: id });
				if (componentIds.length) {
					await manager.insert(IngredientIngredient, componentIds.map((componentId) => ({
						ingredientId: id, componentId,
					})));
				}
			}
			if (isAllergen !== undefined) {
				await manager.update(Ingredient, { id }, { isAllergen });
			}
		});
		return this.findIngredient(id);
	}

	async findIngredientImage(id: string): Promise<Buffer> {
		const ingredient = await this.recipesRepository.manager
			.getRepository(Ingredient)
			.createQueryBuilder('ingredient')
			.addSelect('ingredient.imageData')
			.where('ingredient.id = :id', { id })
			.getOne();
		if (!ingredient?.imageData) throw new NotFoundException('Ingredient image not found');
		return ingredient.imageData;
	}

	async uploadIngredientImage(
		id: string,
		file: Express.Multer.File,
		userId: string,
	): Promise<{ imageUpdatedAt: number }> {
		if (!file) throw new BadRequestException('An image file is required');
		if (!file.mimetype?.startsWith('image/')) {
			throw new BadRequestException('Only image files can be uploaded');
		}
		const manager = this.recipesRepository.manager;
		await this.requireUser(manager, userId);
		const repository = manager.getRepository(Ingredient);
		if (!(await repository.existsBy({ id }))) {
			throw new NotFoundException(`Ingredient ${id} not found`);
		}
		let imageData: Buffer;
		try {
			imageData = await sharp(file.buffer)
				.rotate()
				.resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
				.webp()
				.toBuffer();
		} catch {
			throw new BadRequestException('The uploaded file is not a valid image');
		}
		const imageUpdatedAt = Date.now();
		const result = await repository.update({ id }, { imageData, imageUpdatedAt });
		if (!result.affected) throw new NotFoundException(`Ingredient ${id} not found`);
		return { imageUpdatedAt };
	}

	async search(query: string): Promise<
		(Pick<Recipe, 'id' | 'name' | 'story' | 'authorName'> & {
			firstImageId: string | null;
		})[]
	> {
		const term = `%${query
			.trim()
			.toLowerCase()
			.replace(/[\\%_]/g, '\\$&')}%`;
		const match = (column: string) => `LOWER(${column}) LIKE :term ESCAPE '\\'`;
		const fields = [
			'recipe.id',
			'recipe.name',
			'recipe.story',
			'recipe.authorName',
		];
		// With no query, show a random selection of 10 recipes
		const recipes = !query.trim()
			? await this.recipesRepository
					.createQueryBuilder('recipe')
					.select(fields)
					.orderBy('RANDOM()')
					.limit(10)
					.getMany()
			: await this.recipesRepository
					.createQueryBuilder('recipe')
					.leftJoin('recipe.steps', 'step')
					.leftJoin('step.actions', 'action')
					.leftJoin('step.ingredients', 'entry')
					.leftJoin('entry.ingredient', 'ingredient')
					.leftJoin('ingredient.aliases', 'alias')
					.leftJoin('recipe.ingredients', 'recipeIngredient')
					.leftJoin('recipeIngredient.ingredient', 'importedIngredient')
					.leftJoin('importedIngredient.aliases', 'importedAlias')
					.select(fields)
					.distinct(true)
					.where(
						[
							'recipe.name',
							'recipe.story',
							'action.name',
							'ingredient.name',
							'alias.name',
							'importedIngredient.name',
							'importedAlias.name',
						]
							.map(match)
							.join(' OR '),
						{ term },
					)
					.orderBy('recipe.name', 'ASC')
					.getMany();

		if (!recipes.length) return [];
		const firstImages: { recipeId: string; imageId: string }[] =
			await this.recipesRepository.manager
				.getRepository(RecipeImage)
				.createQueryBuilder('image')
				.select('image.recipe_id', 'recipeId')
				.addSelect('image.id', 'imageId')
				.where('image.recipe_id IN (:...ids)', {
					ids: recipes.map((recipe) => recipe.id),
				})
				.andWhere('image.data IS NOT NULL')
				.orderBy('image.uploaded_at', 'DESC')
				.addOrderBy('image.id', 'DESC')
				.getRawMany();
		// Rows are newest first, so overwriting leaves the earliest upload per recipe
		const firstImageByRecipe = new Map<string, string>();
		for (const row of firstImages) {
			firstImageByRecipe.set(row.recipeId, row.imageId);
		}
		return recipes.map((recipe) => ({
			...recipe,
			firstImageId: firstImageByRecipe.get(recipe.id) ?? null,
		}));
	}

	async findOne(id: string): Promise<Recipe> {
		const recipe = await this.findOneWithManager(this.recipesRepository.manager, id);
		const ingredients = recipe.steps.flatMap((step) =>
			step.ingredients.map((entry) => entry.ingredient),
		);
		const statusById = await this.findAllergenStatuses(ingredients.map(({ id }) => id));
		for (const ingredient of ingredients) {
			Object.assign(ingredient, { containsAllergen: statusById.get(ingredient.id) ?? null });
		}
		return recipe;
	}

	// True if the ingredient or any descendant is an allergen, null if that can't be ruled out
	private async findAllergenStatuses(ids: string[]): Promise<Map<string, boolean | null>> {
		const uniqueIds = [...new Set(ids)];
		if (!uniqueIds.length) return new Map();
		const statuses: { root: string; hasAllergen: number; hasUnknown: number }[] =
			await this.recipesRepository.manager.query(
				`WITH RECURSIVE descendants(root, id) AS (
					SELECT id, id FROM ingredients WHERE id IN (${uniqueIds.map(() => '?').join(', ')})
					UNION
					SELECT descendants.root, link.component_id FROM descendants
					JOIN ingredient_ingredient link ON link.ingredient_id = descendants.id
				)
				SELECT descendants.root AS root,
					MAX(CASE WHEN ingredient."isAllergen" = 1 THEN 1 ELSE 0 END) AS hasAllergen,
					MAX(CASE WHEN ingredient."isAllergen" IS NULL THEN 1 ELSE 0 END) AS hasUnknown
				FROM descendants JOIN ingredients ingredient ON ingredient.id = descendants.id
				GROUP BY descendants.root`,
				uniqueIds,
			);
		return new Map(statuses.map((status) => [
			status.root,
			status.hasAllergen ? true : status.hasUnknown ? null : false,
		]));
	}

	async update(id: string, dto: UpdateRecipeDto): Promise<Recipe> {
		this.validateRecipe(dto, true);

		return this.recipesRepository.manager.transaction(async (manager) => {
			const recipe = await this.findOneWithManager(manager, id);
			if (dto.name !== undefined) recipe.name = dto.name.trim();
			if (dto.description !== undefined) {
				recipe.description = dto.description?.trim() || null;
			}
			if (dto.story !== undefined) {
				recipe.story = dto.story?.trim() || null;
			}
			if (dto.authorName !== undefined)
				recipe.authorName = dto.authorName.trim();
			if (dto.isCommunityAdded !== undefined) {
				recipe.isCommunityAdded = dto.isCommunityAdded;
			}
			if (dto.linkToOriginalWebsite !== undefined) {
				recipe.linkToOriginalWebsite =
					dto.linkToOriginalWebsite?.trim() || null;
			}

			await manager.save(recipe);
			if (dto.steps !== undefined)
				await this.replaceSteps(manager, recipe, dto.steps);
			return this.findOneWithManager(manager, id);
		});
	}

	async addImage(
		id: string,
		file: Express.Multer.File,
		userId: string,
	): Promise<RecipeImage> {
		if (!file) throw new BadRequestException('An image file is required');
		if (!file.mimetype?.startsWith('image/')) {
			throw new BadRequestException('Only image files can be uploaded');
		}
		const recipe = await this.recipesRepository.findOneBy({ id });
		if (!recipe) throw new NotFoundException(`Recipe ${id} not found`);
		const manager = this.recipesRepository.manager;
		const imagesRepository = manager.getRepository(RecipeImage);
		const user = await this.requireUser(manager, userId);
		const converted = await convertToJxl(file.buffer);
		const saved = await imagesRepository.save(
			imagesRepository.create({
				name: file.originalname,
				mimeType: JXL_MIME_TYPE,
				data: converted,
				uploadedAt: Date.now(),
				recipe,
				user,
			}),
		);
		return {
			id: saved.id,
			name: saved.name,
			mimeType: saved.mimeType,
			userId: user.id,
		} as RecipeImage;
	}

	async removeImage(
		recipeId: string,
		imageId: string,
		userId: string,
	): Promise<void> {
		const imagesRepository =
			this.recipesRepository.manager.getRepository(RecipeImage);
		const image = await imagesRepository.findOne({
			where: { id: imageId, recipe: { id: recipeId } },
		});
		if (!image) throw new NotFoundException('Image not found');
		if (image.userId !== userId) {
			throw new ForbiddenException('You can only remove your own images');
		}
		await imagesRepository.remove(image);
	}

	// Users are created through createUser(); the header must name an existing one
	private async requireUser(
		manager: EntityManager,
		userId: string,
	): Promise<User> {
		const user = await manager.findOneBy(User, { id: userId });
		if (!user) throw new UnauthorizedException('Unknown user');
		return user;
	}

	async createUser(input: {
		username?: string;
		displayName?: string;
		email?: string;
	}): Promise<User> {
		const suffix = generateShortId();
		const clean = (value?: string) =>
			typeof value === 'string' && value.trim() ? value.trim() : null;
		const username = clean(input.username) ?? `user_${suffix}`;
		const manager = this.recipesRepository.manager;
		if (await manager.existsBy(User, { username })) {
			throw new BadRequestException('Username is already taken');
		}
		const email = clean(input.email);
		if (email && (await manager.existsBy(User, { email }))) {
			throw new BadRequestException('Email is already registered');
		}
		return manager.save(
			manager.create(User, {
				id: generateUserId(),
				username,
				displayName: clean(input.displayName) ?? username,
				email,
			}),
		);
	}

	async findImage(recipeId: string, imageId: string): Promise<RecipeImage> {
		const image = await this.recipesRepository.manager
			.getRepository(RecipeImage)
			.createQueryBuilder('image')
			.addSelect('image.data')
			.where('image.id = :imageId AND image.recipe_id = :recipeId', {
				imageId,
				recipeId,
			})
			.getOne();
		if (!image?.data) throw new NotFoundException('Image not found');
		return image;
	}

	async getRating(recipeId: string, userId?: string): Promise<RatingSummary> {
		const manager = this.recipesRepository.manager;
		const recipe = await manager.findOne(Recipe, {
			where: { id: recipeId },
			select: ['id', 'ratingHalfStarsTotal', 'ratingCount'],
		});
		if (!recipe) throw new NotFoundException(`Recipe ${recipeId} not found`);
		const mine = userId
			? await manager.findOneBy(RecipeRating, { recipeId, userId })
			: null;
		return this.toRatingSummary(recipe, mine?.halfStars ?? null);
	}

	// Creates or replaces the user's rating and adjusts the recipe's running
	// totals in the same transaction, so reads stay O(1) however many ratings exist
	async rate(
		recipeId: string,
		userId: string,
		stars: unknown,
	): Promise<RatingSummary> {
		if (
			typeof stars !== 'number' ||
			!Number.isFinite(stars) ||
			stars < 0.5 ||
			stars > 5 ||
			!Number.isInteger(stars * 2)
		) {
			throw new BadRequestException(
				'stars must be between 0.5 and 5 in steps of 0.5',
			);
		}
		const halfStars = stars * 2;

		await this.recipesRepository.manager.transaction(async (manager) => {
			if (!(await manager.existsBy(Recipe, { id: recipeId }))) {
				throw new NotFoundException(`Recipe ${recipeId} not found`);
			}
			await this.requireUser(manager, userId);
			const existing = await manager.findOneBy(RecipeRating, {
				recipeId,
				userId,
			});
			if (existing?.halfStars === halfStars) return;

			await manager.save(
				manager.create(RecipeRating, { recipeId, userId, halfStars }),
			);
			await manager.increment(
				Recipe,
				{ id: recipeId },
				'ratingHalfStarsTotal',
				halfStars - (existing?.halfStars ?? 0),
			);
			if (!existing) {
				await manager.increment(Recipe, { id: recipeId }, 'ratingCount', 1);
			}
		});
		return this.getRating(recipeId, userId);
	}

	private toRatingSummary(
		recipe: Pick<Recipe, 'ratingHalfStarsTotal' | 'ratingCount'>,
		mineHalfStars: number | null,
	): RatingSummary {
		return {
			average: recipe.ratingCount
				? recipe.ratingHalfStarsTotal / recipe.ratingCount / 2
				: null,
			count: recipe.ratingCount,
			mine: mineHalfStars === null ? null : mineHalfStars / 2,
		};
	}

	async remove(id: string): Promise<void> {
		const recipe = await this.recipesRepository.findOneBy({ id });
		if (!recipe) throw new NotFoundException(`Recipe ${id} not found`);
		await this.recipesRepository.remove(recipe);
	}

	private get recipeRelations() {
		return {
			steps: {
				ingredients: {
					ingredient: { aliases: true },
					unit: true,
				},
				actions: { equipment: true },
			},
			images: true,
			ingredients: {
				ingredient: true,
			},
		};
	}

	private async findOneWithManager(
		manager: EntityManager,
		id: string,
	): Promise<Recipe> {
		const recipe = await manager.findOne(Recipe, {
			where: { id },
			relations: this.recipeRelations,
			order: {
				steps: { order: 'ASC' },
				images: { uploadedAt: 'ASC' },
				ingredients: { order: 'ASC' },
			},
		});
		if (!recipe) throw new NotFoundException(`Recipe ${id} not found`);
		return recipe;
	}

	private async replaceSteps(
		manager: EntityManager,
		recipe: Recipe,
		steps: CreateRecipeDto['steps'],
	): Promise<void> {
		await manager.delete(RecipeStep, { recipe: { id: recipe.id } });

		for (const dto of steps ?? []) {
			const step = manager.create(RecipeStep, {
				order: dto.order,
				instruction: dto.instruction.trim(),
				recipe,
				actions: [],
			});
			await manager.save(step);

			for (const entry of dto.ingredients ?? []) {
				const ingredient = await this.resolveIngredient(manager, entry);
				const unit = await this.resolveUnit(manager, entry.unit);
				await manager.save(
					manager.create(StepIngredient, {
						step,
						ingredient,
						unit,
						quantity: entry.quantity,
					}),
				);
			}

			for (const actionDto of dto.actions ?? []) {
				step.actions.push(await this.resolveAction(manager, actionDto));
			}
			await manager.save(step);
		}
	}

	private async resolveImportedIngredient(
		manager: EntityManager,
		name: string,
	): Promise<Ingredient> {
		const trimmedName = name.trim();
		return (
			(await manager.findOne(Ingredient, { where: { name: trimmedName } })) ??
			manager.save(manager.create(Ingredient, { name: trimmedName }))
		);
	}

	private async resolveIngredient(
		manager: EntityManager,
		dto: CreateStepIngredientDto,
	): Promise<Ingredient> {
		const name = dto.name.trim();
		let ingredient = await manager.findOne(Ingredient, { where: { name } });
		if (!ingredient) {
			ingredient = manager.create(Ingredient, { name });
		}
		let nutritionChanged = false;
		for (const field of INGREDIENT_NUTRITION_FIELDS) {
			const value = dto[field];
			if (value !== undefined) {
				ingredient[field] = value;
				nutritionChanged = true;
			}
		}
		if (!ingredient.id || nutritionChanged) {
			await manager.save(ingredient);
		}

		for (const aliasName of dto.aliases ?? []) {
			const trimmedAlias = aliasName.trim();
			const existing = await manager.findOne(IngredientAlias, {
				where: { name: trimmedAlias },
				relations: { ingredient: true },
			});
			if (!existing) {
				await manager.save(
					manager.create(IngredientAlias, {
						name: trimmedAlias,
						ingredient,
					}),
				);
			} else if (existing.ingredient.id !== ingredient.id) {
				throw new BadRequestException(
					`Ingredient alias "${trimmedAlias}" is already assigned`,
				);
			}
		}
		return ingredient;
	}

	private async resolveUnit(
		manager: EntityManager,
		dto: { name: string; kilogramsPerUnit: number },
	): Promise<QuantityUnit> {
		const name = dto.name.trim();
		let unit = await manager.findOne(QuantityUnit, { where: { name } });
		if (!unit) {
			unit = await manager.save(
				manager.create(QuantityUnit, {
					name,
					kilogramsPerUnit: dto.kilogramsPerUnit,
				}),
			);
		} else if (unit.kilogramsPerUnit !== dto.kilogramsPerUnit) {
			throw new BadRequestException(
				`Unit "${name}" already has a different kilograms-per-unit value`,
			);
		}
		return unit;
	}

	private async resolveAction(
		manager: EntityManager,
		dto: CreateActionDto,
	): Promise<Action> {
		const name = dto.name.trim();
		let action = await manager.findOne(Action, {
			where: { name },
			relations: { equipment: true },
		});
		if (!action) {
			action = await manager.save(
				manager.create(Action, { name, equipment: [] }),
			);
		}

		for (const equipmentName of dto.equipment ?? []) {
			const equipment = await manager.findOne(Equipment, {
				where: { name: equipmentName.trim() },
			});
			const resolved =
				equipment ??
				(await manager.save(
					manager.create(Equipment, { name: equipmentName.trim() }),
				));
			if (!action.equipment.some((item) => item.id === resolved.id)) {
				action.equipment.push(resolved);
			}
		}
		await manager.save(action);
		return action;
	}

	private validateRecipe(
		dto: CreateRecipeDto | UpdateRecipeDto,
		partial = false,
	): void {
		if (!partial && (!dto.name?.trim() || !dto.authorName?.trim())) {
			throw new BadRequestException('name and authorName are required');
		}
		if (dto.name !== undefined && !dto.name.trim()) {
			throw new BadRequestException('name cannot be empty');
		}
		if (dto.authorName !== undefined && !dto.authorName.trim()) {
			throw new BadRequestException('authorName cannot be empty');
		}

		const orders = new Set<number>();
		for (const step of dto.steps ?? []) {
			if (!Number.isInteger(step.order) || step.order < 0) {
				throw new BadRequestException(
					'Step order must be a non-negative integer',
				);
			}
			if (orders.has(step.order)) {
				throw new BadRequestException('Step order values must be unique');
			}
			orders.add(step.order);
			if (!step.instruction?.trim()) {
				throw new BadRequestException('Step instruction cannot be empty');
			}
			for (const entry of step.ingredients ?? []) {
				if (!entry.name?.trim() || !entry.unit?.name?.trim()) {
					throw new BadRequestException(
						'Ingredient and unit names are required',
					);
				}
				if (!Number.isFinite(entry.quantity) || entry.quantity <= 0) {
					throw new BadRequestException('Ingredient quantity must be positive');
				}
				if (
					!Number.isFinite(entry.unit.kilogramsPerUnit) ||
					entry.unit.kilogramsPerUnit <= 0
				) {
					throw new BadRequestException('kilogramsPerUnit must be positive');
				}
				for (const field of INGREDIENT_NUTRITION_FIELDS) {
					const value = entry[field];
					if (value !== undefined && value !== null && (!Number.isFinite(value) || value < 0)) {
						throw new BadRequestException(`${field} must be a non-negative number`);
					}
				}
				if (entry.aliases?.some((alias) => !alias.trim())) {
					throw new BadRequestException('Ingredient aliases cannot be empty');
				}
			}
			for (const action of step.actions ?? []) {
				if (!action.name?.trim()) {
					throw new BadRequestException('Action names cannot be empty');
				}
				if (action.equipment?.some((equipment) => !equipment.trim())) {
					throw new BadRequestException('Equipment names cannot be empty');
				}
			}
		}
	}

	private parseImportCandidate(input: unknown): ImportRecipeDto {
		const record = this.requireImportObject(input, 'candidate');
		if (record.schemaVersion !== undefined && record.schemaVersion !== 1) {
			throw new BadRequestException('Unsupported candidate schema version');
		}
		const approved = record.approved;
		if (approved !== true) {
			throw new BadRequestException('Candidate must be approved before import');
		}
		const rights = this.requireImportObject(record.rights, 'rights');
		if (rights.copyText !== true) {
			throw new BadRequestException('Text-copy rights must be confirmed');
		}
		const sourceUrl = this.requireImportString(record.sourceUrl, 'sourceUrl');
		const name = this.requireImportString(record.name, 'name');
		const authorName = this.requireImportString(
			record.authorName,
			'authorName',
		);
		const ingredientsValue = record.ingredients;
		const stepsValue = record.steps;
		const imagesValue = record.images;
		if (!Array.isArray(ingredientsValue) || !Array.isArray(stepsValue)) {
			throw new BadRequestException('ingredients and steps must be arrays');
		}
		if (imagesValue !== undefined && !Array.isArray(imagesValue)) {
			throw new BadRequestException('images must be an array');
		}
		const filesAllowed = rights.copyImages === true;
		if (!filesAllowed && Array.isArray(imagesValue) && imagesValue.length > 0) {
			throw new BadRequestException(
				'Image-copy rights must be confirmed for image imports',
			);
		}
		const ingredients = ingredientsValue.map((value, index) => {
			const ingredient = this.requireImportObject(
				value,
				`ingredients[${index}]`,
			);
			const quantity = this.optionalImportNumber(
				ingredient.quantity,
				`ingredients[${index}].quantity`,
			);
			const quantityMax = this.optionalImportNumber(
				ingredient.quantityMax,
				`ingredients[${index}].quantityMax`,
			);
			if (quantity !== null && quantityMax !== null && quantityMax < quantity) {
				throw new BadRequestException(
					`ingredients[${index}].quantityMax cannot be less than quantity`,
				);
			}
			return {
				rawText: this.requireImportString(
					ingredient.rawText,
					`ingredients[${index}].rawText`,
				),
				name: this.requireImportString(
					ingredient.name,
					`ingredients[${index}].name`,
				),
				quantity,
				quantityMax,
				unit: this.optionalImportString(
					ingredient.unit,
					`ingredients[${index}].unit`,
				),
			};
		});
		const stepOrders = new Set<number>();
		const steps = stepsValue.map((value, index) => {
			const step = this.requireImportObject(value, `steps[${index}]`);
			const order = this.requireImportNumber(
				step.order,
				`steps[${index}].order`,
			);
			if (!Number.isInteger(order) || order < 0) {
				throw new BadRequestException(`steps[${index}].order is invalid`);
			}
			if (stepOrders.has(order)) {
				throw new BadRequestException(`steps[${index}].order is duplicated`);
			}
			stepOrders.add(order);
			const actionsValue = step.actions;
			if (actionsValue !== undefined && !Array.isArray(actionsValue)) {
				throw new BadRequestException(
					`steps[${index}].actions must be an array`,
				);
			}
			const actions = (actionsValue ?? []).map((actionValue, actionIndex) => {
				const action = this.requireImportObject(
					actionValue,
					`steps[${index}].actions[${actionIndex}]`,
				);
				const equipmentValue = action.equipment;
				if (equipmentValue !== undefined && !Array.isArray(equipmentValue)) {
					throw new BadRequestException(
						`steps[${index}].actions[${actionIndex}].equipment must be an array`,
					);
				}
				return {
					name: this.requireImportString(
						action.name,
						`steps[${index}].actions[${actionIndex}].name`,
					),
					equipment: (equipmentValue ?? []).map((equipment, equipmentIndex) =>
						this.requireImportString(
							equipment,
							`steps[${index}].actions[${actionIndex}].equipment[${equipmentIndex}]`,
						),
					),
				};
			});
			return {
				order,
				instruction: this.requireImportString(
					step.instruction,
					`steps[${index}].instruction`,
				),
				actions,
			};
		});
		return {
			schemaVersion: 1,
			sourceUrl,
			name,
			description: this.optionalImportString(record.description, 'description'),
			story: this.optionalImportString(record.story, 'story'),
			authorName,
			ingredients,
			steps,
			images: Array.isArray(imagesValue)
				? imagesValue.map((image, index) =>
						this.requireImportString(image, `images[${index}]`),
					)
				: [],
			approved: true,
			rights: { copyText: true, copyImages: filesAllowed },
		};
	}

	private normaliseImportUrl(value: string): string {
		let parsed: URL;
		try {
			parsed = new URL(value);
		} catch {
			throw new BadRequestException('sourceUrl must be a valid URL');
		}
		if (!['http:', 'https:'].includes(parsed.protocol)) {
			throw new BadRequestException('sourceUrl must use HTTP(S)');
		}
		parsed.hash = '';
		return parsed.toString();
	}

	private async getOrCreateImporter(manager: EntityManager): Promise<User> {
		return (
			(await manager.findOneBy(User, { username: 'recipe_importer' })) ??
			manager.save(
				manager.create(User, {
					id: generateUserId(),
					username: 'recipe_importer',
					displayName: 'Recipe importer',
				}),
			)
		);
	}

	private requireImportObject(
		value: unknown,
		name: string,
	): Record<string, unknown> {
		if (!value || typeof value !== 'object' || Array.isArray(value)) {
			throw new BadRequestException(`${name} must be an object`);
		}
		return value as Record<string, unknown>;
	}

	private requireImportString(value: unknown, name: string): string {
		const string = this.optionalImportString(value, name);
		if (!string) throw new BadRequestException(`${name} is required`);
		return string;
	}

	private optionalImportString(value: unknown, name: string): string | null {
		if (value === undefined || value === null) return null;
		if (typeof value !== 'string') {
			throw new BadRequestException(`${name} must be a string`);
		}
		return value.trim() || null;
	}

	private requireImportNumber(value: unknown, name: string): number {
		if (typeof value !== 'number' || !Number.isFinite(value)) {
			throw new BadRequestException(`${name} must be a finite number`);
		}
		return value;
	}

	private optionalImportNumber(value: unknown, name: string): number | null {
		if (value === undefined || value === null) return null;
		const number = this.requireImportNumber(value, name);
		if (number <= 0) throw new BadRequestException(`${name} must be positive`);
		return number;
	}
}
