export class CreateRecipeDto {
  name: string;
  description?: string | null;
  authorName: string;
  isCommunityAdded?: boolean;
  linkToOriginalWebsite?: string | null;
  steps?: CreateRecipeStepDto[];
  images?: CreateRecipeImageDto[];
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
  aliases?: string[];
}

export class CreateActionDto {
  name: string;
  equipment?: string[];
}

export class CreateRecipeImageDto {
  name: string;
}
