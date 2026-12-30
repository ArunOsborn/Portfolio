export class CreateRecipeDto {
  name: string;
  description?: string | null;
  story?: string | null;
  authorName: string;
  isCommunityAdded?: boolean;
  linkToOriginalWebsite?: string | null;
  steps?: CreateRecipeStepDto[];
}

export class CreateRecipeStepDto {
  order: number;
  instruction: string;
  ingredients?: CreateStepIngredientDto[];
  actions?: CreateActionDto[];
}

export class CreateStepIngredientDto {
  name: string;
  quantity: number;
  unit: {
    name: string;
    kilogramsPerUnit: number;
  };
  energyPerKg?: number | null;
  fatPer100g?: number | null;
  saturatedFatPer100g?: number | null;
  carbohydratesPer100g?: number | null;
  sugarsPer100g?: number | null;
  fibrePer100g?: number | null;
  proteinPer100g?: number | null;
  saltPer100g?: number | null;
  aliases?: string[];
}

export class CreateActionDto {
  name: string;
  equipment?: string[];
}
