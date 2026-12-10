import { CreateRecipeDto } from './create-recipe.dto';

export class UpdateRecipeDto implements Partial<CreateRecipeDto> {
  name?: string;
  description?: string | null;
  authorName?: string;
  isCommunityAdded?: boolean;
  linkToOriginalWebsite?: string | null;
  steps?: CreateRecipeDto['steps'];
  images?: CreateRecipeDto['images'];
}
