import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client';
import { PaginatedResponseDto } from 'src/common/dto';
import { getPaginationParams } from 'src/common/utils';
import { GetProductCategoryResponseDto } from './dto/responses';
import {
  CreateCategoryDto,
  GetCategoriesQueryDto,
  GetCategoryByNameQueryDto,
  UpdateCategoryDto,
} from './dto';

@Injectable()
export class ProductCategoriesService {
  private readonly logger = new Logger(ProductCategoriesService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create a new product category.
   * The name arrives already trimmed and lowercased (see CreateCategoryDto).
   */
  async create(dto: CreateCategoryDto): Promise<GetProductCategoryResponseDto> {
    const { name } = dto;
    this.logger.log(`Creating product category: "${name}"`);

    await this.ensureNameIsAvailable(name);

    try {
      const category = await this.prisma.category.create({
        data: { name },
      });

      this.logger.log(`Product category created with ID: ${category.id}`);
      return GetProductCategoryResponseDto.fromEntity(category);
    } catch (error) {
      this.handleUniqueNameError(error, name);
      throw error;
    }
  }

  /**
   * Retrieve a paginated list of product categories with optional name search.
   */
  async findAll(
    queryDto: GetCategoriesQueryDto,
  ): Promise<PaginatedResponseDto<GetProductCategoryResponseDto>> {
    const search = queryDto.search?.trim();
    const { skip, take, page, limit } = getPaginationParams(
      queryDto.page,
      queryDto.limit,
    );

    this.logger.log(
      `Fetching product categories - Page: ${page}, Limit: ${limit}, Search: "${search ?? ''}"`,
    );

    const where: Prisma.CategoryWhereInput = search
      ? { name: { contains: search, mode: 'insensitive' } }
      : {};

    const [categories, total] = await Promise.all([
      this.prisma.category.findMany({
        where,
        skip,
        take,
        orderBy: { name: 'asc' },
      }),
      this.prisma.category.count({ where }),
    ]);

    return PaginatedResponseDto.of(
      categories.map((category) =>
        GetProductCategoryResponseDto.fromEntity(category),
      ),
      total,
      page,
      limit,
    );
  }

  /**
   * TEMPORARY: plain (non-paginated) list of all categories for frontend
   * dropdowns and filter menus. To be removed once the frontend handles
   * the paginated GET /product-categories.
   */
  async findAllOptions(): Promise<GetProductCategoryResponseDto[]> {
    this.logger.log('Fetching all product categories (options list)');

    const categories = await this.prisma.category.findMany({
      orderBy: {
        name: 'asc',
      },
    });

    this.logger.log(`Successfully retrieved ${categories.length} categories.`);

    return categories.map((category) =>
      GetProductCategoryResponseDto.fromEntity(category),
    );
  }

  /**
   * Fetch a single category by ID.
   */
  async findOne(id: number): Promise<GetProductCategoryResponseDto> {
    this.logger.log(`Fetching category with ID: ${id}`);

    const category = await this.prisma.category.findUnique({
      where: { id },
    });

    if (!category) {
      this.logger.warn(`Category lookup failed: ID ${id} not found`);
      throw new NotFoundException(`Product category with ID: ${id} not found.`);
    }

    return GetProductCategoryResponseDto.fromEntity(category);
  }

  /**
   * Search category by name (case-insensitive exact match) and return category info with ID.
   */
  async findByName(
    queryDto: GetCategoryByNameQueryDto,
  ): Promise<GetProductCategoryResponseDto> {
    const { name } = queryDto;
    this.logger.log(`Searching category by name: "${name}"`);

    const category = await this.prisma.category.findFirst({
      where: {
        name: {
          equals: name.trim(),
          mode: 'insensitive',
        },
      },
    });

    if (!category) {
      this.logger.warn(`Category lookup failed: Name "${name}" not found`);
      throw new NotFoundException(
        `Product category with name "${name}" not found.`,
      );
    }

    this.logger.log(`Category found: "${category.name}" (ID: ${category.id})`);

    return GetProductCategoryResponseDto.fromEntity(category);
  }

  /**
   * Rename an existing product category.
   */
  async update(
    id: number,
    dto: UpdateCategoryDto,
  ): Promise<GetProductCategoryResponseDto> {
    const { name } = dto;
    this.logger.log(`Updating category ID ${id} to name: "${name}"`);

    const existing = await this.findOne(id);

    // Nothing to change
    if (existing.name === name) {
      return existing;
    }

    await this.ensureNameIsAvailable(name, id);

    try {
      const category = await this.prisma.category.update({
        where: { id },
        data: { name },
      });

      this.logger.log(`Category ID ${id} renamed successfully`);
      return GetProductCategoryResponseDto.fromEntity(category);
    } catch (error) {
      this.handleUniqueNameError(error, name);
      throw error;
    }
  }

  /**
   * Delete a product category.
   * Blocked (409) while any product is still assigned to it.
   */
  async remove(id: number): Promise<{ message: string }> {
    this.logger.log(`Attempting to delete category ID ${id}`);

    const category = await this.prisma.category.findUnique({
      where: { id },
      include: { _count: { select: { products: true } } },
    });

    if (!category) {
      this.logger.warn(`Category deletion failed: ID ${id} not found`);
      throw new NotFoundException(`Product category with ID: ${id} not found.`);
    }

    const productCount = category._count.products;
    if (productCount > 0) {
      this.logger.warn(
        `Category deletion blocked: ID ${id} still has ${productCount} product(s)`,
      );
      throw new ConflictException(
        `Product category "${category.name}" cannot be deleted because ${productCount} product(s) are still assigned to it. Reassign them first.`,
      );
    }

    try {
      await this.prisma.category.delete({ where: { id } });
    } catch (error) {
      // A product was assigned between the check and the delete
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          `Product category "${category.name}" cannot be deleted because products are still assigned to it.`,
        );
      }
      throw error;
    }

    this.logger.log(`Category ID ${id} ("${category.name}") deleted`);
    return {
      message: `Product category "${category.name}" was deleted successfully.`,
    };
  }

  /**
   * Throws 409 if another category already uses this name (case-insensitive).
   * The DB @unique is case-sensitive, and older categories may be capitalized
   * (e.g. "Bolts"), so this check catches "bolts" vs "Bolts".
   */
  private async ensureNameIsAvailable(
    name: string,
    excludeId?: number,
  ): Promise<void> {
    const duplicate = await this.prisma.category.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        ...(excludeId !== undefined && { id: { not: excludeId } }),
      },
    });

    if (duplicate) {
      this.logger.warn(
        `Duplicate category name "${name}" (matches existing ID ${duplicate.id})`,
      );
      throw new ConflictException(
        `Product category "${duplicate.name}" already exists.`,
      );
    }
  }

  /**
   * Converts a DB unique-constraint error (P2002) into a 409, in case two
   * requests try to save the same name at the same time.
   */
  private handleUniqueNameError(error: unknown, name: string): void {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(`Product category "${name}" already exists.`);
    }
  }
}
