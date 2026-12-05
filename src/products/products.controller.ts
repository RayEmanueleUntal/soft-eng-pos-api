import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ProductsService } from './products.service';
import { ApiPaginatedResponse, Idempotent } from 'src/common/decorators';
import { PaginatedResponseDto } from 'src/common/dto';
import { CurrentUser, Roles } from 'src/auth/decorators';
import { AssignedRole as Role } from 'src/generated/prisma/enums';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  CreateProductDto,
  GetProductsDto,
  ProductItemResponseDto,
  ProductResponseDto,
  UpdateProductDto,
  DeleteProductResponseDto,
  DeleteProductQueryDto,
} from './dto';
import { JwtAuthGuard, RolesGuard } from 'src/auth/guards';

@ApiTags('Products')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  /*
    Get a list of products based on the query
    */
  @Get('')
  @ApiOperation({
    summary: 'Get all products from inventory based on the query parameters.',
  })
  @ApiPaginatedResponse(
    ProductItemResponseDto,
    'Paginated list of product items successfully retrieved.',
  )
  getProducts(
    @Query() productsDto: GetProductsDto,
  ): Promise<PaginatedResponseDto<ProductItemResponseDto>> {
    return this.productsService.getProducts(productsDto);
  }

  /*
    Get single product details by ID
  */
  @Get(':id')
  @Roles(
    Role.ADMIN,
    Role.MANAGER,
    Role.SECRETARY,
    Role.STOCK_MANAGEMENT,
    Role.CASHIER,
    Role.SALES_CLERK,
  )
  @ApiOperation({
    summary: 'Get a product by ID',
    description:
      'Fetches complete product details including category, bin location, and configured alternate units of measure (ProductUom) with calculated unit prices.',
  })
  @ApiOkResponse({
    description: 'Product details successfully retrieved.',
    type: ProductResponseDto,
  })
  @ApiNotFoundResponse({
    description: 'Product with the specified ID was not found.',
  })
  @ApiUnauthorizedResponse({
    description: 'Authentication token missing or invalid.',
  })
  async getProductById(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<ProductResponseDto> {
    return this.productsService.getProductById(id);
  }

  /**
   * Update an existing Product by ID
   */
  @Patch(':id')
  @Roles(Role.ADMIN, Role.MANAGER, Role.SECRETARY)
  @Idempotent()
  @ApiOperation({
    summary: 'Update existing product details by ID',
    description:
      'Modifies attributes, pricing, or locations. Requires confirmUomChange=true if modifying base_uom on existing products.',
  })
  @ApiOkResponse({
    description: 'Product updated successfully.',
    type: ProductResponseDto,
  })
  @ApiNotFoundResponse({
    description: 'Product ID, Category ID, or BinLocation ID does not exist.',
  })
  @ApiConflictResponse({
    description:
      'SKU collision or matching fastener specification collision (bypassable via allowDuplicate=true).',
  })
  @ApiConflictResponse({
    description:
      'Product has existing transaction history (sales, purchase orders, movements) and cannot be hard deleted.',
  })
  @ApiBadRequestResponse({
    description:
      'Attempted to modify base_uom without confirmUomChange=true, or invalid body payload.',
  })
  async updateProduct(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: { id: number },
    @Body() updateProductDto: UpdateProductDto,
  ): Promise<ProductResponseDto> {
    return this.productsService.updateProduct(id, user.id, updateProductDto);
  }

  /**
   * Delete a Product by ID with transaction safety checks
   */
  @Delete(':id')
  @Roles(Role.ADMIN, Role.MANAGER)
  @Idempotent()
  @ApiOperation({
    summary: 'Delete a product by ID',
    description:
      'Removes a product entity. Fails if the product has associated stock movements, POS sales, or PO records to maintain audit logs.',
  })
  @ApiOkResponse({
    description: 'Product deleted successfully.',
    type: DeleteProductResponseDto,
  })
  @ApiNotFoundResponse({
    description: 'Product ID does not exist.',
  })
  @ApiConflictResponse({
    description:
      'Product has existing transaction history (sales, purchase orders, movements) and cannot be hard deleted.',
  })
  async deleteProduct(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: { id: number },
    @Query() queryDto: DeleteProductQueryDto,
  ): Promise<DeleteProductResponseDto> {
    return this.productsService.deleteProduct(id, user.id, queryDto);
  }

  /**
   * Create a new product with duplicate checking and relation validation
   */
  @Post()
  @Roles(Role.ADMIN, Role.MANAGER, Role.SECRETARY)
  @Idempotent()
  @ApiOperation({
    summary: 'Create a new product record',
    description:
      'Creates a product linked to a Category and optional BinLocation. Checks for duplicate SKUs and identical fastener specifications.',
  })
  @ApiCreatedResponse({
    description: 'Product created successfully.',
    type: ProductResponseDto,
  })
  @ApiNotFoundResponse({
    description: 'Specified Category ID or BinLocation ID does not exist.',
  })
  @ApiConflictResponse({
    description:
      'SKU is already taken, or a product with matching size, thread, and material specs exists (bypassable via allowDuplicate=true).',
  })
  @ApiBadRequestResponse({
    description: 'Invalid body parameters or data formatting errors.',
  })
  async createProduct(
    @CurrentUser() user: { id: number },
    @Body() createProductDto: CreateProductDto,
  ): Promise<ProductResponseDto> {
    return this.productsService.createProduct(user.id, createProductDto);
  }
}
