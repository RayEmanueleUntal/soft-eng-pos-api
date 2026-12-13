import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  CreateProductDto,
  GetProductsDto,
  ProductItemResponseDto,
  ProductResponseDto,
  ProductSortBy,
} from './dto';
import { DuplicateProductException } from 'src/common/exceptions';
import { PaginatedResponseDto } from 'src/common/dto';
import { getPaginationParams } from 'src/common/utils';
import { Prisma } from 'src/generated/prisma/client';
import { UomChangeRequiredException } from 'src/common/exceptions';
import { UpdateProductDto } from './dto/request/update-product.dto';
import { ProductHasHistoryException } from 'src/common/exceptions';
import { DeleteProductQueryDto } from './dto/request/delete-product-query.dto';
import { DeleteProductResponseDto } from './dto';
import { SortOrder } from 'src/common/enums';

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /*
    Get a list of products based on the query
    */
  async findAll(
    productsDto: GetProductsDto,
  ): Promise<PaginatedResponseDto<ProductItemResponseDto>> {
    const {
      search,
      categoryId,
      size,
      thread,
      material,
      belowRop,
      binId,
      aisle_number,
      shelf_location,
      sortBy = ProductSortBy.CREATED_AT,
      sortOrder = SortOrder.DESC,
    } = productsDto;
    const { skip, take, page, limit } = getPaginationParams(
      productsDto.page,
      productsDto.limit,
    );

    this.logger.debug('Fetching products list', { filters: productsDto });
    const searchKeywords = search ? search.trim().split(/\s+/) : [];

    const where: Prisma.ProductWhereInput = {};

    if (searchKeywords.length > 0) {
      // Every keyword typed must match AT LEAST ONE of the searchable fields
      where.AND = searchKeywords.map((keyword) => ({
        OR: [
          { name: { contains: keyword, mode: 'insensitive' } },
          { sku: { contains: keyword, mode: 'insensitive' } },
          { size_dimensions: { contains: keyword, mode: 'insensitive' } },
          { thread_type: { contains: keyword, mode: 'insensitive' } },
          { material_grade: { contains: keyword, mode: 'insensitive' } },
        ],
      }));
    }

    // B. Keep explicit filters if they are provided via dropdowns
    if (categoryId) where.categoryId = categoryId;
    if (size) {
      where.size_dimensions = { contains: size, mode: 'insensitive' };
    }
    if (thread) {
      where.thread_type = { contains: thread, mode: 'insensitive' };
    }
    if (material) {
      where.material_grade = { contains: material, mode: 'insensitive' };
    }

    // Bin location filters
    if (binId) where.binId = binId;

    const aisle = aisle_number?.trim();
    const shelf = shelf_location?.trim();
    if (aisle || shelf) {
      const binFilter: Prisma.BinLocationWhereInput = {};
      if (aisle) {
        binFilter.aisle_number = { equals: aisle, mode: 'insensitive' };
      }
      if (shelf) {
        binFilter.shelf_location = { equals: shelf, mode: 'insensitive' };
      }
      where.bin_location = { is: binFilter };
    }

    // C. Filter products at or below Reorder Point (ROP) using Prisma Field Reference
    if (belowRop) {
      where.current_quantity = {
        lte: this.prisma.product.fields.reorder_point_ROP,
      };
    }

    // D. Build deterministic orderBy clause with secondary ID tie-breaker
    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      sortBy === ProductSortBy.ID
        ? [{ id: sortOrder }]
        : [{ [sortBy]: sortOrder }, { id: 'desc' }];

    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        skip,
        take,
        orderBy,
        include: { bin_location: true, category: true, uoms: true },
      }),
      this.prisma.product.count({ where }),
    ]);

    return PaginatedResponseDto.of(
      products.map((product) => ProductItemResponseDto.fromEntity(product)),
      total,
      page,
      limit,
    );
  }

  /**
   * Get single Product by ID with all relations
   */
  async findOne(productId: number): Promise<ProductResponseDto> {
    this.logger.debug(`Fetching details for Product #${productId}`);

    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: {
        category: true,
        bin_location: true,
        uoms: true,
      },
    });

    if (!product) {
      this.logger.warn(
        `Product fetch failed: Product #${productId} not found.`,
      );
      throw new NotFoundException(
        `Product with ID #${productId} does not exist.`,
      );
    }

    return ProductResponseDto.fromEntity(product);
  }

  // Helper function for generating SKU
  private generateAutoSku(
    categoryName: string,
    size?: string | null,
    thread?: string | null,
    material?: string | null,
  ): string {
    // Extract 3-letter category prefix (e.g., "BOLTS" -> "BOL")
    const catPrefix = categoryName.trim().substring(0, 3).toUpperCase();

    // Clean attributes (remove special characters, keep alphanumeric)
    const cleanSize = size
      ? size.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
      : '';
    const cleanThread = thread
      ? thread.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
      : '';
    const cleanMat = material
      ? material.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
      : '';

    // 4-digit timestamp slice for collision safety
    const timestamp = Date.now().toString().slice(-4);

    const parts = [
      catPrefix,
      cleanSize,
      cleanThread,
      cleanMat,
      timestamp,
    ].filter(Boolean);
    return parts.join('-');
    // e.g., "BOL-M830MM-UNC-SS304-4821" or "BOL-M830MM-M8X125-SS304-4821"
  }

  /**
   * Create a new product with duplicate checking and relation validation
   */
  async create(
    userId: number,
    createProductDto: CreateProductDto,
  ): Promise<ProductResponseDto> {
    const {
      sku,
      name,
      categoryId,
      size_dimensions,
      thread_type,
      material_grade,
      base_uom,
      current_quantity,
      reorder_point_ROP,
      cost_price,
      retail_price,
      wholesale_price,
      binId,
      uoms,
      allowDuplicate,
    } = createProductDto;

    this.logger.log(
      `User #${userId} initiating product creation: "${name}" (SKU: ${sku ?? 'N/A'}, Category #${categoryId})`,
    );

    // 1. Verify existence of Category
    const categoryExists = await this.prisma.category.findUnique({
      where: { id: categoryId },
    });

    if (!categoryExists) {
      this.logger.warn(
        `Creation failed: Category #${categoryId} does not exist.`,
      );
      throw new NotFoundException(
        `Category with ID #${categoryId} does not exist.`,
      );
    }

    // 2. Verify existence of BinLocation (if provided)
    if (binId) {
      const binExists = await this.prisma.binLocation.findUnique({
        where: { id: binId },
      });

      if (!binExists) {
        this.logger.warn(
          `Creation failed: BinLocation #${binId} does not exist.`,
        );
        throw new NotFoundException(
          `BinLocation with ID #${binId} does not exist.`,
        );
      }
    }

    // 3. Strict Check: Duplicate SKU
    if (sku) {
      const existingSkuProduct = await this.prisma.product.findUnique({
        where: { sku },
      });

      if (existingSkuProduct) {
        this.logger.warn(
          `Creation blocked: SKU "${sku}" already registered to Product #${existingSkuProduct.id}`,
        );
        throw new DuplicateProductException(
          {
            id: existingSkuProduct.id,
            sku: existingSkuProduct.sku,
            name: existingSkuProduct.name,
          },
          'SKU',
        );
      }
    }

    // 4. Soft Check: Duplicate Fastener Attributes
    // If size, thread, and material are defined, check for potential identical hardware items
    const hasFastenerSpecs = size_dimensions && thread_type && material_grade;

    if (hasFastenerSpecs && !allowDuplicate) {
      const existingAttributeProduct = await this.prisma.product.findFirst({
        where: {
          categoryId,
          size_dimensions: { equals: size_dimensions, mode: 'insensitive' },
          thread_type: { equals: thread_type, mode: 'insensitive' },
          material_grade: { equals: material_grade, mode: 'insensitive' },
        },
      });

      if (existingAttributeProduct) {
        this.logger.warn(
          `Creation blocked: Identical fastener spec found (Product #${existingAttributeProduct.id} "${existingAttributeProduct.name}")`,
        );
        throw new DuplicateProductException(
          {
            id: existingAttributeProduct.id,
            sku: existingAttributeProduct.sku,
            name: existingAttributeProduct.name,
          },
          'ATTRIBUTES',
        );
      }
    }

    if (hasFastenerSpecs && allowDuplicate) {
      this.logger.log(
        `Duplicate attribute check bypassed via allowDuplicate=true`,
      );
    }

    // 5. Resolve final SKU value (User input OR Auto-generated fallback)
    let finalSku = sku?.trim();

    if (!finalSku) {
      finalSku = this.generateAutoSku(
        categoryExists.name,
        size_dimensions,
        thread_type,
        material_grade,
      );
      this.logger.log(`No SKU provided. Auto-generated SKU: "${finalSku}"`);
    }

    // 6. Duplicate Check against finalSku
    const existingSkuProduct = await this.prisma.product.findUnique({
      where: { sku: finalSku },
    });

    if (existingSkuProduct) {
      this.logger.warn(
        `Creation blocked: SKU "${finalSku}" already registered to Product #${existingSkuProduct.id}`,
      );
      throw new DuplicateProductException(
        {
          id: existingSkuProduct.id,
          sku: existingSkuProduct.sku,
          name: existingSkuProduct.name,
        },
        'SKU',
      );
    }

    // 7. Build safe Decimal payloads

    const uomCreateData = uoms?.map((u) => ({
      uom: u.uom,
      conversion_factor: new Prisma.Decimal(u.conversion_factor),
      cost_price:
        u.cost_price !== undefined ? new Prisma.Decimal(u.cost_price) : null,
      retail_price:
        u.retail_price !== undefined
          ? new Prisma.Decimal(u.retail_price)
          : null,
      wholesale_price:
        u.wholesale_price !== undefined
          ? new Prisma.Decimal(u.wholesale_price)
          : null,
      is_default_purchase: u.is_default_purchase ?? false,
      is_default_sales: u.is_default_sales ?? false,
    }));

    const newProduct = await this.prisma.product.create({
      data: {
        name,
        sku: finalSku,
        size_dimensions: size_dimensions || null,
        thread_type: thread_type || null,
        material_grade: material_grade || null,
        base_uom,
        current_quantity: new Prisma.Decimal(current_quantity ?? 0),
        reorder_point_ROP: new Prisma.Decimal(reorder_point_ROP ?? 0),
        cost_price: new Prisma.Decimal(cost_price ?? 0),
        retail_price: new Prisma.Decimal(retail_price),
        wholesale_price:
          wholesale_price !== undefined
            ? new Prisma.Decimal(wholesale_price)
            : null,
        category: { connect: { id: categoryId } },
        ...(binId ? { bin_location: { connect: { id: binId } } } : {}),
        ...(uomCreateData && uomCreateData.length > 0
          ? { uoms: { create: uomCreateData } }
          : {}),
      },
      include: {
        category: true,
        bin_location: true,
        uoms: true,
      },
    });

    this.logger.log(
      `Successfully created Product #${newProduct.id} ("${newProduct.name}") by User #${userId}`,
    );

    return ProductResponseDto.fromEntity(newProduct);
  }

  /**
   * Update an existing Product by ID
   */
  async update(
    productId: number,
    userId: number,
    updateDto: UpdateProductDto,
  ): Promise<ProductResponseDto> {
    this.logger.log(
      `User #${userId} initiating update for Product #${productId}`,
    );

    // 1. Verify existence of target Product
    const existingProduct = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { category: true, bin_location: true, uoms: true },
    });

    if (!existingProduct) {
      this.logger.warn(`Update failed: Product #${productId} not found.`);
      throw new NotFoundException(
        `Product with ID #${productId} does not exist.`,
      );
    }

    const {
      sku,
      name,
      categoryId,
      size_dimensions,
      thread_type,
      material_grade,
      base_uom,
      reorder_point_ROP,
      cost_price,
      retail_price,
      wholesale_price,
      binId,
      needsRecount,
      allowDuplicate,
      uoms,
    } = updateDto;

    // Check Base UoM immutability rule: Block base_uom change if stock movements exist
    if (base_uom && base_uom !== existingProduct.base_uom) {
      const stockMovementCount = await this.prisma.stockMovement.count({
        where: { productId },
      });

      if (stockMovementCount > 0) {
        this.logger.warn(
          `Update blocked: Product #${productId} has ${stockMovementCount} stock movement records. base_uom cannot be changed.`,
        );
        throw new ProductHasHistoryException(productId, {
          stockMovements: stockMovementCount,
        });
      }

      this.logger.log(
        `Base UoM change allowed for Product #${productId}: (${existingProduct.base_uom} -> ${base_uom}) as no stock movement history exists.`,
      );
    }

    // 2. Validate Category relation (if changing category)
    let targetCategory = existingProduct.category;
    if (categoryId && categoryId !== existingProduct.categoryId) {
      const categoryExists = await this.prisma.category.findUnique({
        where: { id: categoryId },
      });

      if (!categoryExists) {
        this.logger.warn(
          `Update failed: Category #${categoryId} does not exist.`,
        );
        throw new NotFoundException(
          `Category with ID #${categoryId} does not exist.`,
        );
      }
      targetCategory = categoryExists;
    }

    // 3. Validate BinLocation relation (if changing bin)
    if (
      binId !== undefined &&
      binId !== null &&
      binId !== existingProduct.binId
    ) {
      const binExists = await this.prisma.binLocation.findUnique({
        where: { id: binId },
      });

      if (!binExists) {
        this.logger.warn(
          `Update failed: BinLocation #${binId} does not exist.`,
        );
        throw new NotFoundException(
          `BinLocation with ID #${binId} does not exist.`,
        );
      }
    }

    // 4. SKU Resolution & Duplicate Check
    let finalSku: string | null | undefined = sku;

    // If client sends empty string, trigger auto-generation using target attributes
    if (sku !== undefined && sku.trim() === '') {
      const targetSize = size_dimensions ?? existingProduct.size_dimensions;
      const targetThread = thread_type ?? existingProduct.thread_type;
      const targetMat = material_grade ?? existingProduct.material_grade;

      finalSku = this.generateAutoSku(
        targetCategory.name,
        targetSize,
        targetThread,
        targetMat,
      );
      this.logger.log(`SKU cleared. Generated new auto SKU: "${finalSku}"`);
    }

    // Check SKU collision against other products
    if (finalSku && finalSku !== existingProduct.sku) {
      const skuCollision = await this.prisma.product.findUnique({
        where: { sku: finalSku },
      });

      if (skuCollision) {
        this.logger.warn(
          `Update blocked: SKU "${finalSku}" is in use by Product #${skuCollision.id}`,
        );
        throw new DuplicateProductException(
          {
            id: skuCollision.id,
            sku: skuCollision.sku,
            name: skuCollision.name,
          },
          'SKU',
        );
      }
    }

    // 5. Soft Duplicate Fastener Attribute Check
    const targetSize =
      size_dimensions !== undefined
        ? size_dimensions
        : existingProduct.size_dimensions;
    const targetThread =
      thread_type !== undefined ? thread_type : existingProduct.thread_type;
    const targetMat =
      material_grade !== undefined
        ? material_grade
        : existingProduct.material_grade;
    const targetCategoryId = categoryId ?? existingProduct.categoryId;

    const hasFastenerSpecs = targetSize && targetThread && targetMat;

    if (hasFastenerSpecs && !allowDuplicate) {
      const duplicateSpecProduct = await this.prisma.product.findFirst({
        where: {
          id: { not: productId },
          categoryId: targetCategoryId,
          size_dimensions: { equals: targetSize, mode: 'insensitive' },
          thread_type: { equals: targetThread, mode: 'insensitive' },
          material_grade: { equals: targetMat, mode: 'insensitive' },
        },
      });

      if (duplicateSpecProduct) {
        this.logger.warn(
          `Update blocked: Identical fastener spec collision with Product #${duplicateSpecProduct.id}`,
        );
        throw new DuplicateProductException(
          {
            id: duplicateSpecProduct.id,
            sku: duplicateSpecProduct.sku,
            name: duplicateSpecProduct.name,
          },
          'ATTRIBUTES',
        );
      }
    }

    // 7. Execute Prisma Update
    const updatedProduct = await this.prisma.$transaction(async (tx) => {
      if (uoms !== undefined) {
        await tx.productUom.deleteMany({ where: { productId } });

        if (uoms.length > 0) {
          await tx.productUom.createMany({
            data: uoms.map((u) => ({
              productId,
              uom: u.uom,
              conversion_factor: new Prisma.Decimal(u.conversion_factor),
              cost_price:
                u.cost_price !== undefined
                  ? new Prisma.Decimal(u.cost_price)
                  : null,
              retail_price:
                u.retail_price !== undefined
                  ? new Prisma.Decimal(u.retail_price)
                  : null,
              wholesale_price:
                u.wholesale_price !== undefined
                  ? new Prisma.Decimal(u.wholesale_price)
                  : null,
              is_default_purchase: u.is_default_purchase ?? false,
              is_default_sales: u.is_default_sales ?? false,
            })),
          });
        }
      }

      return tx.product.update({
        where: { id: productId },
        data: {
          ...(name !== undefined && { name }),
          ...(finalSku !== undefined && { sku: finalSku }),
          ...(size_dimensions !== undefined && { size_dimensions }),
          ...(thread_type !== undefined && { thread_type }),
          ...(material_grade !== undefined && { material_grade }),
          ...(base_uom !== undefined && { base_uom }),
          ...(reorder_point_ROP !== undefined && {
            reorder_point_ROP: new Prisma.Decimal(reorder_point_ROP),
          }),
          ...(cost_price !== undefined && {
            cost_price: new Prisma.Decimal(cost_price),
          }),
          ...(retail_price !== undefined && {
            retail_price: new Prisma.Decimal(retail_price),
          }),
          ...(wholesale_price !== undefined && {
            wholesale_price:
              wholesale_price !== null
                ? new Prisma.Decimal(wholesale_price)
                : null,
          }),
          ...(needsRecount !== undefined && { needsRecount }),
          ...(categoryId && { category: { connect: { id: categoryId } } }),
          ...(binId !== undefined && {
            bin_location: binId
              ? { connect: { id: binId } }
              : { disconnect: true },
          }),
        },
        include: {
          category: true,
          bin_location: true,
          uoms: true,
        },
      });
    });

    this.logger.log(
      `Successfully updated Product #${updatedProduct.id} ("${updatedProduct.name}") by User #${userId}`,
    );

    return ProductResponseDto.fromEntity(updatedProduct);
  }

  /**
   * Delete a Product by ID with transaction safety checks
   */
  async remove(
    productId: number,
    userId: number,
    queryDto: DeleteProductQueryDto,
  ): Promise<DeleteProductResponseDto> {
    const { forceHardDelete } = queryDto;

    this.logger.log(
      `User #${userId} requested deletion of Product #${productId} (Force Hard Delete: ${forceHardDelete})`,
    );

    // 1. Verify product existence
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: {
        _count: {
          select: {
            transactionItems: true,
            stockMovements: true,
            poItems: true,
            deliveryItems: true,
            returns: true,
            exchanges: true,
          },
        },
      },
    });

    if (!product) {
      this.logger.warn(`Delete failed: Product #${productId} does not exist.`);
      throw new NotFoundException(
        `Product with ID #${productId} does not exist.`,
      );
    }

    // 2. Check for relational ledger/transaction items
    const historyCounts = product._count;
    const totalHistoryRecords =
      historyCounts.transactionItems +
      historyCounts.stockMovements +
      historyCounts.poItems +
      historyCounts.deliveryItems +
      historyCounts.returns +
      historyCounts.exchanges;

    if (totalHistoryRecords > 0) {
      this.logger.warn(
        `Delete blocked: Product #${productId} ("${product.name}") has ${totalHistoryRecords} linked history records.`,
      );
      throw new ProductHasHistoryException(productId, historyCounts);
    }

    // 3. Execute Hard Delete (Safe because zero history exists)
    await this.prisma.product.delete({
      where: { id: productId },
    });

    this.logger.log(
      `Successfully deleted Product #${productId} ("${product.name}") by User #${userId}`,
    );

    return {
      success: true,
      productId: product.id,
      productName: product.name,
      message: `Product #${productId} ("${product.name}") was permanently deleted.`,
    };
  }
}
