import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from 'src/common/dto';
import { SortOrder } from 'src/common/enums';

export enum ProductSortBy {
  NAME = 'name',
  COST_PRICE = 'cost_price',
  RETAIL_PRICE = 'retail_price',
  CREATED_AT = 'createdAt',
  ID = 'id',
  CURRENT_QUANTITY = 'current_quantity',
}

export class GetProductsDto extends PaginationQueryDto {
  // page (default 1) is inherited from PaginationQueryDto.
  // limit is re-declared below only to keep the products default of 15.

  @IsOptional()
  @IsString()
  @ApiProperty({ example: 'Hex Bolt M8-1.25 x 30mm' })
  search?: string;

  @IsOptional()
  @IsPositive()
  @Type(() => Number)
  categoryId?: number;

  @IsOptional()
  @IsString()
  @ApiProperty({ example: 'M8 x 30mm' })
  size?: string;

  @IsOptional()
  @IsString()
  @ApiProperty({ example: 'Coarse (UNC)' })
  thread?: string;

  @IsOptional()
  @IsString()
  @ApiProperty({ example: 'Stainless 304' })
  material?: string;

  @ApiPropertyOptional({
    example: 3,
    description: 'Only products assigned to this bin location ID',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsPositive()
  binId?: number;

  @ApiPropertyOptional({
    example: 'Aisle-01',
    description:
      'Only products in bins with this aisle number (exact match, case-insensitive)',
  })
  @IsOptional()
  @IsString()
  aisle_number?: string;

  @ApiPropertyOptional({
    example: 'Shelf-B',
    description:
      'Only products in bins with this shelf location (exact match, case-insensitive)',
  })
  @IsOptional()
  @IsString()
  shelf_location?: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value;
  })
  @IsBoolean()
  @ApiPropertyOptional({
    example: true,
    description:
      'Filter products whose current_quantity is at or below their reorder_point_ROP',
  })
  belowRop?: boolean;

  @IsOptional()
  @IsEnum(ProductSortBy)
  @ApiPropertyOptional({
    enum: ProductSortBy,
    default: ProductSortBy.CREATED_AT,
    example: ProductSortBy.NAME,
    description:
      'Field to sort by: name (A-Z/Z-A), cost_price, retail_price, createdAt (Newest/Oldest), or id',
  })
  sortBy?: ProductSortBy = ProductSortBy.CREATED_AT;

  @IsOptional()
  @IsEnum(SortOrder)
  @ApiPropertyOptional({
    enum: SortOrder,
    default: SortOrder.DESC,
    example: SortOrder.ASC,
    description:
      'Sort direction: asc (A-Z, Low to High, Oldest) or desc (Z-A, High to Low, Newest)',
  })
  sortOrder?: SortOrder = SortOrder.DESC;

  @ApiPropertyOptional({
    description: 'Number of records per page',
    default: 15,
    minimum: 1,
    maximum: 100,
    example: 15,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 15;
}
