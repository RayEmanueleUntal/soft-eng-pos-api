import { CreateCategoryDto } from './create-category.dto';

/**
 * A category only has a name, so updating means renaming.
 * Same validation and lowercase normalization as create.
 */
export class UpdateCategoryDto extends CreateCategoryDto {}
