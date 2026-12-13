import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UnitOfMeasure } from 'src/generated/prisma/client';

/**
 * Lightweight product info shown inside a bin location
 * (GET /bin-location?includeProducts=true).
 */
export class BinProductSummaryDto {
  @ApiProperty({ example: 42, description: 'Product ID' })
  id!: number;

  @ApiPropertyOptional({
    example: 'BLT-M8-30-SS',
    nullable: true,
    description: 'Product SKU',
  })
  sku!: string | null;

  @ApiProperty({ example: 'Hex Bolt M8-1.25 x 30mm' })
  name!: string;

  @ApiProperty({ enum: UnitOfMeasure, example: UnitOfMeasure.PCS })
  base_uom!: UnitOfMeasure;

  @ApiProperty({
    example: 150,
    description: 'Current stock quantity in base units',
  })
  current_quantity!: number;

  static fromEntity(entity: {
    id: number;
    sku: string | null;
    name: string;
    base_uom: UnitOfMeasure;
    current_quantity: unknown;
  }): BinProductSummaryDto {
    return {
      id: entity.id,
      sku: entity.sku ?? null,
      name: entity.name,
      base_uom: entity.base_uom,
      current_quantity: Number(entity.current_quantity ?? 0),
    };
  }
}
