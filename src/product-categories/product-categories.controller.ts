import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ProductCategoriesService } from './product-categories.service';
import { JwtAuthGuard, RolesGuard } from 'src/auth/guards';
import { Roles } from 'src/auth/decorators';
import { AssignedRole as Role } from 'src/generated/prisma/enums';
import { ApiPaginatedResponse, Idempotent } from 'src/common/decorators';
import { PaginatedResponseDto } from 'src/common/dto';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { GetProductCategoryResponseDto } from './dto/responses';
import {
  CreateCategoryDto,
  GetCategoriesQueryDto,
  GetCategoryByNameQueryDto,
  UpdateCategoryDto,
} from './dto';

@ApiTags('Product Categories')
@Controller('product-categories')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ProductCategoriesController {
  constructor(
    private readonly productCategoriesService: ProductCategoriesService,
  ) {}

  @Post()
  @Roles(Role.ADMIN, Role.MANAGER, Role.SECRETARY)
  @Idempotent()
  @ApiOperation({
    summary: 'Create a product category',
    description:
      'Creates a new category. The name is trimmed and saved in lowercase, and must not match an existing category (case-insensitive).',
  })
  @ApiCreatedResponse({
    type: GetProductCategoryResponseDto,
    description: 'Category created successfully.',
  })
  @ApiConflictResponse({
    description: 'A category with the same name already exists.',
  })
  @ApiBadRequestResponse({ description: 'Invalid or empty category name.' })
  @ApiForbiddenResponse({
    description: 'User does not possess the required role.',
  })
  async createCategory(
    @Body() createDto: CreateCategoryDto,
  ): Promise<GetProductCategoryResponseDto> {
    return this.productCategoriesService.create(createDto);
  }

  @Get()
  @ApiOperation({
    summary: 'Get paginated list of product categories',
    description:
      'Retrieves product categories ordered alphabetically by name, with optional search by name.',
  })
  @ApiPaginatedResponse(
    GetProductCategoryResponseDto,
    'Paginated list of categories retrieved successfully.',
  )
  async getAllCategories(
    @Query() queryDto: GetCategoriesQueryDto,
  ): Promise<PaginatedResponseDto<GetProductCategoryResponseDto>> {
    return this.productCategoriesService.findAll(queryDto);
  }

  // TEMPORARY: plain list for frontend dropdowns until they use the paginated list.
  @Get('options')
  @ApiOperation({
    summary: '[Temporary] Get all product categories as a plain list',
    description:
      'Returns every category (not paginated), ordered by name, for dropdowns and filter menus. Temporary until the frontend uses the paginated GET /product-categories.',
  })
  @ApiOkResponse({
    type: [GetProductCategoryResponseDto],
    description: 'List of all categories retrieved successfully.',
  })
  async getCategoryOptions(): Promise<GetProductCategoryResponseDto[]> {
    return this.productCategoriesService.findAllOptions();
  }

  @Get('search')
  @ApiOperation({
    summary: 'Search category by name',
    description:
      'Finds a category by name (case-insensitive) and returns its ID and details.',
  })
  @ApiOkResponse({
    type: GetProductCategoryResponseDto,
    description: 'Category found successfully.',
  })
  @ApiNotFoundResponse({
    description: 'Category with the given name does not exist.',
  })
  async getCategoryByName(
    @Query() queryDto: GetCategoryByNameQueryDto,
  ): Promise<GetProductCategoryResponseDto> {
    return this.productCategoriesService.findByName(queryDto);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get category by ID',
    description: 'Retrieves category details for a given category ID.',
  })
  @ApiOkResponse({
    type: GetProductCategoryResponseDto,
    description: 'Category retrieved successfully.',
  })
  @ApiNotFoundResponse({
    description: 'Category with the specified ID was not found.',
  })
  async getCategory(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<GetProductCategoryResponseDto> {
    return this.productCategoriesService.findOne(id);
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.MANAGER, Role.SECRETARY)
  @Idempotent()
  @ApiOperation({
    summary: 'Update (rename) a product category',
    description:
      'Renames a category. The new name is trimmed, saved in lowercase, and must not match another category (case-insensitive).',
  })
  @ApiOkResponse({
    type: GetProductCategoryResponseDto,
    description: 'Category updated successfully.',
  })
  @ApiNotFoundResponse({
    description: 'Category with the specified ID was not found.',
  })
  @ApiConflictResponse({
    description: 'Another category with the same name already exists.',
  })
  @ApiBadRequestResponse({ description: 'Invalid or empty category name.' })
  @ApiForbiddenResponse({
    description: 'User does not possess the required role.',
  })
  async updateCategory(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: UpdateCategoryDto,
  ): Promise<GetProductCategoryResponseDto> {
    return this.productCategoriesService.update(id, updateDto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.MANAGER, Role.SECRETARY)
  @Idempotent()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Delete a product category',
    description:
      'Deletes a category. Blocked if any product is still assigned to it.',
  })
  @ApiOkResponse({
    description: 'Category deleted successfully.',
    schema: {
      example: {
        message: 'Product category "washers" was deleted successfully.',
      },
    },
  })
  @ApiNotFoundResponse({
    description: 'Category with the specified ID was not found.',
  })
  @ApiConflictResponse({
    description: 'Category still has products assigned to it.',
  })
  @ApiForbiddenResponse({
    description: 'User does not possess the required role.',
  })
  async deleteCategory(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<{ message: string }> {
    return this.productCategoriesService.remove(id);
  }
}
