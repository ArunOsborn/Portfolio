export interface ImportRecipeIngredientDto {
  rawText: string;
  name: string;
  quantity?: number | null;
  quantityMax?: number | null;
  unit?: string | null;
}

export interface ImportRecipeStepDto {
  order: number;
  instruction: string;
  actions?: { name: string; equipment?: string[] }[];
}

export class ImportRecipeDto {
  schemaVersion: number;
  sourceUrl: string;
  name: string;
  description?: string | null;
  story?: string | null;
  authorName: string;
  ingredients: ImportRecipeIngredientDto[];
  steps: ImportRecipeStepDto[];
  images: string[];
  approved: boolean;
  rights: {
    copyText: boolean;
    copyImages: boolean;
  };
}
